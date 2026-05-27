"""
Train the deep column profiler on labeled single-column examples.

Two training modes:

  1. Head-only (default, fast):
        python -m python.training.train_column_profiler \
            --data python/data/columns_train.jsonl --epochs 20

     The sentence-transformers/all-MiniLM-L6-v2 encoder stays frozen;
     only the fusion head trains on top of [stat_features | frozen_emb].
     Saves: python/models/weights/column_profiler.pt

  2. Full HF finetuning (slower, better):
        python -m python.training.train_column_profiler \
            --data python/data/columns_train.jsonl \
            --finetune-encoder --epochs 6 --batch-size 32

     Unfreezes MiniLM and updates it end-to-end with the fusion head.
     Uses differential LRs (2e-5 for encoder, 3e-4 for head).
     Saves:  python/models/weights/column_profiler.pt
             python/models/weights/column_encoder/  (HF format)

Improvements over baseline:
  - Inverse-frequency class weighting for imbalanced data
  - Stratified train/val split (every class in both splits)
  - Cosine-annealing LR scheduler
  - Early stopping with best-checkpoint restoration
  - Per-class precision/recall/F1 report at end of training

Training data format: JSONL, one record per line
    {"name": "order_date", "values": ["2024-01-02", ...], "label": "temporal"}
"""
from __future__ import annotations

import argparse
import json
import os
import random
from collections import Counter, defaultdict
from pathlib import Path
from typing import List, Tuple

import numpy as np
import pandas as pd
import torch
import torch.nn.functional as F
from sentence_transformers import SentenceTransformer
from sklearn.metrics import classification_report

from ..models.column_profiler import COLUMN_CLASSES, _ProfilerHead, extract_stat_features


HF_BACKBONE = "sentence-transformers/all-MiniLM-L6-v2"


def _load_encoder(backbone: str, device: str) -> SentenceTransformer:
    """Load encoder, falling back to local cache if HuggingFace is unreachable."""
    try:
        return SentenceTransformer(backbone, device=device)
    except Exception as e:
        err = str(e)
        if "getaddrinfo" in err or "Cannot send a request" in err or "ConnectionError" in err:
            print("HuggingFace unreachable — loading from local cache...")
            os.environ["HF_HUB_OFFLINE"] = "1"
            os.environ["TRANSFORMERS_OFFLINE"] = "1"
            return SentenceTransformer(backbone, device=device)
        raise


def load(path: Path):
    label2idx = {c: i for i, c in enumerate(COLUMN_CLASSES)}
    rows: List[Tuple[np.ndarray, str, int]] = []
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            label = rec["label"]
            if label not in label2idx:
                continue
            series = pd.Series(rec["values"], name=rec["name"])
            feats = extract_stat_features(series)
            text = f"{rec['name']} | " + " | ".join(str(v) for v in rec["values"][:8])
            rows.append((feats, text, label2idx[label]))
    return rows


def stratified_split(rows, val_frac):
    """Split data ensuring each class is represented proportionally in val."""
    by_class: dict[int, list] = defaultdict(list)
    for item in rows:
        by_class[item[2]].append(item)
    train, val = [], []
    for cls_items in by_class.values():
        random.shuffle(cls_items)
        n_val = max(1, int(len(cls_items) * val_frac))
        val.extend(cls_items[:n_val])
        train.extend(cls_items[n_val:])
    random.shuffle(train)
    random.shuffle(val)
    return train, val


def compute_class_weights(labels: List[int], num_classes: int, device: str) -> torch.Tensor:
    """Inverse-frequency class weights for imbalanced data.
    Classes with zero training samples get weight 0."""
    counts = Counter(labels)
    n_present = len(counts)
    total = sum(counts.values())
    weights = torch.tensor(
        [total / (n_present * counts[i]) if i in counts else 0.0
         for i in range(num_classes)],
        dtype=torch.float32,
        device=device,
    )
    return weights


def _encode_with_grad(encoder: SentenceTransformer, texts: List[str], device: str) -> torch.Tensor:
    transformer = encoder[0]
    batch = transformer.tokenizer(
        texts, padding=True, truncation=True, return_tensors="pt"
    )
    batch = {k: v.to(device) for k, v in batch.items() if hasattr(v, "to")}
    out = encoder.forward(batch)
    emb = out["sentence_embedding"]
    emb = F.normalize(emb, p=2, dim=1)
    return emb


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--epochs", type=int, default=20)
    ap.add_argument("--batch-size", type=int, default=64)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--encoder-lr", type=float, default=2e-5,
                    help="LR for the HF encoder when --finetune-encoder is set.")
    ap.add_argument("--val-frac", type=float, default=0.1)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--patience", type=int, default=5,
                    help="Early stopping patience (epochs without improvement).")
    ap.add_argument("--finetune-encoder", action="store_true",
                    help="Unfreeze the HF MiniLM encoder and train it end-to-end.")
    args = ap.parse_args()

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"

    encoder = _load_encoder(HF_BACKBONE, device)
    if not args.finetune_encoder:
        encoder.eval()
        for p in encoder.parameters():
            p.requires_grad_(False)
    else:
        for p in encoder.parameters():
            p.requires_grad_(True)

    head = _ProfilerHead().to(device)

    rows = load(args.data)
    if not rows:
        raise SystemExit(f"no training rows loaded from {args.data}")

    train, val = stratified_split(rows, args.val_frac)
    train_labels = [r[2] for r in train]

    print(f"loaded {len(rows)} rows  (train={len(train)}, val={len(val)})  device={device}")
    print(f"mode: {'FULL HF finetune' if args.finetune_encoder else 'head-only (frozen encoder)'}")

    dist = Counter(train_labels)
    print("\nclass distribution (train):")
    for i, name in enumerate(COLUMN_CLASSES):
        if dist[i] > 0:
            print(f"  {name:20s}  {dist[i]:6d}  ({100 * dist[i] / len(train):5.1f}%)")

    class_weights = compute_class_weights(train_labels, len(COLUMN_CLASSES), device)
    print(f"\nclass weights: min={class_weights.min():.2f}, max={class_weights.max():.2f}\n")

    if args.finetune_encoder:
        opt = torch.optim.AdamW(
            [
                {"params": encoder.parameters(), "lr": args.encoder_lr, "weight_decay": 1e-4},
                {"params": head.parameters(), "lr": args.lr, "weight_decay": 1e-4},
            ]
        )
    else:
        opt = torch.optim.AdamW(head.parameters(), lr=args.lr, weight_decay=1e-4)

    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs)

    best = {"val_acc": 0.0, "state": None}
    patience_counter = 0

    def featurize(batch, training: bool):
        stat = torch.tensor(np.stack([b[0] for b in batch]), device=device)
        texts = [b[1] for b in batch]
        if args.finetune_encoder and training:
            sem = _encode_with_grad(encoder, texts, device)
        else:
            with torch.no_grad():
                sem = encoder.encode(texts, convert_to_tensor=True, normalize_embeddings=True).to(device)
        y = torch.tensor([b[2] for b in batch], device=device)
        return torch.cat([stat, sem], dim=-1), y

    for epoch in range(1, args.epochs + 1):
        encoder.train() if args.finetune_encoder else encoder.eval()
        head.train()
        random.shuffle(train)
        total = 0.0
        for i in range(0, len(train), args.batch_size):
            x, y = featurize(train[i : i + args.batch_size], training=True)
            logits = head(x)
            loss = F.cross_entropy(logits, y, weight=class_weights)
            opt.zero_grad()
            loss.backward()
            opt.step()
            total += loss.item() * len(y)
        scheduler.step()

        head.eval()
        encoder.eval()
        acc = float("nan")
        if val:
            with torch.no_grad():
                x, y = featurize(val, training=False)
                acc = (head(x).argmax(-1) == y).float().mean().item()
            if acc > best["val_acc"]:
                best["val_acc"] = acc
                best["state"] = {k: v.clone() for k, v in head.state_dict().items()}
                patience_counter = 0
            else:
                patience_counter += 1

        lr_now = scheduler.get_last_lr()[0]
        print(f"epoch {epoch:3d}  loss={total / len(train):.4f}  val_acc={acc:.3f}  lr={lr_now:.2e}")
        if patience_counter >= args.patience:
            print(f"early stopping at epoch {epoch} (no improvement for {args.patience} epochs)")
            break

    if best["state"] is not None:
        head.load_state_dict(best["state"])
        print(f"restored best checkpoint (val_acc={best['val_acc']:.3f})")

    # Per-class report
    if val:
        head.eval()
        encoder.eval()
        with torch.no_grad():
            x, y = featurize(val, training=False)
            preds = head(x).argmax(-1).cpu().tolist()
        truths = y.cpu().tolist()
        present = sorted(set(truths + preds))
        names = [COLUMN_CLASSES[i] for i in present]
        print("\n" + classification_report(
            truths, preds, labels=present, target_names=names, zero_division=0
        ))

    out = Path(__file__).resolve().parent.parent / "models" / "weights"
    out.mkdir(parents=True, exist_ok=True)
    torch.save(head.state_dict(), out / "column_profiler.pt")
    print(f"\nsaved head -> {out / 'column_profiler.pt'}")

    if args.finetune_encoder:
        enc_dir = out / "column_encoder"
        enc_dir.mkdir(parents=True, exist_ok=True)
        encoder.save(str(enc_dir))
        print(f"saved finetuned encoder -> {enc_dir}")


if __name__ == "__main__":
    main()

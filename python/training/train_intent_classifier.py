"""
Train the chart-intent classifier on labeled (query, chart_type) pairs.

Two training modes:

  1. Head-only (default, fast):
        python -m python.training.train_intent_classifier \
            --data python/data/intent_train.jsonl --epochs 30

     The sentence-transformers/all-MiniLM-L6-v2 encoder stays frozen;
     only the small MLP head trains on top of precomputed embeddings.
     Saves: python/models/weights/intent_head.pt

  2. Full HF finetuning (slower, better):
        python -m python.training.train_intent_classifier \
            --data python/data/intent_train.jsonl \
            --finetune-encoder --epochs 6 --batch-size 32

     Unfreezes MiniLM and updates it end-to-end with the classification
     head. Uses differential learning rates (2e-5 for encoder, 2e-4 for
     head) so the pretrained weights don't get blown away.
     Saves both: python/models/weights/intent_head.pt
                 python/models/weights/intent_encoder/  (HF format)

Improvements over baseline:
  - Inverse-frequency class weighting for imbalanced data
  - Stratified train/val split (every class in both splits)
  - Cosine-annealing LR scheduler
  - Early stopping with best-checkpoint restoration
  - Per-class precision/recall/F1 report at end of training

Training data format: JSONL, one record per line
    {"query": "show me revenue by region as a pie chart", "label": "pie"}
"""
from __future__ import annotations

import argparse
import json
import os
import random
from collections import Counter, defaultdict
from pathlib import Path
from typing import List, Tuple

import torch
import torch.nn.functional as F
from sentence_transformers import SentenceTransformer
from sklearn.metrics import classification_report

from ..models.intent_classifier import CHART_TYPES, _IntentHead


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


def load_jsonl(path: Path) -> List[Tuple[str, int]]:
    label2idx = {c: i for i, c in enumerate(CHART_TYPES)}
    rows: List[Tuple[str, int]] = []
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            label = rec["label"]
            if label not in label2idx:
                continue
            rows.append((rec["query"], label2idx[label]))
    return rows


def stratified_split(
    rows: List[Tuple[str, int]], val_frac: float
) -> Tuple[List[Tuple[str, int]], List[Tuple[str, int]]]:
    """Split data ensuring each class is represented proportionally in val."""
    by_class: dict[int, list] = defaultdict(list)
    for item in rows:
        by_class[item[1]].append(item)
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


def batches(xs, bs):
    for i in range(0, len(xs), bs):
        yield xs[i : i + bs]


def _encode_with_grad(encoder: SentenceTransformer, texts: List[str], device: str) -> torch.Tensor:
    """Run the SentenceTransformer with gradients enabled for finetuning."""
    transformer = encoder[0]
    batch = transformer.tokenizer(
        texts, padding=True, truncation=True, return_tensors="pt"
    )
    batch = {k: v.to(device) for k, v in batch.items() if hasattr(v, "to")}
    out = encoder.forward(batch)
    emb = out["sentence_embedding"]
    emb = F.normalize(emb, p=2, dim=1)
    return emb


def _eval_and_maybe_save(head, val_x, val_y, best, patience_state) -> float:
    """Evaluate on val set, track best checkpoint and early stopping."""
    head.eval()
    with torch.no_grad():
        pred = head(val_x).argmax(dim=-1)
        val_acc = (pred == val_y).float().mean().item()
    if val_acc > best["val_acc"]:
        best["val_acc"] = val_acc
        best["state"] = {k: v.clone() for k, v in head.state_dict().items()}
        patience_state["counter"] = 0
    else:
        patience_state["counter"] += 1
    return val_acc


def train_head_only(args, encoder, head, device, train, val, class_weights) -> None:
    with torch.no_grad():
        train_x = encoder.encode(
            [q for q, _ in train], convert_to_tensor=True, normalize_embeddings=True
        ).to(device)
        val_x = encoder.encode(
            [q for q, _ in val], convert_to_tensor=True, normalize_embeddings=True
        ).to(device) if val else None
    train_y = torch.tensor([y for _, y in train], device=device)
    val_y = torch.tensor([y for _, y in val], device=device) if val else None

    opt = torch.optim.AdamW(head.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs)

    best = {"val_acc": 0.0, "state": None}
    patience_state = {"counter": 0}

    for epoch in range(1, args.epochs + 1):
        head.train()
        idx = torch.randperm(len(train_x))
        total_loss = 0.0
        for b in batches(idx.tolist(), args.batch_size):
            b_idx = torch.tensor(b, device=device)
            xb, yb = train_x[b_idx], train_y[b_idx]
            logits = head(xb)
            loss = F.cross_entropy(logits, yb, weight=class_weights)
            opt.zero_grad()
            loss.backward()
            opt.step()
            total_loss += loss.item() * len(b)
        scheduler.step()
        avg_loss = total_loss / len(train_x)

        val_acc = float("nan")
        if val_x is not None:
            val_acc = _eval_and_maybe_save(head, val_x, val_y, best, patience_state)
        lr_now = scheduler.get_last_lr()[0]
        print(f"epoch {epoch:3d}  loss={avg_loss:.4f}  val_acc={val_acc:.3f}  lr={lr_now:.2e}")
        if patience_state["counter"] >= args.patience:
            print(f"early stopping at epoch {epoch} (no improvement for {args.patience} epochs)")
            break

    if best["state"] is not None:
        head.load_state_dict(best["state"])
        print(f"restored best checkpoint (val_acc={best['val_acc']:.3f})")

    # Per-class report
    if val_x is not None:
        head.eval()
        with torch.no_grad():
            preds = head(val_x).argmax(dim=-1).cpu().tolist()
        truths = val_y.cpu().tolist()
        present = sorted(set(truths + preds))
        names = [CHART_TYPES[i] for i in present]
        print("\n" + classification_report(
            truths, preds, labels=present, target_names=names, zero_division=0
        ))


def train_full_finetune(args, encoder, head, device, train, val, class_weights) -> None:
    """Unfreeze the encoder and train end-to-end with differential LRs."""
    for p in encoder.parameters():
        p.requires_grad_(True)

    opt = torch.optim.AdamW(
        [
            {"params": encoder.parameters(), "lr": args.encoder_lr, "weight_decay": 1e-4},
            {"params": head.parameters(), "lr": args.lr, "weight_decay": 1e-4},
        ]
    )
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs)

    train_texts = [q for q, _ in train]
    train_y = torch.tensor([y for _, y in train], device=device)
    val_texts = [q for q, _ in val] if val else []
    val_y = torch.tensor([y for _, y in val], device=device) if val else None

    best = {"val_acc": 0.0, "head_state": None}
    patience_state = {"counter": 0}

    for epoch in range(1, args.epochs + 1):
        encoder.train()
        head.train()
        idx = list(range(len(train_texts)))
        random.shuffle(idx)
        total_loss = 0.0
        for b in batches(idx, args.batch_size):
            xb_texts = [train_texts[i] for i in b]
            yb = train_y[torch.tensor(b, device=device)]
            emb = _encode_with_grad(encoder, xb_texts, device)
            logits = head(emb)
            loss = F.cross_entropy(logits, yb, weight=class_weights)
            opt.zero_grad()
            loss.backward()
            opt.step()
            total_loss += loss.item() * len(b)
        scheduler.step()
        avg_loss = total_loss / len(train_texts)

        val_acc = float("nan")
        if val_texts:
            encoder.eval()
            head.eval()
            with torch.no_grad():
                val_emb = encoder.encode(
                    val_texts, convert_to_tensor=True, normalize_embeddings=True
                ).to(device)
                pred = head(val_emb).argmax(dim=-1)
                val_acc = (pred == val_y).float().mean().item()
            if val_acc > best["val_acc"]:
                best["val_acc"] = val_acc
                best["head_state"] = {k: v.clone() for k, v in head.state_dict().items()}
                patience_state["counter"] = 0
            else:
                patience_state["counter"] += 1

        lr_now = scheduler.get_last_lr()[0]
        print(f"epoch {epoch:3d}  loss={avg_loss:.4f}  val_acc={val_acc:.3f}  lr={lr_now:.2e}")
        if patience_state["counter"] >= args.patience:
            print(f"early stopping at epoch {epoch} (no improvement for {args.patience} epochs)")
            break

    if best["head_state"] is not None:
        head.load_state_dict(best["head_state"])
        print(f"restored best head checkpoint (val_acc={best['val_acc']:.3f})")

    # Per-class report
    if val_texts:
        encoder.eval()
        head.eval()
        with torch.no_grad():
            val_emb = encoder.encode(
                val_texts, convert_to_tensor=True, normalize_embeddings=True
            ).to(device)
            preds = head(val_emb).argmax(dim=-1).cpu().tolist()
        truths = val_y.cpu().tolist()
        present = sorted(set(truths + preds))
        names = [CHART_TYPES[i] for i in present]
        print("\n" + classification_report(
            truths, preds, labels=present, target_names=names, zero_division=0
        ))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--batch-size", type=int, default=64)
    ap.add_argument("--lr", type=float, default=2e-4)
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
    head = _IntentHead(num_classes=len(CHART_TYPES)).to(device)

    rows = load_jsonl(args.data)
    if not rows:
        raise SystemExit(f"no training rows loaded from {args.data}")

    train, val = stratified_split(rows, args.val_frac)
    train_labels = [y for _, y in train]

    print(f"loaded {len(rows)} rows  (train={len(train)}, val={len(val)})  device={device}")
    print(f"mode: {'FULL HF finetune' if args.finetune_encoder else 'head-only (frozen encoder)'}")

    dist = Counter(train_labels)
    print("\nclass distribution (train):")
    for i, name in enumerate(CHART_TYPES):
        if dist[i] > 0:
            print(f"  {name:20s}  {dist[i]:6d}  ({100 * dist[i] / len(train):5.1f}%)")

    class_weights = compute_class_weights(train_labels, len(CHART_TYPES), device)
    print(f"\nclass weights: min={class_weights.min():.2f}, max={class_weights.max():.2f}\n")

    if args.finetune_encoder:
        train_full_finetune(args, encoder, head, device, train, val, class_weights)
    else:
        train_head_only(args, encoder, head, device, train, val, class_weights)

    out = Path(__file__).resolve().parent.parent / "models" / "weights"
    out.mkdir(parents=True, exist_ok=True)
    torch.save(head.state_dict(), out / "intent_head.pt")
    print(f"\nsaved head -> {out / 'intent_head.pt'}")

    if args.finetune_encoder:
        enc_dir = out / "intent_encoder"
        enc_dir.mkdir(parents=True, exist_ok=True)
        encoder.save(str(enc_dir))
        print(f"saved finetuned encoder -> {enc_dir}")


if __name__ == "__main__":
    main()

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

Training data format: JSONL, one record per line
    {"name": "order_date", "values": ["2024-01-02", ...], "label": "temporal"}
"""
from __future__ import annotations

import argparse
import json
import random
from pathlib import Path
from typing import List, Tuple

import numpy as np
import pandas as pd
import torch
import torch.nn.functional as F
from sentence_transformers import SentenceTransformer

from ..models.column_profiler import COLUMN_CLASSES, _ProfilerHead, extract_stat_features


HF_BACKBONE = "sentence-transformers/all-MiniLM-L6-v2"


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
    ap.add_argument("--finetune-encoder", action="store_true",
                    help="Unfreeze the HF MiniLM encoder and train it end-to-end.")
    args = ap.parse_args()

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"

    encoder = SentenceTransformer(HF_BACKBONE, device=device)
    if not args.finetune_encoder:
        encoder.eval()
        for p in encoder.parameters():
            p.requires_grad_(False)
    else:
        for p in encoder.parameters():
            p.requires_grad_(True)

    head = _ProfilerHead().to(device)

    if args.finetune_encoder:
        opt = torch.optim.AdamW(
            [
                {"params": encoder.parameters(), "lr": args.encoder_lr, "weight_decay": 1e-4},
                {"params": head.parameters(), "lr": args.lr, "weight_decay": 1e-4},
            ]
        )
    else:
        opt = torch.optim.AdamW(head.parameters(), lr=args.lr, weight_decay=1e-4)

    rows = load(args.data)
    if not rows:
        raise SystemExit(f"no training rows loaded from {args.data}")
    random.shuffle(rows)
    split = int(len(rows) * (1.0 - args.val_frac))
    train, val = rows[:split], rows[split:]
    print(f"loaded {len(rows)} rows  (train={len(train)}, val={len(val)})  device={device}")
    print(f"mode: {'FULL HF finetune' if args.finetune_encoder else 'head-only (frozen encoder)'}")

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
            loss = F.cross_entropy(logits, y)
            opt.zero_grad(); loss.backward(); opt.step()
            total += loss.item() * len(y)

        head.eval()
        encoder.eval()
        acc = float("nan")
        if val:
            with torch.no_grad():
                x, y = featurize(val, training=False)
                acc = (head(x).argmax(-1) == y).float().mean().item()
        print(f"epoch {epoch:3d}  loss={total/len(train):.4f}  val_acc={acc:.3f}")

    out = Path(__file__).resolve().parent.parent / "models" / "weights"
    out.mkdir(parents=True, exist_ok=True)
    torch.save(head.state_dict(), out / "column_profiler.pt")
    print(f"saved head -> {out / 'column_profiler.pt'}")

    if args.finetune_encoder:
        enc_dir = out / "column_encoder"
        enc_dir.mkdir(parents=True, exist_ok=True)
        encoder.save(str(enc_dir))
        print(f"saved finetuned encoder -> {enc_dir}")


if __name__ == "__main__":
    main()

"""
Fine-tune the deep column profiler on labeled single-column examples.

Training data format: JSONL, one record per line
    {"name": "order_date", "values": ["2024-01-02", "2024-01-03", ...], "label": "temporal"}

Usage:
    python -m python.training.train_column_profiler \
        --data python/data/columns_train.jsonl \
        --epochs 20

Writes the trained head to python/models/weights/column_profiler.pt.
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


def load(path: Path):
    label2idx = {c: i for i, c in enumerate(COLUMN_CLASSES)}
    rows: List[Tuple[np.ndarray, str, int]] = []
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            rec = json.loads(line)
            label = rec["label"]
            if label not in label2idx:
                continue
            series = pd.Series(rec["values"], name=rec["name"])
            feats = extract_stat_features(series)
            text = f"{rec['name']} | " + " | ".join(str(v) for v in rec["values"][:8])
            rows.append((feats, text, label2idx[label]))
    return rows


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--epochs", type=int, default=20)
    ap.add_argument("--batch-size", type=int, default=64)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--val-frac", type=float, default=0.1)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    encoder = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device=device)
    head = _ProfilerHead().to(device)
    opt = torch.optim.AdamW(head.parameters(), lr=args.lr, weight_decay=1e-4)

    rows = load(args.data)
    random.shuffle(rows)
    split = int(len(rows) * (1.0 - args.val_frac))
    train, val = rows[:split], rows[split:]

    def featurize(batch):
        stat = torch.tensor(np.stack([b[0] for b in batch]), device=device)
        sem = encoder.encode([b[1] for b in batch], convert_to_tensor=True, normalize_embeddings=True).to(device)
        y = torch.tensor([b[2] for b in batch], device=device)
        return torch.cat([stat, sem], dim=-1), y

    for epoch in range(1, args.epochs + 1):
        head.train()
        random.shuffle(train)
        total = 0.0
        for i in range(0, len(train), args.batch_size):
            x, y = featurize(train[i : i + args.batch_size])
            logits = head(x)
            loss = F.cross_entropy(logits, y)
            opt.zero_grad(); loss.backward(); opt.step()
            total += loss.item() * len(y)

        head.eval()
        if val:
            with torch.no_grad():
                x, y = featurize(val)
                acc = (head(x).argmax(-1) == y).float().mean().item()
        else:
            acc = float("nan")
        print(f"epoch {epoch:3d}  loss={total/len(train):.4f}  val_acc={acc:.3f}")

    out = Path(__file__).resolve().parent.parent / "models" / "weights"
    out.mkdir(parents=True, exist_ok=True)
    torch.save(head.state_dict(), out / "column_profiler.pt")
    print(f"saved -> {out / 'column_profiler.pt'}")


if __name__ == "__main__":
    main()

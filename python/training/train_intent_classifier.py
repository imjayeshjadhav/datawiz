"""
Fine-tune the chart-intent MLP head on labeled (query, chart_type) pairs.

Training data format: JSONL, one record per line
    {"query": "show me revenue by region as a pie chart", "label": "pie"}

Usage:
    python -m python.training.train_intent_classifier \
        --data python/data/intent_train.jsonl \
        --epochs 30 --batch-size 64 --lr 2e-4

Writes the trained head to python/models/weights/intent_head.pt.
"""
from __future__ import annotations

import argparse
import json
import random
from pathlib import Path
from typing import List, Tuple

import torch
import torch.nn.functional as F
from sentence_transformers import SentenceTransformer

from ..models.intent_classifier import CHART_TYPES, _IntentHead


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


def batches(xs, bs):
    for i in range(0, len(xs), bs):
        yield xs[i : i + bs]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--batch-size", type=int, default=64)
    ap.add_argument("--lr", type=float, default=2e-4)
    ap.add_argument("--val-frac", type=float, default=0.1)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    random.seed(args.seed)
    torch.manual_seed(args.seed)

    device = "cuda" if torch.cuda.is_available() else "cpu"
    encoder = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device=device)
    encoder.eval()
    head = _IntentHead(num_classes=len(CHART_TYPES)).to(device)

    rows = load_jsonl(args.data)
    random.shuffle(rows)
    split = int(len(rows) * (1.0 - args.val_frac))
    train, val = rows[:split], rows[split:]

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

    for epoch in range(1, args.epochs + 1):
        head.train()
        idx = torch.randperm(len(train_x))
        total_loss = 0.0
        for b in batches(idx.tolist(), args.batch_size):
            b_idx = torch.tensor(b, device=device)
            xb = train_x[b_idx]
            yb = train_y[b_idx]
            logits = head(xb)
            loss = F.cross_entropy(logits, yb)
            opt.zero_grad()
            loss.backward()
            opt.step()
            total_loss += loss.item() * len(b)
        avg_loss = total_loss / len(train_x)

        val_acc = float("nan")
        if val_x is not None:
            head.eval()
            with torch.no_grad():
                pred = head(val_x).argmax(dim=-1)
                val_acc = (pred == val_y).float().mean().item()
        print(f"epoch {epoch:3d}  loss={avg_loss:.4f}  val_acc={val_acc:.3f}")

    out = Path(__file__).resolve().parent.parent / "models" / "weights"
    out.mkdir(parents=True, exist_ok=True)
    torch.save(head.state_dict(), out / "intent_head.pt")
    print(f"saved -> {out / 'intent_head.pt'}")


if __name__ == "__main__":
    main()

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

Training data format: JSONL, one record per line
    {"query": "show me revenue by region as a pie chart", "label": "pie"}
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


HF_BACKBONE = "sentence-transformers/all-MiniLM-L6-v2"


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


def _encode_with_grad(encoder: SentenceTransformer, texts: List[str], device: str) -> torch.Tensor:
    """Run the SentenceTransformer with gradients enabled, so the encoder
    parameters actually update during finetuning. The `.encode()` API runs
    under torch.no_grad(), which is useless for training. We also go through
    the underlying HF tokenizer directly to stay compatible across ST
    versions (the tokenize/preprocess API has changed)."""
    transformer = encoder[0]  # the Transformer module wraps the HF tokenizer
    batch = transformer.tokenizer(
        texts, padding=True, truncation=True, return_tensors="pt"
    )
    batch = {k: v.to(device) for k, v in batch.items() if hasattr(v, "to")}
    out = encoder.forward(batch)
    emb = out["sentence_embedding"]
    emb = F.normalize(emb, p=2, dim=1)
    return emb


def train_head_only(args, encoder, head, device, train, val) -> None:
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


def train_full_finetune(args, encoder, head, device, train, val) -> None:
    """Unfreeze the encoder and train end-to-end with differential LRs."""
    for p in encoder.parameters():
        p.requires_grad_(True)

    opt = torch.optim.AdamW(
        [
            {"params": encoder.parameters(), "lr": args.encoder_lr, "weight_decay": 1e-4},
            {"params": head.parameters(), "lr": args.lr, "weight_decay": 1e-4},
        ]
    )

    train_texts = [q for q, _ in train]
    train_y = torch.tensor([y for _, y in train], device=device)
    val_texts = [q for q, _ in val] if val else []
    val_y = torch.tensor([y for _, y in val], device=device) if val else None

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
            loss = F.cross_entropy(logits, yb)
            opt.zero_grad()
            loss.backward()
            opt.step()
            total_loss += loss.item() * len(b)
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
        print(f"epoch {epoch:3d}  loss={avg_loss:.4f}  val_acc={val_acc:.3f}")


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
    head = _IntentHead(num_classes=len(CHART_TYPES)).to(device)

    rows = load_jsonl(args.data)
    if not rows:
        raise SystemExit(f"no training rows loaded from {args.data}")
    random.shuffle(rows)
    split = int(len(rows) * (1.0 - args.val_frac))
    train, val = rows[:split], rows[split:]
    print(f"loaded {len(rows)} rows  (train={len(train)}, val={len(val)})  device={device}")
    print(f"mode: {'FULL HF finetune' if args.finetune_encoder else 'head-only (frozen encoder)'}")

    if args.finetune_encoder:
        train_full_finetune(args, encoder, head, device, train, val)
    else:
        train_head_only(args, encoder, head, device, train, val)

    out = Path(__file__).resolve().parent.parent / "models" / "weights"
    out.mkdir(parents=True, exist_ok=True)
    torch.save(head.state_dict(), out / "intent_head.pt")
    print(f"saved head -> {out / 'intent_head.pt'}")

    if args.finetune_encoder:
        enc_dir = out / "intent_encoder"
        enc_dir.mkdir(parents=True, exist_ok=True)
        encoder.save(str(enc_dir))
        print(f"saved finetuned encoder -> {enc_dir}")


if __name__ == "__main__":
    main()

"""
Augment the intent training dataset to fix class imbalance.

Generates additional training examples by:
  1. Verb/phrase template variation  ("show me X" -> "visualize X")
  2. Synonym substitution            ("revenue" -> "sales")
  3. Random word dropout              (drop 10% of words)

Two modes:
  --balance     Oversample minority classes up to the majority class count.
  --factor N    Generate N augmented copies of every sample (default).

Usage:
    python -m python.training.augment_intent \
        --input python/data/intent_train.jsonl \
        --output python/data/intent_train_aug.jsonl \
        --balance

    python -m python.training.augment_intent \
        --input python/data/intent_train.jsonl \
        --output python/data/intent_train_aug.jsonl \
        --factor 2
"""
from __future__ import annotations

import argparse
import json
import random
import re
from collections import Counter
from pathlib import Path


TEMPLATES = [
    "show me {rest}",
    "display {rest}",
    "visualize {rest}",
    "create a chart of {rest}",
    "plot {rest}",
    "generate {rest}",
    "give me {rest}",
    "i want to see {rest}",
    "can you show {rest}",
    "draw {rest}",
    "{rest}",
]

SYNONYMS = {
    "revenue": ["sales", "income", "turnover", "earnings"],
    "sales": ["revenue", "income", "turnover"],
    "profit": ["earnings", "net income", "margin"],
    "cost": ["expense", "spending", "expenditure"],
    "price": ["cost", "rate", "value"],
    "quantity": ["amount", "count", "volume", "number"],
    "region": ["area", "territory", "zone", "location"],
    "category": ["group", "type", "segment", "class"],
    "product": ["item", "goods", "merchandise"],
    "customer": ["client", "buyer", "consumer"],
    "date": ["time", "period", "month", "year"],
    "country": ["nation", "state", "region"],
    "city": ["town", "municipality", "metro"],
    "department": ["division", "unit", "team"],
    "employee": ["staff", "worker", "personnel"],
    "average": ["avg", "mean"],
    "total": ["sum", "aggregate"],
    "compare": ["contrast", "versus", "vs"],
    "top": ["highest", "best", "leading", "most"],
    "bottom": ["lowest", "worst", "least"],
    "show": ["display", "visualize", "present", "plot"],
    "trend": ["pattern", "trajectory", "movement"],
    "distribution": ["spread", "breakdown", "range"],
    "growth": ["increase", "rise", "gain"],
    "decline": ["decrease", "drop", "fall", "reduction"],
}

_LEADING_VERBS = re.compile(
    r"^(show\s+me|display|visualize|create|plot|generate|give\s+me|"
    r"draw|i\s+want\s+to\s+see|can\s+you\s+show)\s+",
    re.I,
)

# Build reverse lookup
_SYNONYM_LOOKUP: dict[str, list[str]] = {}
for _word, _syns in SYNONYMS.items():
    _SYNONYM_LOOKUP[_word] = _syns
    for _s in _syns:
        if _s not in _SYNONYM_LOOKUP:
            _SYNONYM_LOOKUP[_s] = [_word] + [x for x in _syns if x != _s]


def _apply_template(query: str) -> str:
    q = _LEADING_VERBS.sub("", query).strip()
    if not q:
        return query
    return random.choice(TEMPLATES).format(rest=q)


def _apply_synonyms(query: str) -> str:
    words = query.split()
    candidates = [(i, w.lower()) for i, w in enumerate(words) if w.lower() in _SYNONYM_LOOKUP]
    if not candidates:
        return query
    idx, word = random.choice(candidates)
    words[idx] = random.choice(_SYNONYM_LOOKUP[word])
    return " ".join(words)


def _apply_dropout(query: str, p: float = 0.1) -> str:
    words = query.split()
    if len(words) <= 3:
        return query
    kept = [w for w in words if random.random() > p]
    return " ".join(kept) if len(kept) >= 3 else query


def augment_one(query: str) -> str:
    funcs = [_apply_template, _apply_synonyms, _apply_dropout]
    random.shuffle(funcs)
    q = query
    for f in funcs[: random.randint(1, 2)]:
        q = f(q)
    return q


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", type=Path, required=True)
    ap.add_argument("--output", type=Path, required=True)
    ap.add_argument("--factor", type=int, default=3,
                    help="Augmented copies per sample (ignored with --balance).")
    ap.add_argument("--balance", action="store_true",
                    help="Oversample minority classes to match the majority class count.")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    random.seed(args.seed)

    records: list[dict] = []
    with args.input.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                records.append(json.loads(line))

    dist = Counter(r["label"] for r in records)
    max_count = max(dist.values())
    print(f"original: {len(records)} samples, {len(dist)} classes")
    for label, count in dist.most_common():
        print(f"  {label:20s}  {count:6d}")

    augmented = list(records)

    if args.balance:
        by_class: dict[str, list] = {}
        for r in records:
            by_class.setdefault(r["label"], []).append(r)
        for label, items in by_class.items():
            needed = max_count - len(items)
            for _ in range(needed):
                src = random.choice(items)
                augmented.append({"query": augment_one(src["query"]), "label": label})
    else:
        for r in records:
            for _ in range(args.factor):
                augmented.append({"query": augment_one(r["query"]), "label": r["label"]})

    random.shuffle(augmented)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8") as fh:
        for r in augmented:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")

    new_dist = Counter(r["label"] for r in augmented)
    print(f"\naugmented: {len(augmented)} samples")
    for label, count in new_dist.most_common():
        print(f"  {label:20s}  {count:6d}")
    print(f"\nsaved -> {args.output}")


if __name__ == "__main__":
    main()

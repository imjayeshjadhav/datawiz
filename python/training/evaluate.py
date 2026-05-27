"""
Evaluate trained DataWiz ML models with per-class metrics and confusion matrix.

Usage:
    python -m python.training.evaluate intent \
        --data python/data/intent_train.jsonl

    python -m python.training.evaluate column \
        --data python/data/columns_train.jsonl --val-frac 0.2
"""
from __future__ import annotations

import argparse
import json
import random
from collections import defaultdict
from pathlib import Path

import pandas as pd
from sklearn.metrics import classification_report, confusion_matrix

from ..models.intent_classifier import CHART_TYPES, ChartIntentClassifier
from ..models.column_profiler import COLUMN_CLASSES, DeepColumnProfiler


def stratified_split(items, label_fn, val_frac):
    """Split items into train/val with proportional class representation."""
    by_class: dict = defaultdict(list)
    for item in items:
        by_class[label_fn(item)].append(item)
    train, val = [], []
    for cls_items in by_class.values():
        random.shuffle(cls_items)
        n_val = max(1, int(len(cls_items) * val_frac))
        val.extend(cls_items[:n_val])
        train.extend(cls_items[n_val:])
    return train, val


def _print_confusion_matrix(y_true, y_pred, labels):
    cm = confusion_matrix(y_true, y_pred, labels=labels)
    max_label_len = max(len(l) for l in labels)
    col_width = max(max_label_len, 5) + 1

    header = " " * (max_label_len + 2)
    for l in labels:
        header += f"{l[:col_width - 1]:>{col_width}s}"
    print(header)
    for i, label in enumerate(labels):
        row = f"{label:>{max_label_len}s}  "
        for j in range(len(labels)):
            row += f"{cm[i, j]:>{col_width}d}"
        print(row)


def evaluate_intent(args) -> None:
    rows = []
    with args.data.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                rows.append(json.loads(line))

    _, val = stratified_split(rows, lambda r: r["label"], args.val_frac)
    print(f"evaluating on {len(val)} held-out samples\n")

    model = ChartIntentClassifier()
    if not model._head_trained:
        print("WARNING: no trained weights found — evaluating zero-shot fallback\n")

    y_true, y_pred, confidences = [], [], []
    for r in val:
        pred_label, conf = model.top1(r["query"])
        y_true.append(r["label"])
        y_pred.append(pred_label)
        confidences.append(conf)

    present_labels = sorted(set(y_true + y_pred))
    print(classification_report(y_true, y_pred, labels=present_labels, zero_division=0))

    print("\nconfusion matrix (rows=true, cols=predicted):")
    _print_confusion_matrix(y_true, y_pred, present_labels)

    avg_conf = sum(confidences) / len(confidences)
    correct_conf = [c for c, t, p in zip(confidences, y_true, y_pred) if t == p]
    wrong_conf = [c for c, t, p in zip(confidences, y_true, y_pred) if t != p]
    print(f"\navg confidence: {avg_conf:.3f}")
    if correct_conf:
        print(f"  correct predictions: {sum(correct_conf) / len(correct_conf):.3f}")
    if wrong_conf:
        print(f"  wrong predictions:   {sum(wrong_conf) / len(wrong_conf):.3f}")

    # Show worst misclassifications
    errors = [(r["query"], t, p, c) for r, t, p, c in zip(val, y_true, y_pred, confidences) if t != p]
    errors.sort(key=lambda x: -x[3])  # highest confidence errors first
    if errors:
        print(f"\ntop {min(10, len(errors))} highest-confidence errors:")
        for query, true, pred, conf in errors[:10]:
            print(f"  [{conf:.2f}] true={true:16s} pred={pred:16s}  \"{query[:60]}\"")


def evaluate_column(args) -> None:
    rows = []
    with args.data.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                rows.append(json.loads(line))

    _, val = stratified_split(rows, lambda r: r["label"], args.val_frac)
    print(f"evaluating on {len(val)} held-out samples\n")

    model = DeepColumnProfiler()
    if not model._trained:
        print("WARNING: no trained weights found — evaluating rule-based fallback\n")

    y_true, y_pred, confidences = [], [], []
    for r in val:
        series = pd.Series(r["values"], name=r["name"])
        pred_label, conf = model.predict(series)
        y_true.append(r["label"])
        y_pred.append(pred_label)
        confidences.append(conf)

    present_labels = sorted(set(y_true + y_pred))
    print(classification_report(y_true, y_pred, labels=present_labels, zero_division=0))

    print("\nconfusion matrix (rows=true, cols=predicted):")
    _print_confusion_matrix(y_true, y_pred, present_labels)

    # Show errors
    errors = [(r["name"], t, p, c) for r, t, p, c in zip(val, y_true, y_pred, confidences) if t != p]
    if errors:
        print(f"\nmisclassified columns:")
        for name, true, pred, conf in errors:
            print(f"  [{conf:.2f}] true={true:16s} pred={pred:16s}  \"{name}\"")


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="model", required=True)

    intent_p = sub.add_parser("intent", help="Evaluate intent classifier")
    intent_p.add_argument("--data", type=Path, required=True)
    intent_p.add_argument("--val-frac", type=float, default=0.1)
    intent_p.add_argument("--seed", type=int, default=42)

    col_p = sub.add_parser("column", help="Evaluate column profiler")
    col_p.add_argument("--data", type=Path, required=True)
    col_p.add_argument("--val-frac", type=float, default=0.2)
    col_p.add_argument("--seed", type=int, default=42)

    args = ap.parse_args()
    random.seed(args.seed)

    if args.model == "intent":
        evaluate_intent(args)
    else:
        evaluate_column(args)


if __name__ == "__main__":
    main()

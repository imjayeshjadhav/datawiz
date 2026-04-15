"""
Build a labeled single-column training set for the DeepColumnProfiler
from the real business/finance CSVs fetched by fetch_business_data.py.

For each CSV column we:
  1. Sample up to N rows.
  2. Run the existing rule-based profiler (_rule_fallback) to assign a
     label (numeric / categorical / temporal / identifier / text / boolean).
  3. Keep rows where the rule is confident (>= min_conf) and the column
     has enough non-null cells. This gives high-quality labels without
     hand annotation — the neural model then learns to generalize from
     these rule labels to edge cases the rules miss.

Usage:
    python -m python.data.build_column_dataset \
        --in-dir python/data/raw/business \
        --out python/data/columns_train.jsonl
"""
from __future__ import annotations

import argparse
import collections
import json
import random
from pathlib import Path
from typing import List

import pandas as pd

from ..models.column_profiler import DeepColumnProfiler, extract_stat_features


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--in-dir", type=Path,
                    default=Path(__file__).resolve().parent / "raw" / "business")
    ap.add_argument("--out", type=Path,
                    default=Path(__file__).resolve().parent.parent.parent / "python" / "data" / "columns_train.jsonl")
    ap.add_argument("--rows-per-col", type=int, default=40)
    ap.add_argument("--min-non-null", type=int, default=10)
    ap.add_argument("--min-conf", type=float, default=0.7)
    ap.add_argument("--seed", type=int, default=13)
    args = ap.parse_args()

    if not args.in_dir.exists():
        raise SystemExit(
            f"missing {args.in_dir}. Run: python -m python.data.fetch_business_data first."
        )

    rng = random.Random(args.seed)
    profiler = DeepColumnProfiler()  # uses rule fallback if weights missing

    out_rows: List[dict] = []
    label_counts = collections.Counter()
    dataset_counts = collections.Counter()

    paths = sorted(
        list(args.in_dir.rglob("*.csv"))
        + list(args.in_dir.rglob("*.xlsx"))
        + list(args.in_dir.rglob("*.xls"))
        + list(args.in_dir.rglob("*.tsv"))
    )
    if not paths:
        raise SystemExit(f"no CSV/Excel/TSV files in {args.in_dir}")

    def _read_frames(path: Path):
        """Yield (sheet_tag, DataFrame) tuples. Excel files may have many sheets."""
        ext = path.suffix.lower()
        try:
            if ext in (".xlsx", ".xls"):
                sheets = pd.read_excel(path, sheet_name=None)
                for sheet_name, df in sheets.items():
                    yield f"{path.stem}::{sheet_name}", df
            elif ext == ".tsv":
                yield path.stem, pd.read_csv(path, sep="\t", low_memory=False)
            else:  # .csv
                yield path.stem, pd.read_csv(path, low_memory=False)
        except Exception as e:
            print(f"  ! skip {path.name}: {e}")

    for path in paths:
      for sheet_tag, df in _read_frames(path):
        if df is None or df.empty:
            continue
        for col_name in df.columns:
            series = df[col_name]
            non_null = series.dropna()
            if len(non_null) < args.min_non_null:
                continue

            sample = non_null.astype(str)
            if len(sample) > args.rows_per_col:
                sample = sample.sample(n=args.rows_per_col, random_state=rng.randint(0, 2**31))
            values = sample.tolist()

            label, conf = profiler.predict(series)
            if conf < args.min_conf:
                continue

            out_rows.append({
                "name": str(col_name),
                "values": values,
                "label": label,
            })
            label_counts[label] += 1
            dataset_counts[sheet_tag] += 1

    if not out_rows:
        raise SystemExit("no training rows produced — check the input CSVs.")

    args.out.parent.mkdir(parents=True, exist_ok=True)
    rng.shuffle(out_rows)
    with args.out.open("w", encoding="utf-8") as fh:
        for r in out_rows:
            fh.write(json.dumps(r, default=str) + "\n")

    print(f"\nwrote {len(out_rows)} rows -> {args.out}")
    print("label distribution:")
    for label, count in label_counts.most_common():
        print(f"  {label:12s}  {count}")
    print(f"drawn from {len(dataset_counts)} CSVs")


if __name__ == "__main__":
    main()

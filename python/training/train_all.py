"""
One-shot training pipeline for DataWiz.

Runs the full sequence:
  1. Fetch real business/finance CSVs                (fetch_business_data)
  2. Build the intent-classifier dataset from nvBench (build_nvbench_intent_dataset)
  3. Build the column-profiler dataset from CSVs+XLSX (build_column_dataset)
  4. Full HF finetune of ChartIntentClassifier        (train_intent_classifier --finetune-encoder)
  5. Full HF finetune of DeepColumnProfiler           (train_column_profiler --finetune-encoder)

Steps 1-3 are skipped automatically if their output files already exist,
so re-running this script only re-trains by default. Pass --rebuild-data
to force dataset regeneration.

Usage (from the `datawiz` repo root):
    python -m python.training.train_all
    python -m python.training.train_all --intent-epochs 6 --profiler-epochs 8
    python -m python.training.train_all --rebuild-data
    python -m python.training.train_all --head-only   # skip encoder finetune (fast)
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent.parent  # datawiz/
INTENT_JSONL = ROOT / "python" / "data" / "intent_train.jsonl"
COLUMNS_JSONL = ROOT / "python" / "data" / "columns_train.jsonl"
BUSINESS_DIR = ROOT / "python" / "data" / "raw" / "business"
NVBENCH_JSON = ROOT / "python" / "data" / "raw" / "NVBench.json"


def _step(title: str) -> None:
    print(f"\n{'='*70}\n  {title}\n{'='*70}", flush=True)


def _run(module: str, args: list[str]) -> None:
    cmd = [sys.executable, "-m", module, *args]
    print(f"  > {' '.join(cmd)}", flush=True)
    t0 = time.time()
    result = subprocess.run(cmd, cwd=ROOT)
    dt = time.time() - t0
    if result.returncode != 0:
        raise SystemExit(f"  !! step failed ({module}) after {dt:.1f}s — aborting.")
    print(f"  ok ({dt:.1f}s)", flush=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rebuild-data", action="store_true",
                    help="Regenerate intent/column JSONLs even if they exist.")
    ap.add_argument("--head-only", action="store_true",
                    help="Skip --finetune-encoder (faster, frozen encoder).")
    ap.add_argument("--intent-epochs", type=int, default=4)
    ap.add_argument("--profiler-epochs", type=int, default=6)
    ap.add_argument("--batch-size", type=int, default=32)
    args = ap.parse_args()

    overall_t0 = time.time()

    # ---------- 1. fetch business CSVs ----------
    if args.rebuild_data or not any(BUSINESS_DIR.glob("*.csv")):
        _step("1/5  Fetching real business/finance CSVs")
        _run("python.data.fetch_business_data", [])
    else:
        _step("1/5  Fetching real business/finance CSVs  [cached]")

    # ---------- 2. build intent dataset from nvBench ----------
    if args.rebuild_data or not INTENT_JSONL.exists():
        _step("2/5  Building intent-classifier dataset from nvBench")
        _run("python.data.build_nvbench_intent_dataset", [])
    else:
        _step("2/5  Building intent-classifier dataset  [cached]")

    # ---------- 3. build column-profiler dataset ----------
    if args.rebuild_data or not COLUMNS_JSONL.exists():
        _step("3/5  Building column-profiler dataset from real CSVs/XLSX")
        _run("python.data.build_column_dataset", [])
    else:
        _step("3/5  Building column-profiler dataset  [cached]")

    # ---------- 4. train intent classifier ----------
    _step(f"4/5  Training ChartIntentClassifier  ({'head-only' if args.head_only else 'full HF finetune'})")
    intent_args = [
        "--data", str(INTENT_JSONL),
        "--epochs", str(args.intent_epochs),
        "--batch-size", str(args.batch_size),
    ]
    if not args.head_only:
        intent_args.append("--finetune-encoder")
    _run("python.training.train_intent_classifier", intent_args)

    # ---------- 5. train column profiler ----------
    _step(f"5/5  Training DeepColumnProfiler  ({'head-only' if args.head_only else 'full HF finetune'})")
    profiler_args = [
        "--data", str(COLUMNS_JSONL),
        "--epochs", str(args.profiler_epochs),
        "--batch-size", str(args.batch_size),
    ]
    if not args.head_only:
        profiler_args.append("--finetune-encoder")
    _run("python.training.train_column_profiler", profiler_args)

    total = time.time() - overall_t0
    print(f"\n{'='*70}\n  DONE in {total/60:.1f} min\n{'='*70}")
    print("  weights written to python/models/weights/")
    print("  restart uvicorn to pick up the trained models.")


if __name__ == "__main__":
    main()

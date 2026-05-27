"""
One-shot training pipeline for DataWiz.

Runs the full sequence:
  1. Fetch real business/finance CSVs                (fetch_business_data)
  2. Build the intent-classifier dataset from nvBench (build_nvbench_intent_dataset)
  3. Build the column-profiler dataset from CSVs+XLSX (build_column_dataset)
  4. Augment intent data (balance minority classes)   (augment_intent --balance)
  5. Full HF finetune of ChartIntentClassifier        (train_intent_classifier --finetune-encoder)
  6. Full HF finetune of DeepColumnProfiler           (train_column_profiler --finetune-encoder)
  7. Evaluate both models                             (evaluate intent / column)

Steps 1-3 are skipped automatically if their output files already exist,
so re-running this script only re-trains by default. Pass --rebuild-data
to force dataset regeneration.

Usage (from the `datawiz` repo root):
    python -m python.training.train_all
    python -m python.training.train_all --intent-epochs 6 --profiler-epochs 8
    python -m python.training.train_all --rebuild-data
    python -m python.training.train_all --head-only   # skip encoder finetune (fast)
    python -m python.training.train_all --skip-augment # skip data augmentation
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent.parent  # datawiz/
INTENT_JSONL = ROOT / "python" / "data" / "intent_train.jsonl"
INTENT_AUG_JSONL = ROOT / "python" / "data" / "intent_train_aug.jsonl"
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
    ap.add_argument("--skip-augment", action="store_true",
                    help="Skip data augmentation step.")
    ap.add_argument("--skip-eval", action="store_true",
                    help="Skip evaluation step.")
    ap.add_argument("--intent-epochs", type=int, default=4)
    ap.add_argument("--profiler-epochs", type=int, default=6)
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--patience", type=int, default=5,
                    help="Early stopping patience for both models.")
    args = ap.parse_args()

    total_steps = 7
    overall_t0 = time.time()

    # ---------- 1. fetch business CSVs ----------
    if args.rebuild_data or not any(BUSINESS_DIR.glob("*.csv")):
        _step(f"1/{total_steps}  Fetching real business/finance CSVs")
        _run("python.data.fetch_business_data", [])
    else:
        _step(f"1/{total_steps}  Fetching real business/finance CSVs  [cached]")

    # ---------- 2. build intent dataset from nvBench ----------
    if args.rebuild_data or not INTENT_JSONL.exists():
        _step(f"2/{total_steps}  Building intent-classifier dataset from nvBench")
        _run("python.data.build_nvbench_intent_dataset", [])
    else:
        _step(f"2/{total_steps}  Building intent-classifier dataset  [cached]")

    # ---------- 3. build column-profiler dataset ----------
    if args.rebuild_data or not COLUMNS_JSONL.exists():
        _step(f"3/{total_steps}  Building column-profiler dataset from real CSVs/XLSX")
        _run("python.data.build_column_dataset", [])
    else:
        _step(f"3/{total_steps}  Building column-profiler dataset  [cached]")

    # ---------- 4. augment intent data ----------
    intent_data = INTENT_JSONL
    if not args.skip_augment:
        if args.rebuild_data or not INTENT_AUG_JSONL.exists():
            _step(f"4/{total_steps}  Augmenting intent data (balancing minority classes)")
            _run("python.training.augment_intent", [
                "--input", str(INTENT_JSONL),
                "--output", str(INTENT_AUG_JSONL),
                "--balance",
            ])
        else:
            _step(f"4/{total_steps}  Augmenting intent data  [cached]")
        intent_data = INTENT_AUG_JSONL
    else:
        _step(f"4/{total_steps}  Augmenting intent data  [skipped]")

    # ---------- 5. train intent classifier ----------
    mode = "head-only" if args.head_only else "full HF finetune"
    _step(f"5/{total_steps}  Training ChartIntentClassifier  ({mode})")
    intent_args = [
        "--data", str(intent_data),
        "--epochs", str(args.intent_epochs),
        "--batch-size", str(args.batch_size),
        "--patience", str(args.patience),
    ]
    if not args.head_only:
        intent_args.append("--finetune-encoder")
    _run("python.training.train_intent_classifier", intent_args)

    # ---------- 6. train column profiler ----------
    _step(f"6/{total_steps}  Training DeepColumnProfiler  ({mode})")
    profiler_args = [
        "--data", str(COLUMNS_JSONL),
        "--epochs", str(args.profiler_epochs),
        "--batch-size", str(args.batch_size),
        "--patience", str(args.patience),
    ]
    if not args.head_only:
        profiler_args.append("--finetune-encoder")
    _run("python.training.train_column_profiler", profiler_args)

    # ---------- 7. evaluate both models ----------
    if not args.skip_eval:
        _step(f"7/{total_steps}  Evaluating trained models")
        print("\n--- Intent Classifier ---")
        _run("python.training.evaluate", [
            "intent", "--data", str(intent_data),
        ])
        print("\n--- Column Profiler ---")
        _run("python.training.evaluate", [
            "column", "--data", str(COLUMNS_JSONL), "--val-frac", "0.2",
        ])
    else:
        _step(f"7/{total_steps}  Evaluation  [skipped]")

    total = time.time() - overall_t0
    print(f"\n{'='*70}\n  DONE in {total / 60:.1f} min\n{'='*70}")
    print("  weights written to python/models/weights/")
    print("  restart uvicorn to pick up the trained models.")


if __name__ == "__main__":
    main()

"""
Download nvBench and convert it into JSONL training data for the
ChartIntentClassifier.

nvBench (Luo et al., EMNLP 2021) is a human-annotated benchmark of
~25,000 natural-language queries paired with visualization specs across
7 chart families:

    Bar, Stacked Bar, Pie, Line, Grouping Line, Scatter, Grouping Scatter

We keep each NL paraphrase as its own training example and remap the
chart label to the 18-class taxonomy used by ChartIntentClassifier.
The remaining 11 chart types in our taxonomy (heatmap, radar, treemap,
funnel, box_plot, histogram, etc.) are not covered by nvBench and fall
back to the zero-shot prototype matcher at inference time.

Source: https://github.com/TsinghuaDatabaseGroup/nvBench

Usage:
    python -m python.data.build_nvbench_intent_dataset \
        --out python/data/intent_train.jsonl
"""
from __future__ import annotations

import argparse
import collections
import json
import random
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Dict

from ..models.intent_classifier import CHART_TYPES


NVBENCH_URL = "https://raw.githubusercontent.com/TsinghuaDatabaseGroup/nvBench/main/NVBench.json"


# Map nvBench chart labels -> our 18-class taxonomy.
NVBENCH_TO_OURS: Dict[str, str] = {
    "Bar": "bar",
    "Stacked Bar": "stacked_bar",
    "Pie": "pie",
    "Line": "line",
    "Grouping Line": "multi_line",
    "Scatter": "scatter",
    "Grouping Scatter": "scatter",  # same chart type, just colored by group
}


def download(url: str, out_path: Path, timeout: float = 120.0) -> None:
    if out_path.exists() and out_path.stat().st_size > 0:
        return
    print(f"downloading {url} -> {out_path}")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "datawiz-fetch/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = resp.read()
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as e:
        raise SystemExit(f"download failed: {e}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(data)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--nvbench-path", type=Path,
                    default=Path(__file__).resolve().parent / "raw" / "NVBench.json")
    ap.add_argument("--out", type=Path,
                    default=Path(__file__).resolve().parent.parent.parent / "python" / "data" / "intent_train.jsonl")
    ap.add_argument("--seed", type=int, default=29)
    args = ap.parse_args()

    download(NVBENCH_URL, args.nvbench_path)

    with args.nvbench_path.open("r", encoding="utf-8") as fh:
        bench = json.load(fh)

    our_labels = set(CHART_TYPES)
    rng = random.Random(args.seed)

    rows = []
    label_counts = collections.Counter()
    skipped = 0

    for _, entry in bench.items():
        nv_chart = (entry.get("chart") or "").strip()
        ours = NVBENCH_TO_OURS.get(nv_chart)
        if ours is None or ours not in our_labels:
            skipped += 1
            continue

        for q in entry.get("nl_queries", []):
            q = (q or "").strip()
            if not q:
                continue
            rows.append({"query": q, "label": ours})
            label_counts[ours] += 1

    if not rows:
        raise SystemExit("no usable rows extracted from nvBench")

    args.out.parent.mkdir(parents=True, exist_ok=True)
    rng.shuffle(rows)
    with args.out.open("w", encoding="utf-8") as fh:
        for r in rows:
            fh.write(json.dumps(r) + "\n")

    print(f"\nwrote {len(rows)} rows -> {args.out}")
    print(f"skipped {skipped} entries whose chart type has no mapping")
    print("label distribution:")
    for label, count in label_counts.most_common():
        print(f"  {label:12s}  {count}")
    covered = set(label_counts)
    uncovered = sorted(our_labels - covered)
    print(f"\ncovers {len(covered)}/{len(our_labels)} chart classes.")
    print(f"uncovered (will use zero-shot fallback at inference): {', '.join(uncovered)}")


if __name__ == "__main__":
    main()

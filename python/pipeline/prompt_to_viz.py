"""
End-to-end Prompt-to-Visualization pipeline.

Stages:
    1. Parse   — semantic column matching + chart intent classification
    2. Resolve — bind the predicted chart type to concrete (x, y, group) axes,
                 choosing aggregation based on detected verbs
    3. Emit    — produce a frontend-ready VizSpec the Next.js ChartRenderer
                 can consume directly

This is the single entry point for `/api/nlp`.
"""
from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from typing import Dict, List, Optional, Sequence

from ..models.intent_classifier import ChartIntentClassifier
from ..models.semantic_matcher import MatchedColumn, SemanticColumnMatcher


_AGG_PATTERNS = {
    "avg":   re.compile(r"\b(average|avg|mean)\b", re.I),
    "sum":   re.compile(r"\b(sum|total)\b", re.I),
    "count": re.compile(r"\b(count|how many|number of)\b", re.I),
    "max":   re.compile(r"\b(max|highest|top|largest)\b", re.I),
    "min":   re.compile(r"\b(min|lowest|bottom|smallest)\b", re.I),
}


@dataclass
class VizSpec:
    type: str
    title: str
    x: str
    y: str
    aggregation: str = "sum"
    group_by: Optional[str] = None
    extras: Dict = field(default_factory=dict)
    confidence: float = 0.0
    interpretation: str = ""
    matched_columns: List[str] = field(default_factory=list)
    query: str = ""

    def to_dict(self) -> Dict:
        d = asdict(self)
        d.update(d.pop("extras"))
        return d


class PromptToVizPipeline:
    def __init__(
        self,
        intent_classifier: ChartIntentClassifier | None = None,
        matcher: SemanticColumnMatcher | None = None,
    ):
        self.intent = intent_classifier or ChartIntentClassifier()
        self.matcher = matcher or SemanticColumnMatcher(encoder=self.intent.encoder)

    @staticmethod
    def _detect_agg(query: str) -> str:
        for agg, pat in _AGG_PATTERNS.items():
            if pat.search(query):
                return agg
        return "sum"

    @staticmethod
    def _split_by_type(matched: Sequence[MatchedColumn], all_cols: Sequence[Dict]):
        mset = {m.name for m in matched}
        mnum = [m.name for m in matched if m.dtype == "numeric"]
        mcat = [m.name for m in matched if m.dtype == "categorical"]
        mtime = [m.name for m in matched if m.dtype == "temporal"]
        anum = [c["name"] for c in all_cols if c.get("type") == "numeric"]
        acat = [c["name"] for c in all_cols if c.get("type") == "categorical"]
        atime = [c["name"] for c in all_cols if c.get("type") == "temporal"]
        return mnum, mcat, mtime, anum, acat, atime, mset

    def run(self, query: str, columns: List[Dict]) -> VizSpec:
        chart_type, chart_conf = self.intent.top1(query)
        matched = self.matcher.match(query, columns)
        agg = self._detect_agg(query)

        mnum, mcat, mtime, anum, acat, atime, _ = self._split_by_type(matched, columns)

        def first(*lists):
            for lst in lists:
                if lst:
                    return lst[0]
            return None

        x = y = None
        extras: Dict = {}

        if chart_type in ("pie", "donut", "treemap", "funnel"):
            x = first(mcat, acat)
            y = first(mnum, anum)
            extras = {"category": x, "value": y}
        elif chart_type in ("line", "area", "multi_line", "combo"):
            x = first(mtime, atime, mcat, acat)
            y = first(mnum, anum)
            if chart_type in ("multi_line", "combo") and len(anum) >= 2:
                extras = {"y2": anum[1] if anum[0] == y else anum[0]}
        elif chart_type in ("scatter", "bubble"):
            x = first(mnum, anum)
            remaining = [n for n in (mnum + anum) if n != x]
            y = remaining[0] if remaining else x
            if chart_type == "bubble" and len(anum) >= 3:
                size = next((n for n in anum if n not in (x, y)), None)
                if size:
                    extras = {"size": size}
        elif chart_type == "heatmap":
            x = first(mcat, acat)
            remaining_cat = [c for c in (mcat + acat) if c != x]
            y = remaining_cat[0] if remaining_cat else x
            extras = {"value": first(mnum, anum)}
        elif chart_type == "histogram":
            x = first(mnum, anum)
            y = None
        elif chart_type == "radar":
            x = "metric"
            y = "value"
            metrics = mnum or anum[:6]
            extras = {"metrics": metrics[:6]}
        elif chart_type == "box_plot":
            x = first(mcat, acat)
            y = first(mnum, anum)
        else:
            x = first(mcat, acat, mtime, atime)
            y = first(mnum, anum)

        group_by = None
        m = re.search(r"\bby\s+([\w\s]+?)(?:\s*$|\s+(?:and|over|in|for|from|with))", query, re.I)
        if m:
            token = m.group(1).strip().lower()
            for c in columns:
                cname = c["name"].lower().replace("_", " ")
                if token in cname or cname in token:
                    group_by = c["name"]
                    break

        if not x and columns:
            x = columns[0]["name"]
        if not y and chart_type != "histogram" and columns:
            y = (anum[0] if anum else columns[-1]["name"])

        semantic_conf = max((m.score for m in matched), default=0.0)
        confidence = round(min(0.4 * chart_conf + 0.4 * semantic_conf + 0.2, 1.0), 3)

        spec = VizSpec(
            type=chart_type,
            title=f"{y or 'Values'} by {x}" if x else (y or "Chart"),
            x=x or "",
            y=y or "",
            aggregation=agg,
            group_by=group_by,
            extras=extras,
            confidence=confidence,
            interpretation=f"{chart_type.upper()} | x={x} | y={y} | agg={agg}",
            matched_columns=[m.name for m in matched],
            query=query,
        )
        return spec

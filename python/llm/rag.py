"""
BM25-ish retrieval over the user's live column profile.

We build a doc per column from `{name, type, sample_values}`, score each
doc against the tokens in the user query, and hand the top-K back to the
prompt builders. The goal is to keep the LLM context lean even for wide
datasets — instead of pasting all 200 columns, we only paste the 8 that
actually matter for this turn, plus a compact name+type index of the
rest so the model can still reference them.
"""
from __future__ import annotations

import math
import re
from typing import Any, Dict, List, Optional


_STOP = {
    "a","an","and","are","as","at","be","but","by","for","from","has","have",
    "in","is","it","its","of","on","or","that","the","to","was","were","will",
    "with","what","how","why","when","where","which","who","do","does","my",
    "me","i","you","your","this","these","those","can","could","should","would",
    "show","give","tell","find","get","make","please","want","need","chart",
    "graph","plot","visualize","visualise","about",
}


def _tokens(s: Any) -> List[str]:
    if s is None:
        return []
    raw = re.sub(r"[_\-]+", " ", str(s).lower())
    return [w for w in re.split(r"[^a-z0-9]+", raw) if w and w not in _STOP and len(w) >= 2]


def _doc_for(col: Dict[str, Any]) -> List[str]:
    parts: List[str] = [str(col.get("name", ""))]
    if col.get("type"):
        parts.append(str(col["type"]))
    for v in (col.get("sample_values") or col.get("sampleValues") or [])[:8]:
        parts.append(str(v))
    toks: List[str] = []
    for p in parts:
        toks.extend(_tokens(p))
    return toks


def retrieve_columns(query: str, columns: List[Dict[str, Any]], k: int = 8) -> List[Dict[str, Any]]:
    if not columns:
        return []
    q_tokens = set(_tokens(query))
    if not q_tokens:
        return columns[:k]

    docs = [(c, _doc_for(c)) for c in columns]
    N = len(docs)
    df: Dict[str, int] = {}
    for _, toks in docs:
        for t in set(toks):
            df[t] = df.get(t, 0) + 1

    scored: List[tuple[float, Dict[str, Any]]] = []
    for col, toks in docs:
        tf: Dict[str, int] = {}
        for t in toks:
            tf[t] = tf.get(t, 0) + 1
        score = 0.0
        for qt in q_tokens:
            f = tf.get(qt, 0)
            if not f:
                continue
            idf = math.log(1 + (N - df.get(qt, 0) + 0.5) / (df.get(qt, 0) + 0.5))
            score += idf * (f / (f + 1.2))
        if qt_type := col.get("type"):
            if qt_type in q_tokens:
                score += 0.5
        scored.append((score, col))

    scored.sort(key=lambda x: x[0], reverse=True)
    top = [c for s, c in scored if s > 0][:k]
    if len(top) < min(k, len(columns)):
        for c in columns:
            if c not in top:
                top.append(c)
                if len(top) >= min(k, len(columns)):
                    break
    return top


def _compact_column(c: Dict[str, Any]) -> Dict[str, Any]:
    stats = c.get("stats") or {}
    keep = {}
    for key in ("min", "max", "mean", "median", "stdDev", "unique", "top", "sum"):
        v = stats.get(key)
        if v is not None:
            keep[key] = v
    return {
        "name": c.get("name"),
        "type": c.get("type"),
        "unique": c.get("unique") or stats.get("unique"),
        "nulls": c.get("nulls"),
        "sample": (c.get("sample_values") or c.get("sampleValues") or [])[:4],
        "stats": keep or None,
    }


def build_rag_context(
    *,
    query: str,
    dataset: Optional[Dict[str, Any]],
    analysis: Optional[Dict[str, Any]],
    current_page: Optional[str] = None,
    recent_charts: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    if not dataset or not analysis:
        return {
            "dataset": None,
            "summary": None,
            "relevant_columns": [],
            "all_column_names": [],
            "correlations": [],
            "recent_charts": recent_charts or [],
            "current_page": current_page or "/",
        }
    columns = analysis.get("columns") or []
    relevant = [_compact_column(c) for c in retrieve_columns(query, columns, k=8)]
    return {
        "dataset": {
            "file_name": dataset.get("fileName") or dataset.get("file_name"),
            "row_count": dataset.get("rowCount") or dataset.get("row_count"),
            "column_count": dataset.get("columnCount") or dataset.get("column_count"),
        },
        "summary": analysis.get("summary"),
        "relevant_columns": relevant,
        "all_column_names": [{"name": c.get("name"), "type": c.get("type")} for c in columns],
        "correlations": (analysis.get("correlations") or [])[:8],
        "recent_charts": (recent_charts or [])[-5:],
        "current_page": current_page or "/",
    }

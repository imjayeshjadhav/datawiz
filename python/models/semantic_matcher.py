"""
Semantic column matcher.

Given a user query ("show me revenue by region") and a set of columns
from the dataset, decide which columns the user is referring to. We do
this with sentence-transformer embeddings and cosine similarity, which
handles synonyms (revenue ~ sales ~ turnover) that a regex-based matcher
misses.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Sequence

import torch
from sentence_transformers import SentenceTransformer


@dataclass
class MatchedColumn:
    name: str
    dtype: str
    score: float


class SemanticColumnMatcher:
    def __init__(self, encoder: SentenceTransformer | None = None, device: str | None = None):
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        if encoder is None:
            src = "sentence-transformers/all-MiniLM-L6-v2"
            try:
                encoder = SentenceTransformer(src, device=self.device)
            except (OSError, RuntimeError):
                encoder = SentenceTransformer(
                    src, device=self.device, local_files_only=True
                )
        self.encoder = encoder
        self.encoder.eval()

    @staticmethod
    def _describe(col: Dict) -> str:
        name = col["name"].replace("_", " ").replace("-", " ")
        dtype = col.get("type", "unknown")
        sample = col.get("sample_values") or []
        sample_str = ", ".join(str(s) for s in sample[:5])
        return f"{name} ({dtype}) examples: {sample_str}"

    @torch.no_grad()
    def match(
        self,
        query: str,
        columns: Sequence[Dict],
        threshold: float = 0.35,
        top_k: int = 4,
    ) -> List[MatchedColumn]:
        if not columns:
            return []
        descriptions = [self._describe(c) for c in columns]
        col_emb = self.encoder.encode(descriptions, convert_to_tensor=True, normalize_embeddings=True).to(self.device)
        q_emb = self.encoder.encode([query], convert_to_tensor=True, normalize_embeddings=True).to(self.device)
        sims = (q_emb @ col_emb.T).squeeze(0).cpu().tolist()

        scored = [
            MatchedColumn(name=c["name"], dtype=c.get("type", "unknown"), score=float(s))
            for c, s in zip(columns, sims)
        ]
        scored.sort(key=lambda m: m.score, reverse=True)
        return [m for m in scored[:top_k] if m.score >= threshold]

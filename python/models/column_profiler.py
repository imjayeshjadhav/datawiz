"""
Deep column profiler — classifies a pandas Series into one of:

    numeric, categorical, temporal, identifier, text, boolean

Pure statistical heuristics get close but fail on edge cases (ZIP codes
stored as ints are identifiers, not numerics; "Q1 2024" is temporal;
comma-separated numbers stored as strings are numeric). We combine two
signal sources and fuse them with a small MLP:

  1. Statistical features (20-d vector)
       unique_ratio, null_ratio, mean_len, std_len, numeric_parseable,
       date_parseable, int_parseable, entropy, has_currency, has_percent,
       contains_comma_sep, alpha_ratio, digit_ratio, bool_like, ...

  2. Semantic embedding of the column name + a sample of values,
     via sentence-transformers (384-d).

Fusion head:   [20 + 384] -> 256 -> 128 -> 6 classes.

If no trained weights are present, we return a rule-based fallback so
the system keeps working. Train with `training/train_column_profiler.py`.
"""
from __future__ import annotations

import math
import re
from pathlib import Path
from typing import List

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import torch.nn.functional as F
from sentence_transformers import SentenceTransformer


COLUMN_CLASSES: List[str] = [
    "numeric", "categorical", "temporal", "identifier", "text", "boolean",
]

STAT_DIM = 20
EMB_DIM = 384

_CURRENCY = re.compile(r"[$€£¥₹]")
_PERCENT = re.compile(r"%")
_DATEISH = re.compile(
    r"^\s*(\d{1,4}[-/]\d{1,2}[-/]\d{1,4}|\d{4}|q[1-4]\s*\d{4}|[A-Za-z]{3,9}\s+\d{1,4})\s*$"
)
_BOOL_VALUES = {"true", "false", "yes", "no", "y", "n", "0", "1", "t", "f"}


def extract_stat_features(series: pd.Series) -> np.ndarray:
    s = series.dropna()
    n = len(s)
    if n == 0:
        return np.zeros(STAT_DIM, dtype=np.float32)

    str_vals = s.astype(str)
    lens = str_vals.str.len().to_numpy()
    unique_ratio = s.nunique() / max(n, 1)
    null_ratio = series.isna().mean()

    numeric_parseable = pd.to_numeric(str_vals, errors="coerce").notna().mean()
    int_parseable = pd.to_numeric(str_vals, errors="coerce").dropna().apply(lambda x: float(x).is_integer()).mean() if numeric_parseable > 0 else 0.0
    try:
        date_parseable = pd.to_datetime(str_vals, errors="coerce", format="mixed").notna().mean()
    except Exception:
        date_parseable = 0.0

    lower = str_vals.str.lower()
    bool_like = lower.isin(_BOOL_VALUES).mean()
    has_currency = str_vals.str.contains(_CURRENCY, regex=True).mean()
    has_percent = str_vals.str.contains(_PERCENT, regex=True).mean()
    contains_comma_sep = str_vals.str.contains(r"^\d{1,3}(,\d{3})+(\.\d+)?$", regex=True).mean()
    dateish = str_vals.str.match(_DATEISH).mean()

    alpha = str_vals.str.count(r"[A-Za-z]").sum()
    digit = str_vals.str.count(r"\d").sum()
    total_chars = max(lens.sum(), 1)
    alpha_ratio = alpha / total_chars
    digit_ratio = digit / total_chars

    vc = s.value_counts(normalize=True)
    entropy = float(-(vc * np.log2(vc + 1e-12)).sum())
    max_freq = float(vc.iloc[0]) if len(vc) else 0.0

    name_has_id = 1.0 if re.search(r"(^|_)id($|_)|uuid|guid", series.name or "", re.I) else 0.0
    name_has_date = 1.0 if re.search(r"date|time|day|month|year|dt", series.name or "", re.I) else 0.0

    feats = np.array([
        unique_ratio, null_ratio,
        float(lens.mean()), float(lens.std() if len(lens) > 1 else 0.0),
        numeric_parseable, int_parseable, date_parseable,
        bool_like, has_currency, has_percent, contains_comma_sep, dateish,
        alpha_ratio, digit_ratio,
        entropy / 10.0, max_freq,
        math.log1p(n) / 20.0, math.log1p(s.nunique()) / 20.0,
        name_has_id, name_has_date,
    ], dtype=np.float32)
    return feats


class _ProfilerHead(nn.Module):
    def __init__(self, stat_dim: int = STAT_DIM, emb_dim: int = EMB_DIM, num_classes: int = len(COLUMN_CLASSES)):
        super().__init__()
        self.stat_dim = stat_dim
        self.stat_norm = nn.BatchNorm1d(stat_dim)
        self.net = nn.Sequential(
            nn.Linear(stat_dim + emb_dim, 256),
            nn.BatchNorm1d(256),
            nn.GELU(),
            nn.Dropout(0.2),
            nn.Linear(256, 128),
            nn.BatchNorm1d(128),
            nn.GELU(),
            nn.Dropout(0.2),
            nn.Linear(128, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        stat, emb = x[:, :self.stat_dim], x[:, self.stat_dim:]
        stat = self.stat_norm(stat)
        return self.net(torch.cat([stat, emb], dim=-1))


class DeepColumnProfiler:
    def __init__(self, weights_path: str | None = None, device: str | None = None):
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")

        # Prefer a locally finetuned encoder from train_column_profiler.py
        # --finetune-encoder if one exists.
        local_encoder = Path(__file__).parent / "weights" / "column_encoder"
        encoder_src = str(local_encoder) if local_encoder.exists() else "sentence-transformers/all-MiniLM-L6-v2"
        try:
            self.encoder = SentenceTransformer(encoder_src, device=self.device)
        except (OSError, RuntimeError):
            self.encoder = SentenceTransformer(
                encoder_src, device=self.device, local_files_only=True
            )
        self.encoder.eval()
        self._encoder_finetuned = local_encoder.exists()

        self.head = _ProfilerHead().to(self.device)
        self._trained = False

        ckpt = Path(weights_path) if weights_path else Path(__file__).parent / "weights" / "column_profiler.pt"
        if ckpt.exists():
            self.head.load_state_dict(torch.load(ckpt, map_location=self.device))
            self._trained = True
        self.head.eval()

    @torch.no_grad()
    def _semantic_vector(self, series: pd.Series) -> torch.Tensor:
        name = str(series.name or "column")
        sample = series.dropna().astype(str).head(8).tolist()
        text = f"{name} | " + " | ".join(sample)
        return self.encoder.encode([text], convert_to_tensor=True, normalize_embeddings=True).to(self.device)

    def predict(self, series: pd.Series) -> tuple[str, float]:
        stat = torch.from_numpy(extract_stat_features(series)).to(self.device).unsqueeze(0)
        sem = self._semantic_vector(series)
        x = torch.cat([stat, sem], dim=-1)

        if self._trained:
            with torch.no_grad():
                probs = F.softmax(self.head(x).squeeze(0), dim=-1)
            idx = int(torch.argmax(probs).item())
            return COLUMN_CLASSES[idx], float(probs[idx].item())

        return self._rule_fallback(series, stat.squeeze(0).cpu().numpy())

    @staticmethod
    def _rule_fallback(series: pd.Series, f: np.ndarray) -> tuple[str, float]:
        unique_ratio, null_ratio, _, _, numeric_parseable, int_parseable, date_parseable, bool_like = f[:8]
        n = len(series.dropna())

        if bool_like > 0.9:
            return "boolean", 0.95
        if date_parseable > 0.85:
            return "temporal", 0.9
        if numeric_parseable > 0.9:
            if int_parseable > 0.95 and unique_ratio > 0.95 and n > 20:
                return "identifier", 0.8
            return "numeric", 0.9
        if unique_ratio < 0.5 and series.nunique() <= max(50, n * 0.2):
            return "categorical", 0.75
        if unique_ratio > 0.95:
            return "identifier", 0.7
        return "text", 0.6

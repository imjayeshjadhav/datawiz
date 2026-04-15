"""
Autoencoder-based anomaly / outlier detector for tabular numeric data.

Used by the /cleaning stage to flag rows whose numeric fingerprint is far
from the learned manifold. Reconstruction error > threshold => anomaly.

Architecture (fully connected, symmetric):
    in_dim -> 32 -> 16 -> 8  (bottleneck)
          <- 32 <- 16 <- 8

We fit on the fly per-dataset (a few hundred epochs on the CPU is fast
for typical dashboard datasets) because there is no single "universal"
numeric distribution to pretrain against.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import List

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from sklearn.preprocessing import StandardScaler


@dataclass
class AnomalyReport:
    row_indices: List[int]
    scores: List[float]
    threshold: float


class _AE(nn.Module):
    def __init__(self, in_dim: int):
        super().__init__()
        h1 = max(in_dim * 2, 16)
        h2 = max(in_dim, 8)
        h3 = max(in_dim // 2, 4)
        self.encoder = nn.Sequential(
            nn.Linear(in_dim, h1), nn.GELU(),
            nn.Linear(h1, h2), nn.GELU(),
            nn.Linear(h2, h3),
        )
        self.decoder = nn.Sequential(
            nn.Linear(h3, h2), nn.GELU(),
            nn.Linear(h2, h1), nn.GELU(),
            nn.Linear(h1, in_dim),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.decoder(self.encoder(x))


class TabularAutoencoder:
    def __init__(self, device: str | None = None):
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        self.scaler: StandardScaler | None = None
        self.model: _AE | None = None
        self.columns: List[str] = []

    def fit(self, df: pd.DataFrame, numeric_columns: List[str], epochs: int = 200, lr: float = 1e-3) -> None:
        self.columns = [c for c in numeric_columns if c in df.columns]
        if not self.columns:
            return
        x = df[self.columns].apply(pd.to_numeric, errors="coerce").fillna(df[self.columns].median(numeric_only=True))
        x = x.to_numpy(dtype=np.float32)
        if len(x) < 10:
            return
        self.scaler = StandardScaler().fit(x)
        xs = torch.from_numpy(self.scaler.transform(x).astype(np.float32)).to(self.device)

        self.model = _AE(in_dim=xs.shape[1]).to(self.device)
        opt = torch.optim.Adam(self.model.parameters(), lr=lr)
        loss_fn = nn.MSELoss()
        self.model.train()
        for _ in range(epochs):
            opt.zero_grad()
            pred = self.model(xs)
            loss = loss_fn(pred, xs)
            loss.backward()
            opt.step()
        self.model.eval()

    @torch.no_grad()
    def detect(self, df: pd.DataFrame, contamination: float = 0.03) -> AnomalyReport:
        if self.model is None or self.scaler is None or not self.columns:
            return AnomalyReport(row_indices=[], scores=[], threshold=0.0)
        x = df[self.columns].apply(pd.to_numeric, errors="coerce").fillna(df[self.columns].median(numeric_only=True))
        xs = torch.from_numpy(self.scaler.transform(x.to_numpy(dtype=np.float32))).to(self.device)
        recon = self.model(xs)
        err = ((recon - xs) ** 2).mean(dim=1).cpu().numpy()
        threshold = float(np.quantile(err, 1.0 - contamination))
        idx = [int(i) for i, e in enumerate(err) if e > threshold]
        scores = [float(e) for e in err]
        return AnomalyReport(row_indices=idx, scores=scores, threshold=threshold)

"""
Deep-learning chart-type intent classifier.

Architecture:
    sentence-transformers/all-MiniLM-L6-v2  (frozen encoder, 384-d)
        -> Linear(384, 256) -> GELU -> Dropout(0.2)
        -> Linear(256, 128) -> GELU -> Dropout(0.2)
        -> Linear(128, num_classes)

The encoder gives us a semantic embedding of the user's natural-language
query. A small MLP head fine-tuned on (query, chart_type) pairs maps it
to one of the 18 chart types the dashboard can render.

At inference time, if no fine-tuned head is found on disk, the classifier
falls back to zero-shot matching by embedding canonical chart descriptions
and taking the argmax cosine similarity. This keeps the system usable even
before anyone has trained the head.
"""
from __future__ import annotations

from pathlib import Path
from typing import List, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F

from sentence_transformers import SentenceTransformer


CHART_TYPES: List[str] = [
    "bar", "horizontal_bar", "stacked_bar", "grouped_bar",
    "line", "multi_line", "area", "combo",
    "pie", "donut", "treemap", "funnel",
    "scatter", "bubble", "heatmap", "histogram",
    "radar", "box_plot",
]

CHART_DESCRIPTIONS = {
    "bar": "bar chart comparing categories, ranking, top N, highest lowest",
    "horizontal_bar": "horizontal sideways bar ranking long category names",
    "stacked_bar": "stacked bar showing composition within categories",
    "grouped_bar": "grouped clustered side by side bars comparing subgroups",
    "line": "line chart showing a trend over time, growth, decline",
    "multi_line": "multiple lines comparing several metrics over time",
    "area": "filled area chart showing cumulative volume over time",
    "combo": "combo dual axis chart mixing bar and line",
    "pie": "pie chart proportion share percentage breakdown",
    "donut": "donut doughnut ring showing share of total",
    "treemap": "treemap rectangular hierarchy of nested categories",
    "funnel": "funnel conversion drop off across pipeline stages",
    "scatter": "scatter plot correlation relationship between two numbers",
    "bubble": "bubble chart three numeric dimensions including size",
    "heatmap": "heatmap matrix intensity across two categories",
    "histogram": "histogram frequency distribution of a numeric column",
    "radar": "radar spider chart profile multi dimensional comparison",
    "box_plot": "box plot whisker quartile distribution by group",
}


class _IntentHead(nn.Module):
    def __init__(self, in_dim: int = 384, num_classes: int = len(CHART_TYPES)):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_dim, 256),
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
        return self.net(x)


class ChartIntentClassifier:
    def __init__(self, weights_path: str | None = None, device: str | None = None):
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")

        # If the user ran training with --finetune-encoder, a locally finetuned
        # copy of MiniLM lives in weights/intent_encoder/. Prefer that over the
        # vanilla HF checkpoint so inference uses the same representation the
        # head was trained against.
        local_encoder = Path(__file__).parent / "weights" / "intent_encoder"
        encoder_src = str(local_encoder) if local_encoder.exists() else "sentence-transformers/all-MiniLM-L6-v2"
        try:
            self.encoder = SentenceTransformer(encoder_src, device=self.device)
        except (OSError, RuntimeError):
            # Network unreachable but model is in the HF cache — load offline
            self.encoder = SentenceTransformer(
                encoder_src, device=self.device, local_files_only=True
            )
        self.encoder.eval()
        self._encoder_finetuned = local_encoder.exists()

        self.classes = CHART_TYPES
        self.head = _IntentHead(num_classes=len(self.classes)).to(self.device)
        self._head_trained = False

        ckpt = Path(weights_path) if weights_path else Path(__file__).parent / "weights" / "intent_head.pt"
        if ckpt.exists():
            state = torch.load(ckpt, map_location=self.device)
            self.head.load_state_dict(state)
            self._head_trained = True
        self.head.eval()

        with torch.no_grad():
            self._chart_proto = self.encoder.encode(
                [CHART_DESCRIPTIONS[c] for c in self.classes],
                convert_to_tensor=True,
                normalize_embeddings=True,
            ).to(self.device)

    @torch.no_grad()
    def embed(self, query: str) -> torch.Tensor:
        return self.encoder.encode([query], convert_to_tensor=True, normalize_embeddings=True).to(self.device)

    @torch.no_grad()
    def predict(self, query: str, top_k: int = 3) -> List[Tuple[str, float]]:
        emb = self.embed(query)
        if self._head_trained:
            logits = self.head(emb).squeeze(0)
            probs = F.softmax(logits, dim=-1)
        else:
            sims = (emb @ self._chart_proto.T).squeeze(0)
            probs = F.softmax(sims * 8.0, dim=-1)
        vals, idxs = torch.topk(probs, k=min(top_k, len(self.classes)))
        return [(self.classes[int(i)], float(v)) for v, i in zip(vals, idxs)]

    def top1(self, query: str) -> Tuple[str, float]:
        return self.predict(query, top_k=1)[0]

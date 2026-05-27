"""
FastAPI entry point for the DataWiz deep-learning + Groq backend.

Deep-learning endpoints (existing):
    POST /profile         — deep column-type classifier on a raw DataFrame
    POST /nlp             — prompt-to-viz via the DL pipeline (rule fallback)
    POST /suggestions     — starter queries for a given column set
    POST /anomalies       — autoencoder outlier detection

Groq + RAG endpoints (new):
    POST /chat            — dynamic chatbot with RAG and JSON actions
    POST /viz             — Groq-planned prompt-to-viz (semantic + domain-aware)
    POST /recommend       — domain-aware chart recommendations for /dashboard
    POST /review          — AI review / summary of a rendered chart
    GET  /health          — liveness + Groq + model warm status

Run:
    uvicorn python.main:app --host 0.0.0.0 --port 8000 --reload
"""
from __future__ import annotations

from contextlib import asynccontextmanager
import io
import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

import pandas as pd
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .models import (
    ChartIntentClassifier,
    DeepColumnProfiler,
    SemanticColumnMatcher,
    TabularAutoencoder,
)
from .pipeline import PromptToVizPipeline
from .llm import GroqClient, build_rag_context, prompts
from .llm.groq_client import GroqError


class _State:
    intent: ChartIntentClassifier | None = None
    matcher: SemanticColumnMatcher | None = None
    profiler: DeepColumnProfiler | None = None
    pipeline: PromptToVizPipeline | None = None
    groq: GroqClient | None = None


state = _State()


@asynccontextmanager
async def lifespan(app: FastAPI):
    state.intent = ChartIntentClassifier()
    state.matcher = SemanticColumnMatcher(encoder=state.intent.encoder)
    state.profiler = DeepColumnProfiler()
    state.pipeline = PromptToVizPipeline(
        intent_classifier=state.intent, matcher=state.matcher
    )
    state.groq = GroqClient()
    yield
    if state.groq:
        await state.groq.close()


app = FastAPI(title="DataWiz Backend", version="0.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "ok": True,
        "dl_models_loaded": all([state.intent, state.matcher, state.profiler, state.pipeline]),
        "groq_ready": bool(state.groq and state.groq.ready),
        "model": state.groq.model if state.groq else None,
    }


# ---------- existing DL endpoints ----------

class NLPQuery(BaseModel):
    query: str
    columns: List[Dict[str, Any]]


@app.post("/nlp")
def nlp(req: NLPQuery) -> Dict[str, Any]:
    if not state.pipeline:
        raise HTTPException(503, "pipeline not ready")
    return state.pipeline.run(req.query, req.columns).to_dict()


class SuggestReq(BaseModel):
    columns: List[Dict[str, Any]]


@app.post("/suggestions")
def suggestions(req: SuggestReq) -> Dict[str, List[str]]:
    cols = req.columns
    num = [c["name"] for c in cols if c.get("type") == "numeric"]
    cat = [c["name"] for c in cols if c.get("type") == "categorical"]
    tim = [c["name"] for c in cols if c.get("type") == "temporal"]
    out: List[str] = []
    if cat and num:
        out += [f"Show {num[0]} by {cat[0]}", f"Pie of {num[0]} by {cat[0]}"]
    if tim and num:
        out.append(f"Trend of {num[0]} over time")
    if len(num) >= 2:
        out.append(f"Scatter of {num[0]} vs {num[1]}")
    if len(cat) >= 2 and num:
        out.append(f"Heatmap of {num[0]} by {cat[0]} and {cat[1]}")
    if num:
        out.append(f"Histogram of {num[0]}")
    return {"suggestions": out[:8]}


@app.post("/profile")
async def profile(file: UploadFile = File(...)) -> Dict[str, Any]:
    if not state.profiler:
        raise HTTPException(503, "profiler not ready")
    raw = await file.read()
    name = (file.filename or "").lower()
    try:
        if name.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(raw))
        elif name.endswith(".tsv"):
            df = pd.read_csv(io.BytesIO(raw), sep="\t")
        elif name.endswith(".json"):
            df = pd.read_json(io.BytesIO(raw))
        elif name.endswith((".xls", ".xlsx")):
            df = pd.read_excel(io.BytesIO(raw))
        else:
            raise HTTPException(400, f"unsupported file type: {file.filename}")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(400, f"failed to parse: {e}")

    columns = []
    for col in df.columns:
        dtype, conf = state.profiler.predict(df[col])
        columns.append({
            "name": col,
            "type": dtype,
            "confidence": round(conf, 3),
            "nulls": int(df[col].isna().sum()),
            "unique": int(df[col].nunique()),
            "sample_values": df[col].dropna().astype(str).head(5).tolist(),
        })
    return {"summary": {"rows": int(len(df)), "columns": int(len(df.columns))}, "columns": columns}


class AnomalyReq(BaseModel):
    rows: List[Dict[str, Any]]
    numeric_columns: List[str]
    contamination: float = 0.03


@app.post("/anomalies")
def anomalies(req: AnomalyReq) -> Dict[str, Any]:
    df = pd.DataFrame(req.rows)
    ae = TabularAutoencoder()
    ae.fit(df, req.numeric_columns, epochs=150)
    report = ae.detect(df, contamination=req.contamination)
    return {
        "outlier_row_indices": report.row_indices,
        "scores": report.scores,
        "threshold": report.threshold,
    }


# ---------- Groq-powered endpoints ----------

def _require_groq() -> GroqClient:
    if not state.groq or not state.groq.ready:
        raise HTTPException(503, "GROQ_API_KEY not configured on the backend")
    return state.groq


class ChatReq(BaseModel):
    message: str
    history: Optional[List[Dict[str, str]]] = None
    dataset: Optional[Dict[str, Any]] = None
    analysis: Optional[Dict[str, Any]] = None
    current_page: Optional[str] = "/"
    recent_charts: Optional[List[Dict[str, Any]]] = None


@app.post("/chat")
async def chat(req: ChatReq) -> Dict[str, Any]:
    groq = _require_groq()
    rag = build_rag_context(
        query=req.message,
        dataset=req.dataset,
        analysis=req.analysis,
        current_page=req.current_page,
        recent_charts=req.recent_charts,
    )
    system = prompts.chat_system(rag)
    try:
        out = await groq.chat_json(system=system, user=req.message, history=req.history)
    except GroqError as e:
        raise HTTPException(502, str(e))

    reply = (out.get("reply") or "").strip()
    action = out.get("action") or {"type": "none"}
    follow_ups = out.get("follow_ups") or []
    return {"reply": reply, "action": action, "follow_ups": follow_ups}


class VizReq(BaseModel):
    query: str
    dataset: Optional[Dict[str, Any]] = None
    analysis: Dict[str, Any]


@app.post("/viz")
async def viz(req: VizReq) -> Dict[str, Any]:
    groq = _require_groq()
    rag = build_rag_context(
        query=req.query,
        dataset=req.dataset,
        analysis=req.analysis,
    )
    system = prompts.viz_system(rag)
    try:
        out = await groq.chat_json(system=system, user=req.query, temperature=0.1)
    except GroqError as e:
        # Fall back to the deep-learning pipeline so the page never hard-fails.
        if state.pipeline:
            spec = state.pipeline.run(req.query, req.analysis.get("columns") or [])
            return {"spec": spec.to_dict(), "explanation": "fallback: deep-learning pipeline", "source": "dl"}
        raise HTTPException(502, str(e))
    return {
        "spec": out.get("spec") or {},
        "explanation": out.get("explanation") or "",
        "domain_value": out.get("domain_value") or "",
        "source": "groq",
    }


class RecommendReq(BaseModel):
    dataset: Optional[Dict[str, Any]] = None
    analysis: Dict[str, Any]


@app.post("/recommend")
async def recommend(req: RecommendReq) -> Dict[str, Any]:
    groq = _require_groq()
    rag = build_rag_context(
        query="",  # empty; we pass the full column profile
        dataset=req.dataset,
        analysis=req.analysis,
    )
    # For /recommend we want the FULL column profile, not a RAG subset,
    # since the LLM is inferring the domain from all columns at once.
    rag["relevant_columns"] = [
        {
            "name": c.get("name"),
            "type": c.get("type"),
            "unique": c.get("unique") or (c.get("stats") or {}).get("unique"),
            "nulls": c.get("nulls"),
            "sample": (c.get("sample_values") or c.get("sampleValues") or [])[:4],
            "stats": {k: (c.get("stats") or {}).get(k) for k in ("min", "max", "mean", "median", "stdDev", "top", "sum") if (c.get("stats") or {}).get(k) is not None} or None,
        }
        for c in (req.analysis.get("columns") or [])[:60]
    ]
    system = prompts.recommend_system(rag)
    user = "Recommend the most useful charts for this dataset, tailored to its domain."
    try:
        out = await groq.chat_json(system=system, user=user, temperature=0.3, max_tokens=2048)
    except GroqError as e:
        raise HTTPException(502, str(e))

    charts = out.get("charts") or []
    # Defensive: drop any chart that references a column not in the analysis.
    valid = {c.get("name") for c in (req.analysis.get("columns") or [])}
    kept = []
    for c in charts:
        for key in ("x", "y", "y2", "stack", "size", "category", "value"):
            v = c.get(key)
            if v and v not in valid:
                c[key] = None
        metrics = [m for m in (c.get("metrics") or []) if m in valid]
        if metrics:
            c["metrics"] = metrics
        if c.get("type") and (c.get("x") or c.get("metrics")):
            kept.append(c)
    return {
        "domain": out.get("domain") or "unknown",
        "narrative": out.get("narrative") or "",
        "key_metrics": out.get("key_metrics") or [],
        "charts": kept,
    }


class ReviewReq(BaseModel):
    spec: Dict[str, Any]
    chart_data: List[Dict[str, Any]]
    dataset: Optional[Dict[str, Any]] = None
    analysis: Optional[Dict[str, Any]] = None


@app.post("/review")
async def review(req: ReviewReq) -> Dict[str, Any]:
    groq = _require_groq()
    rag = build_rag_context(
        query=req.spec.get("title") or req.spec.get("type") or "",
        dataset=req.dataset,
        analysis=req.analysis,
    )
    # Cap chart data payload at 40 rows to keep tokens low.
    preview = json.dumps(req.chart_data[:40], default=str, indent=2)
    system = prompts.review_system(rag, req.spec, preview)
    user = "Write the review."
    try:
        out = await groq.chat_json(system=system, user=user, temperature=0.3, max_tokens=700)
    except GroqError as e:
        raise HTTPException(502, str(e))
    return {
        "headline": out.get("headline") or "",
        "summary": out.get("summary") or "",
        "findings": out.get("findings") or [],
        "suggested_next": out.get("suggested_next") or "",
    }

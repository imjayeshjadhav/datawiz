# DataWiz — Deep Learning Backend

Prompt-to-Visualization pipeline for the DataWiz analytical dashboard.
Replaces the regex-based JavaScript NLP engine in `client/lib/nlpEngine.js`
with a real deep-learning stack.

## Models

| Model | File | Architecture |
| --- | --- | --- |
| Chart intent classifier | `models/intent_classifier.py` | MiniLM-L6 encoder (frozen) + 3-layer MLP head over 18 chart types |
| Deep column profiler | `models/column_profiler.py` | 20-d statistical features + MiniLM name/sample embedding → MLP → 6 types |
| Semantic column matcher | `models/semantic_matcher.py` | sentence-transformers cosine match with threshold |
| Tabular autoencoder | `models/anomaly_detector.py` | Symmetric MLP autoencoder, per-dataset fit, reconstruction-error outliers |

All models work **without** trained weights — the intent classifier falls
back to zero-shot cosine similarity against canonical chart descriptions
and the column profiler falls back to rule-based heuristics, so the whole
stack is usable on a cold install. Drop fine-tuned weights into
`models/weights/` to take over.

## Pipeline

`pipeline/prompt_to_viz.py` is the end-to-end orchestrator:

1. Intent classifier predicts chart type from the query
2. Semantic matcher selects columns by cosine similarity
3. Resolver binds (x, y, group_by) axes based on chart type + column types
4. Aggregation verb detector picks sum / avg / count / min / max
5. Returns a `VizSpec` the frontend `ChartRenderer` can render directly

`pipeline/system_prompt.py` builds the Wiz chatbot system prompt, injecting
the user's live dataset, column profile, current page, and recent charts.

## Endpoints

```
GET  /health
POST /profile        — upload a file, get deep-profiled columns
POST /nlp            — {query, columns} -> VizSpec
POST /suggestions    — starter queries for a given column set
POST /anomalies      — autoencoder outlier detection
POST /chat           — assemble grounded system prompt + user message
```

## Run

```bash
cd datawiz
pip install -r python/requirements.txt
uvicorn python.main:app --host 0.0.0.0 --port 8000 --reload
```

## Training

```bash
python -m python.training.train_intent_classifier  --data python/data/intent_train.jsonl
python -m python.training.train_column_profiler    --data python/data/columns_train.jsonl
```

Both scripts write to `python/models/weights/`; the runtime loads those
checkpoints automatically on next start.

## Wiring from Next.js

In `client/app/api/nlp/[id]/route.js`, forward the request to the Python
backend instead of calling the JS engine:

```js
const r = await fetch('http://localhost:8000/nlp', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ query, columns: analysis.columns }),
});
const spec = await r.json();
```

The shape of `spec` matches the JS engine's output so the frontend needs
no changes.

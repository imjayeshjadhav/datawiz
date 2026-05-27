// DataWiz chatbot endpoint.
//
// Architecture constraint: the LLM (Groq) is narrative-only. Intent
// classification, chart spec selection, and data aggregation are done
// by the JS ML/rule layer (NLPEngine + generateChartData). The LLM sees
// a structured context block + the ML outputs and just produces the
// user-facing reply.
//
// System prompt is loaded from datawiz/prompts/narrative_system_prompt.txt
// (the "Chatbot" section). No Python hop — Groq is called directly.

import { NextResponse } from 'next/server';
import { getDataset } from '@/lib/datasets';
import NLPEngine from '@/lib/nlpEngine';
import ChartRecommender from '@/lib/chartRecommender';
import { generateChartData } from '@/lib/chartDataGenerator';
import { pyPost } from '@/lib/pythonBackend';

export const runtime = 'nodejs';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

// --- Compact runtime system prompt -------------------------------------
//
// The long presentation-facing prompt lives in
// `datawiz/prompts/narrative_system_prompt.txt`. That file is for the
// team and reviewers. At runtime we send this tight ~180-token version
// so we stay under Groq's free-tier 12k TPM limit.

const SYSTEM_PROMPT = `You are the DataWiz chatbot. ML picks the chart; you only narrate.

Input: JSON with {user_message, dataset:{file,rows,cols:[{name,dtype,null_pct}]}, cleaning:{ops,rows_before,rows_after}, ml:{intent,chart_spec,confidence}, history}.

Output JSON only:
{"reply":"...", "chart_spec":<echo ml.chart_spec or null>, "needs_clarification":bool, "clarification":"..." or null}

Rules:
- If ml.chart_spec is non-null: echo it verbatim and write ONE sentence naming the chart type and its real x/y columns. Never ask for clarification.
- If ml.chart_spec is null AND intent is chart: set needs_clarification true and suggest 3 columns from dataset.cols. chart_spec:null.
- If intent is metadata: answer directly from dataset/cleaning. chart_spec:null.
- If intent is clean: confirm in one sentence. chart_spec:null.
- If intent is out_of_scope: decline briefly and mention dataset work. chart_spec:null.
- Never invent columns or numbers. No markdown, no emojis, 1-3 sentences max.
- If dataset is missing/empty, reply exactly: {"reply":"Upload a CSV, Excel, or JSON file to get started.","chart_spec":null,"needs_clarification":false,"clarification":null}`;

function loadSystemPrompt() {
  return SYSTEM_PROMPT;
}

// --- Intent router (rule-based; ML model can replace this later) ------
//
// Chart-first policy: if a dataset is loaded, any message that isn't
// clearly a metadata question, a cleaning command, or out-of-scope
// small talk is treated as a chart request. Vague prompts like
// "create graphs for me" or "something relevant" get routed to the
// chart planner, which will fall back to ChartRecommender's best
// recommendation when NLPEngine can't pin down a specific spec.

const METADATA_RX = /\b(how\s+many\s+(rows?|columns?|fields?)|what\s+(columns?|fields?|types?|dtype|schema)|list\s+(columns?|fields?)|schema|cleaning\s+report|what\s+was\s+cleaned)\b/i;
const CLEAN_RX = /\b(auto[- ]?clean|run\s+clean|fix\s+(my\s+)?data|handle\s+missing|remove\s+duplicates)\b/i;
const OOS_RX = /\b(pdf|weather|news|joke|who\s+are\s+you|hello|hi|thanks?)\b/i;

function classifyIntent(message, hasDataset) {
  const m = (message || '').toLowerCase().trim();
  if (!m) return 'ambiguous';
  if (!hasDataset) return 'out_of_scope';
  if (METADATA_RX.test(m)) return 'metadata';
  if (CLEAN_RX.test(m)) return 'clean';
  if (OOS_RX.test(m) && m.length < 25) return 'out_of_scope';
  // Everything else with a dataset loaded: chart request.
  return 'chart';
}

// --- Dataset context builder (token-frugal) ----------------------------
//
// Kept intentionally tiny: the LLM only needs column NAMES to reference
// in a one-sentence reply. Sample values, unique counts, source types,
// and mongo ids add no narrative value but burn hundreds of tokens.

function buildDatasetContext(ds) {
  if (!ds) return null;
  const cols = (ds.analysis?.columns || []).slice(0, 15).map((c) => ({
    name: c.name,
    dtype: c.type,
    null_pct: Math.round(c.stats?.nullPercentage ?? 0),
  }));
  return {
    file: ds.fileName,
    rows: ds.rowCount,
    cols,
  };
}

function buildCleaningReport(ds) {
  const r = ds?.cleaningReport;
  if (!r) return { ops: 0, rows_before: ds?.rowCount || 0, rows_after: ds?.rowCount || 0 };
  // Only the count — the LLM never needs to recite individual ops.
  return {
    ops: r.applied?.length || 0,
    rows_before: r.rowsBefore ?? ds?.rowCount ?? 0,
    rows_after: r.rowsAfter ?? ds?.rowCount ?? 0,
  };
}

// --- Groq call ---------------------------------------------------------

async function callGroq(systemPrompt, contextBlock) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY is not set');
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0.2,
      max_tokens: 300,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: JSON.stringify(contextBlock) },
      ],
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Groq ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content || '{}';
  try {
    return JSON.parse(raw);
  } catch {
    return { reply: raw, chart_spec: null, needs_clarification: false, clarification: null };
  }
}

// --- Main handler ------------------------------------------------------

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  const { message, history = [], dataset: datasetMeta } = body || {};
  if (!message || typeof message !== 'string') {
    return NextResponse.json({ error: 'message required' }, { status: 400 });
  }

  const ds = datasetMeta?.id ? await getDataset(datasetMeta.id) : null;

  // 1. Intent routing (non-LLM).
  const intent = classifyIntent(message, Boolean(ds));

  // 2. Chart planning (non-LLM).
  //    Try NLPEngine first for targeted queries ("sales by region"). If
  //    it produces a low-confidence or incomplete spec, fall back to
  //    ChartRecommender's top pick so vague prompts ("show me something",
  //    "create graphs") still get a real, relevant chart. The LLM never
  //    decides chart types — only narrates.
  let chartSpec = null;
  let chart = null;
  let confidence = 0;

  if (intent === 'chart' && ds) {
    const cols = ds.analysis?.columns || [];

    // Attempt 1: Python ML pipeline (trained ChartIntentClassifier +
    //            SemanticColumnMatcher). This is the primary path — uses
    //            the finetuned MiniLM encoder + MLP heads.
    let spec = null;
    try {
      const pySpec = await pyPost('/nlp', { query: message, columns: cols }, { timeoutMs: 10_000 });
      if (pySpec?.type && pySpec.x && (pySpec.confidence ?? 0) >= 0.3) {
        spec = {
          type: pySpec.type,
          x: pySpec.x,
          y: pySpec.y || null,
          y2: pySpec.y2 || null,
          stack: pySpec.group_by || null,
          size: pySpec.size || null,
          category: pySpec.category || null,
          value: pySpec.value || null,
          metrics: pySpec.metrics || null,
          agg: pySpec.aggregation || 'sum',
          title: pySpec.title || null,
          interpretation: pySpec.interpretation || null,
          confidence: pySpec.confidence,
        };
        confidence = pySpec.confidence;
      }
    } catch {
      // Python backend unavailable — fall through to JS fallback
    }

    // Attempt 2: JS NLPEngine (regex-based fallback)
    if (!spec) {
      try {
        const parsed = NLPEngine.parseQuery(message, cols);
        if (parsed?.type && parsed.x && (parsed.confidence ?? 0) >= 0.45) {
          spec = parsed;
          confidence = parsed.confidence;
        }
      } catch {}
    }

    // Attempt 3: ChartRecommender auto-pick (rule-based fallback)
    if (!spec) {
      try {
        const recs = ChartRecommender.recommend(cols, ds.data);
        if (recs && recs.length) {
          const top = recs[0];
          spec = {
            type: top.type,
            x: top.x,
            y: top.y,
            y2: top.y2,
            stack: top.stack,
            size: top.size,
            category: top.category,
            value: top.value,
            metrics: top.metrics,
            agg: top.agg || 'sum',
            title: top.title,
            interpretation: top.reason,
            confidence: 0.7,
          };
          confidence = 0.7;
        }
      } catch {}
    }

    if (spec?.type && spec.x) {
      try {
        const chartData = generateChartData(spec, ds.data, cols);
        chart = { ...spec, chartData, stackKeys: chartData?._stackKeys, query: message, id: Date.now() };
        const rawTitle = spec.title || spec.interpretation || `${spec.type} chart`;
        chartSpec = {
          type: spec.type,
          x: spec.x || null,
          y: spec.y || null,
          group_by: spec.stack || null,
          aggregate: spec.agg || 'sum',
          title: rawTitle.slice(0, 80),
        };
      } catch {
        // Chart data aggregation failed — leave chart/chartSpec null
        // so the LLM tells the user what went wrong.
      }
    }
  }

  // 3. Build the token-frugal context block. Kept as compact as possible
  //    so we stay under Groq's 12k TPM free-tier limit. Long fields are
  //    either omitted (mongo_id, source_type, samples) or truncated
  //    (user_message, history) — the LLM doesn't need them to narrate.
  const contextBlock = {
    user_message: message.slice(0, 400),
    dataset: buildDatasetContext(ds),
    cleaning: buildCleaningReport(ds),
    ml: {
      intent,
      chart_spec: chartSpec,
      confidence: Number(confidence.toFixed?.(2) ?? confidence),
    },
    history: history.slice(-3).map((h) => ({
      r: h.role === 'assistant' || h.fromUser === false ? 'b' : 'u',
      t: (h.text || h.content || '').slice(0, 140),
    })),
  };

  // 4. Narrate via Groq.
  let llmOut;
  try {
    llmOut = await callGroq(loadSystemPrompt(), contextBlock);
  } catch (e) {
    return NextResponse.json({ error: `chatbot unavailable: ${e.message}` }, { status: 502 });
  }

  const reply = (llmOut.reply || '').trim() || 'Done.';
  const actions = [];
  if (chart) actions.push({ type: 'chart', spec: chart });
  if (intent === 'clean') actions.push({ type: 'auto_clean' });

  return NextResponse.json({
    text: reply,
    actions,
    chart,
    needsClarification: Boolean(llmOut.needs_clarification),
    clarification: llmOut.clarification || null,
    followUps: [],
  });
}

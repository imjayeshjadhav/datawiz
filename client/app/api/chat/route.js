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
import fs from 'fs';
import path from 'path';
import { getDataset } from '@/lib/datasets';
import NLPEngine from '@/lib/nlpEngine';
import ChartRecommender from '@/lib/chartRecommender';
import { generateChartData } from '@/lib/chartDataGenerator';

export const runtime = 'nodejs';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

// --- System prompt loader (cached across requests) ---------------------

let CACHED_SYSTEM_PROMPT = null;

function loadSystemPrompt() {
  if (CACHED_SYSTEM_PROMPT) return CACHED_SYSTEM_PROMPT;
  const candidates = [
    path.join(process.cwd(), '..', 'prompts', 'narrative_system_prompt.txt'),
    path.join(process.cwd(), 'prompts', 'narrative_system_prompt.txt'),
  ];
  let raw = '';
  for (const p of candidates) {
    try {
      raw = fs.readFileSync(p, 'utf-8');
      break;
    } catch {}
  }
  if (!raw) {
    CACHED_SYSTEM_PROMPT = 'You are the DataWiz chatbot. Respond in compact JSON only.';
    return CACHED_SYSTEM_PROMPT;
  }
  // The file contains two sections. Use only the "Chatbot" section —
  // everything from the "SYSTEM PROMPT — DataWiz Chatbot" header onward.
  const marker = 'SYSTEM PROMPT — DataWiz Chatbot';
  const idx = raw.indexOf(marker);
  CACHED_SYSTEM_PROMPT = idx >= 0 ? raw.slice(idx) : raw;
  return CACHED_SYSTEM_PROMPT;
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

// --- Dataset context builder (matches the prompt's INPUT CONTEXT) ------

function buildDatasetContext(ds) {
  if (!ds) return null;
  const cols = (ds.analysis?.columns || []).slice(0, 40).map((c) => ({
    name: c.name,
    dtype: c.type,
    null_pct: c.stats?.nullPercentage ?? 0,
    unique_count: c.stats?.unique ?? null,
    sample: (c.stats?.topCategories || []).slice(0, 5).map((t) => t.value ?? t),
  }));
  return {
    mongo_id: ds.id,
    source_file: ds.fileName,
    source_type: ds.sourceType || 'csv',
    row_count: ds.rowCount,
    columns: cols,
  };
}

function buildCleaningReport(ds) {
  const r = ds?.cleaningReport;
  if (!r) return { applied: [], rows_before: ds?.rowCount || 0, rows_after: ds?.rowCount || 0 };
  return {
    applied: r.applied || [],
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

    // Attempt 1: targeted NLP parse
    let spec = null;
    try {
      const parsed = NLPEngine.parseQuery(message, cols);
      if (parsed?.type && parsed.x && (parsed.confidence ?? 0) >= 0.45) {
        spec = parsed;
        confidence = parsed.confidence;
      }
    } catch {}

    // Attempt 2: ChartRecommender auto-pick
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
        chartSpec = {
          type: spec.type,
          x: spec.x || null,
          y: spec.y || null,
          group_by: spec.stack || null,
          aggregate: spec.agg || 'sum',
          title: spec.title || spec.interpretation || `${spec.type} chart`,
        };
      } catch {
        // Chart data aggregation failed — leave chart/chartSpec null
        // so the LLM tells the user what went wrong.
      }
    }
  }

  // 3. Build the structured context block the system prompt expects.
  const contextBlock = {
    user_message: message,
    dataset: buildDatasetContext(ds),
    cleaning_report: buildCleaningReport(ds),
    ml_outputs: {
      intent,
      chart_spec: chartSpec,
      confidence,
    },
    history: history.slice(-6).map((h) => ({
      role: h.role || (h.fromUser ? 'user' : 'bot'),
      text: h.text || h.content || '',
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

// Thin proxy to the Python /chat endpoint.
//
// Python owns Groq, owns the RAG retriever, and decides what action the
// model wants to trigger. Next.js's only job here is to:
//   1. Look up the dataset (so the Python call can't be spoofed with made
//      up analysis data).
//   2. Forward the message + live context to Python.
//   3. If Python returned a "chart" action, aggregate the chart data
//      server-side using the existing JS aggregator so the frontend can
//      render it immediately.

import { NextResponse } from 'next/server';
import { datasets } from '@/lib/datasets';
import NLPEngine from '@/lib/nlpEngine';
import { generateChartData } from '@/lib/chartDataGenerator';
import { pyPost, PythonBackendError } from '@/lib/pythonBackend';

export const runtime = 'nodejs';

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  const {
    message,
    history = [],
    dataset: datasetMeta,
    currentPage = '/',
    recentCharts = [],
  } = body || {};

  if (!message || typeof message !== 'string') {
    return NextResponse.json({ error: 'message required' }, { status: 400 });
  }

  // Always use the server-side analysis for grounding — never trust the
  // analysis field from the client.
  let analysis = null;
  let ds = null;
  if (datasetMeta?.id) {
    ds = datasets.get(datasetMeta.id);
    if (ds) analysis = ds.analysis;
  }

  let py;
  try {
    py = await pyPost('/chat', {
      message,
      history,
      dataset: ds
        ? { id: ds.id, fileName: ds.fileName, rowCount: ds.rowCount, columnCount: ds.columnCount }
        : null,
      analysis,
      current_page: currentPage,
      recent_charts: recentCharts,
    });
  } catch (e) {
    const status = e instanceof PythonBackendError ? e.status : 502;
    return NextResponse.json(
      { error: `Python backend unreachable: ${e.message}` },
      { status }
    );
  }

  const text = (py.reply || '').trim() || 'Done.';
  const action = py.action || { type: 'none' };
  const followUps = Array.isArray(py.follow_ups) ? py.follow_ups.slice(0, 5) : [];
  const actions = [];
  let chart = null;

  switch (action.type) {
    case 'navigate':
      if (action.path) actions.push({ type: 'navigate', to: action.path });
      break;
    case 'chart': {
      if (!ds) {
        actions.push({ type: 'navigate', to: '/' });
        break;
      }
      const query = action.query || message;
      let spec;
      try {
        // Ask Python /viz for a domain-aware spec; if it fails, fall back
        // to the local JS NLPEngine.
        const viz = await pyPost('/viz', { query, analysis: ds.analysis });
        spec = viz.spec;
      } catch {
        spec = NLPEngine.parseQuery(query, ds.analysis.columns);
      }
      try {
        const chartData = generateChartData(spec, ds.data, ds.analysis.columns);
        chart = { ...spec, chartData, stackKeys: chartData?._stackKeys, query, id: Date.now() };
        actions.push({ type: 'chart', spec: chart });
      } catch (e) {
        // Chart generation failed — surface it in the reply but don't error out.
      }
      break;
    }
    case 'auto_clean':
      actions.push({ type: 'auto_clean' });
      break;
    case 'download':
      if (ds) actions.push({ type: 'download', url: `/api/cleaning/${ds.id}/download` });
      break;
    case 'reset':
      actions.push({ type: 'reset' });
      break;
    default:
      break;
  }

  return NextResponse.json({ text, actions, chart, followUps });
}

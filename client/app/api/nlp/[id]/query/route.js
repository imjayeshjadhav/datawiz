import { NextResponse } from 'next/server';
import { getDataset } from '@/lib/datasets';
import NLPEngine from '@/lib/nlpEngine';
import { generateChartData } from '@/lib/chartDataGenerator';
import { pyPost } from '@/lib/pythonBackend';

export const runtime = 'nodejs';

// Prompt-to-viz route. Tries the Python Groq-backed /viz planner first
// (domain-aware, uses column names + samples to pick the best fit). If
// the Python backend is down or returns a spec that references unknown
// columns, we fall back to the existing JS NLPEngine so the page never
// hard-fails.
export async function POST(req, { params }) {
  try {
    const ds = await getDataset(params.id);
    if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
    const body = await req.json();
    const query = body?.query?.trim();
    if (!query) return NextResponse.json({ error: 'Query required' }, { status: 400 });

    const valid = new Set(ds.analysis.columns.map(c => c.name));
    let spec = null;
    let source = 'dl';
    let explanation = '';
    let domainValue = '';

    try {
      const py = await pyPost('/viz', {
        query,
        dataset: { fileName: ds.fileName, rowCount: ds.rowCount, columnCount: ds.columnCount },
        analysis: ds.analysis,
      });
      const pspec = py?.spec;
      // Validate columns: refuse a spec that mentions unknown columns.
      const refs = [pspec?.x, pspec?.y, pspec?.y2, pspec?.stack, pspec?.size, pspec?.category, pspec?.value].filter(Boolean);
      const badRef = refs.some(r => !valid.has(r));
      const metricsOk = !pspec?.metrics || pspec.metrics.every(m => valid.has(m));
      if (pspec?.type && !badRef && metricsOk) {
        spec = pspec;
        source = py?.source || 'groq';
        explanation = py?.explanation || '';
        domainValue = py?.domain_value || '';
      }
    } catch {
      // fall through to JS engine
    }

    if (!spec) {
      spec = NLPEngine.parseQuery(query, ds.analysis.columns);
      source = 'dl';
    }

    const chartData = generateChartData(spec, ds.data, ds.analysis.columns);
    return NextResponse.json({
      spec: { ...spec, query },
      chartData,
      stackKeys: chartData?._stackKeys,
      source,
      explanation,
      domain_value: domainValue,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

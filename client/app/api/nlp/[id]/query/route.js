import { NextResponse } from 'next/server';
import { datasets } from '@/lib/datasets';
import NLPEngine from '@/lib/nlpEngine';
import { generateChartData } from '@/lib/chartDataGenerator';

export const runtime = 'nodejs';

export async function POST(req, { params }) {
  try {
    const ds = datasets.get(params.id);
    if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
    const body = await req.json();
    if (!body?.query?.trim()) return NextResponse.json({ error: 'Query required' }, { status: 400 });
    const spec = NLPEngine.parseQuery(body.query, ds.analysis.columns);
    const chartData = generateChartData(spec, ds.data, ds.analysis.columns);
    return NextResponse.json({ spec, chartData, stackKeys: chartData?._stackKeys });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

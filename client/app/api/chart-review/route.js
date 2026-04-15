import { NextResponse } from 'next/server';
import { getDataset } from '@/lib/datasets';
import { pyPost } from '@/lib/pythonBackend';

export const runtime = 'nodejs';

// POST /api/chart-review
// body: { datasetId, spec, chartData }
// Proxies to Python /review which uses Groq to produce a short, concrete
// review of the chart grounded in the actual aggregated data points.
export async function POST(req) {
  try {
    const { datasetId, spec, chartData } = await req.json();
    if (!spec || !Array.isArray(chartData)) {
      return NextResponse.json({ error: 'spec and chartData required' }, { status: 400 });
    }
    const ds = datasetId ? await getDataset(datasetId) : null;
    const out = await pyPost('/review', {
      spec,
      chart_data: chartData,
      dataset: ds
        ? { fileName: ds.fileName, rowCount: ds.rowCount, columnCount: ds.columnCount }
        : null,
      analysis: ds?.analysis || null,
    });
    return NextResponse.json(out);
  } catch (err) {
    return NextResponse.json({ error: err.message || 'review failed' }, { status: 502 });
  }
}

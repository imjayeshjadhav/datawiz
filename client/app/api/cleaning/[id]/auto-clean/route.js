import { NextResponse } from 'next/server';
import { datasets } from '@/lib/datasets';
import DataProcessor from '@/lib/dataProcessor';

export const runtime = 'nodejs';

export async function POST(_req, { params }) {
  try {
    const ds = datasets.get(params.id);
    if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
    const result = DataProcessor.autoClean(ds.data, ds.analysis.columns);
    ds.data = result.data;
    ds.analysis = DataProcessor.analyzeDataset(ds.data);
    return NextResponse.json({
      success: true,
      log: result.log,
      originalCount: result.originalCount,
      cleanedCount: result.cleanedCount,
      analysis: ds.analysis,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

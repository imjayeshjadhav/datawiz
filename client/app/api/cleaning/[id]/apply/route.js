import { NextResponse } from 'next/server';
import { datasets } from '@/lib/datasets';
import DataProcessor from '@/lib/dataProcessor';

export const runtime = 'nodejs';

export async function POST(req, { params }) {
  try {
    const ds = datasets.get(params.id);
    if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
    const { action, column, params: opParams } = await req.json();
    if (!action) return NextResponse.json({ error: 'Action required' }, { status: 400 });
    const result = DataProcessor.applyCleaningOperation(ds.data, ds.analysis.columns, { action, column, params: opParams });
    ds.data = result.data;
    ds.analysis = DataProcessor.analyzeDataset(ds.data);
    return NextResponse.json({
      success: true,
      action: result.action,
      column: result.column,
      affectedCount: result.affectedCount,
      newRowCount: ds.data.length,
      analysis: ds.analysis,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

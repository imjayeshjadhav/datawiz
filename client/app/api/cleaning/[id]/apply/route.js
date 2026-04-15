import { NextResponse } from 'next/server';
import { getDataset, updateDataset } from '@/lib/datasets';
import DataProcessor from '@/lib/dataProcessor';

export const runtime = 'nodejs';

export async function POST(req, { params }) {
  try {
    const ds = await getDataset(params.id);
    if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
    const { action, column, params: opParams } = await req.json();
    if (!action) return NextResponse.json({ error: 'Action required' }, { status: 400 });
    const result = DataProcessor.applyCleaningOperation(ds.data, ds.analysis.columns, { action, column, params: opParams });
    const newAnalysis = DataProcessor.analyzeDataset(result.data);
    await updateDataset(params.id, {
      data: result.data,
      analysis: newAnalysis,
      rowCount: result.data.length,
      columnCount: Object.keys(result.data[0] || {}).length,
    });
    return NextResponse.json({
      success: true,
      action: result.action,
      column: result.column,
      affectedCount: result.affectedCount,
      newRowCount: result.data.length,
      analysis: newAnalysis,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

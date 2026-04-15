import { NextResponse } from 'next/server';
import { getDataset, updateDataset } from '@/lib/datasets';
import DataProcessor from '@/lib/dataProcessor';

export const runtime = 'nodejs';

export async function POST(_req, { params }) {
  try {
    const ds = await getDataset(params.id);
    if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
    const result = DataProcessor.autoClean(ds.data, ds.analysis.columns);
    const newAnalysis = DataProcessor.analyzeDataset(result.data);
    const cleaningReport = {
      applied: result.log.map((entry) => ({ op: entry.action, affected: entry.affected })),
      rowsBefore: result.originalCount,
      rowsAfter: result.cleanedCount,
    };
    await updateDataset(params.id, {
      data: result.data,
      analysis: newAnalysis,
      rowCount: result.data.length,
      columnCount: Object.keys(result.data[0] || {}).length,
      cleaningReport,
    });
    return NextResponse.json({
      success: true,
      log: result.log,
      originalCount: result.originalCount,
      cleanedCount: result.cleanedCount,
      analysis: newAnalysis,
      cleaningReport,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

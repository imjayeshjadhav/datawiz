import { NextResponse } from 'next/server';
import { getDataset } from '@/lib/datasets';

export const runtime = 'nodejs';

export async function GET(_req, { params }) {
  const ds = await getDataset(params.id);
  if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
  const issues = ds.analysis.issues || [];
  return NextResponse.json({
    datasetId: ds.id,
    issues,
    summary: {
      total: issues.length,
      high: issues.filter((i) => i.severity === 'high').length,
      medium: issues.filter((i) => i.severity === 'medium').length,
      low: issues.filter((i) => i.severity === 'low').length,
    },
  });
}

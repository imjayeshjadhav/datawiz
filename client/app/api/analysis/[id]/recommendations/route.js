import { NextResponse } from 'next/server';
import { datasets } from '@/lib/datasets';
import ChartRecommender from '@/lib/chartRecommender';

export const runtime = 'nodejs';

export async function GET(_req, { params }) {
  const ds = datasets.get(params.id);
  if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
  return NextResponse.json({ recommendations: ChartRecommender.recommend(ds.analysis.columns, ds.data) });
}

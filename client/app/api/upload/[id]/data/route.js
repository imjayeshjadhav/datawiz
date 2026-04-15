import { NextResponse } from 'next/server';
import { datasets } from '@/lib/datasets';

export const runtime = 'nodejs';

export async function GET(req, { params }) {
  const ds = datasets.get(params.id);
  if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page')) || 1;
  const limit = Math.min(parseInt(searchParams.get('limit')) || 100, 1000);
  return NextResponse.json({
    datasetId: ds.id,
    page,
    limit,
    total: ds.data.length,
    data: ds.data.slice((page - 1) * limit, page * limit),
  });
}

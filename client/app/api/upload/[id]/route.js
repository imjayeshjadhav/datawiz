import { NextResponse } from 'next/server';
import { datasets } from '@/lib/datasets';

export const runtime = 'nodejs';

export async function DELETE(_req, { params }) {
  return NextResponse.json({ deleted: datasets.delete(params.id) });
}

import { NextResponse } from 'next/server';
import { getDataset, deleteDataset } from '@/lib/datasets';

export const runtime = 'nodejs';

// GET /api/datasets/[id]
// Returns the metadata + analysis needed to hydrate the frontend context
// when the user picks a saved dataset. The heavy `data` array is NOT
// returned — the analysis page already paginates through /upload/[id]/data.
export async function GET(_req, { params }) {
  const ds = await getDataset(params.id);
  if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
  return NextResponse.json({
    datasetId: ds.id,
    fileName: ds.fileName,
    fileSize: ds.fileSize,
    sourceType: ds.sourceType,
    rowCount: ds.rowCount,
    columnCount: ds.columnCount,
    analysis: ds.analysis,
    cleaningReport: ds.cleaningReport || null,
    createdAt: ds.createdAt || null,
  });
}

export async function DELETE(_req, { params }) {
  await deleteDataset(params.id);
  return NextResponse.json({ success: true });
}

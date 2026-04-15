import { NextResponse } from 'next/server';
import { listDatasets } from '@/lib/datasets';
import { getDatasetsCollection, mongoEnabled } from '@/lib/mongo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  // Probe Mongo so the frontend can show a clear "DB unreachable" state
  // instead of silently hiding uploads that fell back to memory.
  let storage = 'memory';
  let mongoError = null;
  if (mongoEnabled) {
    try {
      const col = await getDatasetsCollection();
      if (col) {
        await col.estimatedDocumentCount();
        storage = 'mongo';
      }
    } catch (err) {
      mongoError = err?.message || String(err);
    }
  }

  try {
    const list = await listDatasets(100);
    return NextResponse.json({
      datasets: list,
      storage,
      mongoConfigured: mongoEnabled,
      mongoError,
    });
  } catch (err) {
    return NextResponse.json({ error: err?.message || 'failed to list' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { datasets } from '@/lib/datasets';
import NLPEngine from '@/lib/nlpEngine';

export const runtime = 'nodejs';

export async function GET(_req, { params }) {
  const ds = datasets.get(params.id);
  if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
  return NextResponse.json({ suggestions: NLPEngine.generateSuggestions(ds.analysis.columns) });
}

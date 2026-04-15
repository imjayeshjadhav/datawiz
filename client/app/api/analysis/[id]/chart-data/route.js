import { NextResponse } from 'next/server';
import { getDataset } from '@/lib/datasets';
import { generateChartData } from '@/lib/chartDataGenerator';

export const runtime = 'nodejs';

export async function POST(req, { params }) {
  const ds = await getDataset(params.id);
  if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
  const spec = await req.json();
  const chartData = generateChartData(spec, ds.data, ds.analysis.columns);
  return NextResponse.json({ chartData, stackKeys: chartData?._stackKeys, spec });
}

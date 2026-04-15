import { NextResponse } from 'next/server';
import { datasets } from '@/lib/datasets';
import ChartRecommender from '@/lib/chartRecommender';
import { generateChartData } from '@/lib/chartDataGenerator';

export const runtime = 'nodejs';

export async function GET(_req, { params }) {
  try {
    const ds = datasets.get(params.id);
    if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });
    const recs = ChartRecommender.recommend(ds.analysis.columns, ds.data);
    const charts = recs.map((rec) => {
      const chartData = generateChartData(rec, ds.data, ds.analysis.columns);
      return { ...rec, chartData, stackKeys: chartData?._stackKeys };
    });
    const numCols = ds.analysis.columns.filter((c) => c.type === 'numeric');
    const keyMetrics = numCols.slice(0, 4).map((c) => ({
      name: c.name,
      value: c.stats.sum || c.stats.mean || 0,
      mean: c.stats.mean,
      min: c.stats.min,
      max: c.stats.max,
    }));
    return NextResponse.json({
      datasetId: ds.id,
      fileName: ds.fileName,
      summary: ds.analysis.summary,
      keyMetrics,
      charts,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

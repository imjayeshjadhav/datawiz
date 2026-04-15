import { NextResponse } from 'next/server';
import { getDataset } from '@/lib/datasets';
import ChartRecommender from '@/lib/chartRecommender';
import { generateChartData } from '@/lib/chartDataGenerator';
import { pyPost } from '@/lib/pythonBackend';

export const runtime = 'nodejs';

// Domain-aware dashboard recommender.
//
// 1. Try Python /recommend (Groq reads the full column profile, infers
//    the domain, and returns charts tailored to it with real reasons).
// 2. Validate column references; drop any chart that names a column
//    that doesn't exist.
// 3. Aggregate chart data locally with the existing JS generator.
// 4. Fall back to the rule-based JS ChartRecommender if Python or Groq
//    is unreachable, so the dashboard never breaks.
export async function GET(_req, { params }) {
  try {
    const ds = await getDataset(params.id);
    if (!ds) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });

    const valid = new Set(ds.analysis.columns.map(c => c.name));
    let domain = null;
    let narrative = '';
    let keyMetrics = [];
    let recs = null;
    let source = 'rule';

    try {
      const py = await pyPost(
        '/recommend',
        {
          dataset: { fileName: ds.fileName, rowCount: ds.rowCount, columnCount: ds.columnCount },
          analysis: ds.analysis,
        },
        { timeoutMs: 90_000 }
      );
      if (Array.isArray(py?.charts) && py.charts.length) {
        recs = py.charts.filter(c => c.x && valid.has(c.x) && (!c.y || valid.has(c.y)));
        domain = py.domain || null;
        narrative = py.narrative || '';
        keyMetrics = (py.key_metrics || [])
          .filter(m => valid.has(m.name))
          .map(m => {
            const col = ds.analysis.columns.find(c => c.name === m.name);
            return {
              name: m.name,
              reason: m.reason || '',
              value: col?.stats?.sum ?? col?.stats?.mean ?? 0,
              mean: col?.stats?.mean,
              min: col?.stats?.min,
              max: col?.stats?.max,
            };
          })
          .slice(0, 4);
        source = 'groq';
      }
    } catch {
      // fall through to rule-based recommender
    }

    if (!recs || !recs.length) {
      recs = ChartRecommender.recommend(ds.analysis.columns, ds.data);
      source = 'rule';
      const numCols = ds.analysis.columns.filter(c => c.type === 'numeric');
      keyMetrics = numCols.slice(0, 4).map(c => ({
        name: c.name,
        value: c.stats.sum || c.stats.mean || 0,
        mean: c.stats.mean,
        min: c.stats.min,
        max: c.stats.max,
      }));
    }

    const charts = recs.map(rec => {
      const chartData = generateChartData(rec, ds.data, ds.analysis.columns);
      return { ...rec, chartData, stackKeys: chartData?._stackKeys };
    });

    return NextResponse.json({
      datasetId: ds.id,
      fileName: ds.fileName,
      summary: ds.analysis.summary,
      domain,
      narrative,
      keyMetrics,
      charts,
      source,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

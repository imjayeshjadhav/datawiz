/**
 * ChartRecommender - Tableau-style Intelligent Visualization Engine
 * Supports: bar, grouped_bar, stacked_bar, horizontal_bar, line, multi_line,
 * area, stacked_area, pie, donut, scatter, bubble, histogram, heatmap,
 * radar, treemap, waterfall, funnel, box_plot, combo
 */
class ChartRecommender {
  static recommend(columns, data) {
    const num = columns.filter(c => c.type === 'numeric');
    const cat = columns.filter(c => c.type === 'categorical');
    const time = columns.filter(c => c.type === 'temporal');
    const recs = [];
    const rows = data.length;

    // ─── BAR CHARTS ───
    if (cat.length >= 1 && num.length >= 1) {
      recs.push({ type: 'bar', title: `${num[0].name} by ${cat[0].name}`, x: cat[0].name, y: num[0].name, reason: 'Compare values across categories — best for ranking & comparison', insight: `Shows how ${num[0].name} varies across ${cat[0].stats?.unique || ''} categories. Look for the tallest bars to find top performers.`, score: 92, priority: 'high', tags: ['comparison'] });
      recs.push({ type: 'horizontal_bar', title: `${num[0].name} Ranking`, x: cat[0].name, y: num[0].name, reason: 'Horizontal layout is better for long category labels & rankings', insight: `Sorted view makes it easy to spot top and bottom ${cat[0].name} values instantly.`, score: 80, priority: 'medium', tags: ['ranking'] });
      if (num.length >= 2)
        recs.push({ type: 'grouped_bar', title: `${num[0].name} & ${num[1].name} by ${cat[0].name}`, x: cat[0].name, y: num[0].name, y2: num[1].name, reason: 'Side-by-side bars compare two measures per category', insight: `Reveals whether ${num[0].name} and ${num[1].name} move together or diverge across ${cat[0].name}.`, score: 76, priority: 'medium', tags: ['comparison', 'multi-measure'] });
      if (cat.length >= 2)
        recs.push({ type: 'stacked_bar', title: `${num[0].name} by ${cat[0].name} (${cat[1].name} breakdown)`, x: cat[0].name, y: num[0].name, stack: cat[1].name, reason: 'Stacked bars show composition within each category', insight: `Each bar is split by ${cat[1].name}, revealing part-to-whole relationships.`, score: 72, priority: 'medium', tags: ['composition'] });
    }

    // ─── TIME SERIES ───
    if (time.length >= 1 && num.length >= 1) {
      recs.push({ type: 'line', title: `${num[0].name} Over Time`, x: time[0].name, y: num[0].name, reason: 'Line charts are the gold standard for showing trends over time', insight: `Track how ${num[0].name} changes over ${time[0].stats?.spanDays || 'multiple'} days. Look for upward/downward trends.`, score: 94, priority: 'high', tags: ['trend'] });
      if (num.length >= 2)
        recs.push({ type: 'multi_line', title: `${num[0].name} & ${num[1].name} Trends`, x: time[0].name, y: num[0].name, y2: num[1].name, reason: 'Overlay multiple trends to spot correlations or divergences', insight: `Compare the trajectories of ${num[0].name} and ${num[1].name} — do they move in sync?`, score: 82, priority: 'medium', tags: ['trend', 'comparison'] });
      recs.push({ type: 'area', title: `${num[0].name} Volume Over Time`, x: time[0].name, y: num[0].name, reason: 'Area charts emphasize magnitude and cumulative volume', insight: `The filled area highlights the total volume of ${num[0].name} over time.`, score: 76, priority: 'medium', tags: ['trend', 'volume'] });
      if (cat.length >= 1)
        recs.push({ type: 'stacked_area', title: `${num[0].name} Composition Over Time`, x: time[0].name, y: num[0].name, stack: cat[0].name, reason: 'Shows how category proportions shift over time', insight: `See how each ${cat[0].name} contributes to ${num[0].name} as time progresses.`, score: 70, priority: 'medium', tags: ['trend', 'composition'] });
    }

    // ─── PIE / DONUT ───
    if (cat.length >= 1 && num.length >= 1 && (cat[0].stats?.unique || 99) <= 8) {
      recs.push({ type: 'pie', title: `${num[0].name} Share by ${cat[0].name}`, category: cat[0].name, value: num[0].name, x: cat[0].name, y: num[0].name, reason: 'Pie charts show proportional share — best with ≤8 slices', insight: `With only ${cat[0].stats?.unique || 'few'} categories, each slice is clearly visible. Dominant segments stand out.`, score: 74, priority: 'medium', tags: ['proportion'] });
      recs.push({ type: 'donut', title: `${num[0].name} Distribution`, category: cat[0].name, value: num[0].name, x: cat[0].name, y: num[0].name, reason: 'Donut chart — modern pie with space for a summary metric', insight: `The center can display a total or key stat while slices show ${cat[0].name} breakdown.`, score: 71, priority: 'medium', tags: ['proportion'] });
    }

    // ─── SCATTER / BUBBLE ───
    if (num.length >= 2) {
      recs.push({ type: 'scatter', title: `${num[0].name} vs ${num[1].name}`, x: num[0].name, y: num[1].name, reason: 'Scatter plots reveal correlations and clusters between two measures', insight: `Each dot is a data point. Look for linear patterns, clusters, or outliers.`, score: 88, priority: 'high', tags: ['correlation'] });
      if (num.length >= 3)
        recs.push({ type: 'bubble', title: `${num[0].name} vs ${num[1].name} (size: ${num[2].name})`, x: num[0].name, y: num[1].name, size: num[2].name, reason: 'Bubble chart adds a 3rd dimension via circle size', insight: `Position shows ${num[0].name}/${num[1].name} relationship; bubble size encodes ${num[2].name}.`, score: 74, priority: 'medium', tags: ['correlation', 'multi-measure'] });
    }

    // ─── HISTOGRAM ───
    if (num.length >= 1)
      recs.push({ type: 'histogram', title: `${num[0].name} Distribution`, x: num[0].name, y: 'count', reason: 'Histograms show the frequency distribution — are values clustered or spread out?', insight: `The data appears ${num[0].stats?.skewness > 0.5 ? 'right-skewed' : num[0].stats?.skewness < -0.5 ? 'left-skewed' : 'roughly symmetric'} with std dev of ${num[0].stats?.stdDev}.`, score: 78, priority: 'medium', tags: ['distribution'] });

    // ─── BOX PLOT ───
    if (num.length >= 1 && cat.length >= 1 && (cat[0].stats?.unique || 99) <= 10)
      recs.push({ type: 'box_plot', title: `${num[0].name} Spread by ${cat[0].name}`, x: cat[0].name, y: num[0].name, reason: 'Box plots show median, quartiles & outliers per category', insight: `Compare the distribution spread of ${num[0].name} across each ${cat[0].name}. Longer boxes = more variation.`, score: 75, priority: 'medium', tags: ['distribution', 'comparison'] });

    // ─── HEATMAP ───
    if (cat.length >= 2 && num.length >= 1)
      recs.push({ type: 'heatmap', title: `${num[0].name}: ${cat[0].name} × ${cat[1].name}`, x: cat[0].name, y: cat[1].name, value: num[0].name, reason: 'Heatmaps use color intensity to spot patterns in 2D grids', insight: `Dark cells = high ${num[0].name}. Quickly spot the hottest ${cat[0].name}/${cat[1].name} combinations.`, score: 73, priority: 'medium', tags: ['pattern'] });

    // ─── TREEMAP ───
    if (cat.length >= 1 && num.length >= 1 && (cat[0].stats?.unique || 99) <= 15)
      recs.push({ type: 'treemap', title: `${num[0].name} Treemap`, category: cat[0].name, value: num[0].name, x: cat[0].name, y: num[0].name, reason: 'Treemaps use rectangle size to show relative proportions', insight: `Larger rectangles = higher ${num[0].name}. Great for spotting dominant categories at a glance.`, score: 66, priority: 'low', tags: ['proportion'] });

    // ─── RADAR ───
    if (num.length >= 3 && num.length <= 8)
      recs.push({ type: 'radar', title: 'Multi-Metric Profile', metrics: num.slice(0, 6).map(c => c.name), x: 'metric', y: 'value', reason: 'Radar charts compare multiple metrics on a spider web layout', insight: `Shows strengths/weaknesses across ${Math.min(num.length, 6)} metrics. Balanced shapes = even performance.`, score: 62, priority: 'low', tags: ['profile'] });

    // ─── WATERFALL ───
    if (num.length >= 1 && cat.length >= 1 && rows <= 20)
      recs.push({ type: 'waterfall', title: `${num[0].name} Waterfall`, x: cat[0].name, y: num[0].name, reason: 'Waterfall charts show how individual items add up to a total', insight: `Each bar shows the positive/negative contribution of each ${cat[0].name} to the running total.`, score: 58, priority: 'low', tags: ['flow'] });

    // ─── FUNNEL ───
    if (cat.length >= 1 && num.length >= 1 && (cat[0].stats?.unique || 99) <= 8)
      recs.push({ type: 'funnel', title: `${num[0].name} Funnel`, category: cat[0].name, value: num[0].name, x: cat[0].name, y: num[0].name, reason: 'Funnel charts show progressive reduction through stages', insight: `See where the biggest drop-offs happen in the ${cat[0].name} pipeline.`, score: 56, priority: 'low', tags: ['conversion'] });

    // ─── COMBO (Bar + Line) ───
    if (cat.length >= 1 && num.length >= 2)
      recs.push({ type: 'combo', title: `${num[0].name} (bar) & ${num[1].name} (line)`, x: cat[0].name, y: num[0].name, y2: num[1].name, reason: 'Combo charts overlay bars and lines for dual-axis insight', insight: `Compare ${num[0].name} magnitude (bars) with ${num[1].name} trend (line) on the same view.`, score: 69, priority: 'medium', tags: ['dual-axis'] });

    if (!recs.length && num.length >= 1)
      recs.push({ type: 'bar', title: `${num[0].name} Overview`, x: 'index', y: num[0].name, reason: 'Basic overview', insight: 'Simple bar overview of all values', score: 40, priority: 'low', tags: ['overview'] });

    return recs.sort((a, b) => b.score - a.score).slice(0, 12);
  }
}
module.exports = ChartRecommender;

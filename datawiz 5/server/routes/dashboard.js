const express = require('express');
const ChartRecommender = require('../utils/chartRecommender');
const { generateChartData } = require('../utils/chartDataGenerator');
const uploadRoutes = require('./upload');
const router = express.Router();

router.get('/:id', (req, res) => {
  try {
    const ds = uploadRoutes.datasets.get(req.params.id);
    if (!ds) return res.status(404).json({ error: 'Dataset not found' });
    const recs = ChartRecommender.recommend(ds.analysis.columns, ds.data);
    const charts = recs.map(rec => {
      const chartData = generateChartData(rec, ds.data, ds.analysis.columns);
      return { ...rec, chartData, stackKeys: chartData?._stackKeys };
    });
    const numCols = ds.analysis.columns.filter(c => c.type === 'numeric');
    const keyMetrics = numCols.slice(0, 4).map(c => ({ name: c.name, value: c.stats.sum || c.stats.mean || 0, mean: c.stats.mean, min: c.stats.min, max: c.stats.max }));
    res.json({ datasetId: ds.id, fileName: ds.fileName, summary: ds.analysis.summary, keyMetrics, charts });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;

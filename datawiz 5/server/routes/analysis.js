const express = require('express');
const ChartRecommender = require('../utils/chartRecommender');
const { generateChartData } = require('../utils/chartDataGenerator');
const uploadRoutes = require('./upload');
const router = express.Router();

router.get('/:id', (req, res) => {
  const ds = uploadRoutes.datasets.get(req.params.id);
  if (!ds) return res.status(404).json({ error: 'Dataset not found' });
  res.json(ds.analysis);
});

router.get('/:id/recommendations', (req, res) => {
  const ds = uploadRoutes.datasets.get(req.params.id);
  if (!ds) return res.status(404).json({ error: 'Dataset not found' });
  res.json({ recommendations: ChartRecommender.recommend(ds.analysis.columns, ds.data) });
});

router.post('/:id/chart-data', (req, res) => {
  const ds = uploadRoutes.datasets.get(req.params.id);
  if (!ds) return res.status(404).json({ error: 'Dataset not found' });
  const chartData = generateChartData(req.body, ds.data, ds.analysis.columns);
  res.json({ chartData, stackKeys: chartData?._stackKeys, spec: req.body });
});

module.exports = router;

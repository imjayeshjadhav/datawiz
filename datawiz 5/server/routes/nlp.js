const express = require('express');
const NLPEngine = require('../utils/nlpEngine');
const { generateChartData } = require('../utils/chartDataGenerator');
const uploadRoutes = require('./upload');
const router = express.Router();

router.post('/:id/query', (req, res) => {
  try {
    const ds = uploadRoutes.datasets.get(req.params.id);
    if (!ds) return res.status(404).json({ error: 'Dataset not found' });
    if (!req.body.query?.trim()) return res.status(400).json({ error: 'Query required' });
    const spec = NLPEngine.parseQuery(req.body.query, ds.analysis.columns);
    const chartData = generateChartData(spec, ds.data, ds.analysis.columns);
    res.json({ spec, chartData, stackKeys: chartData?._stackKeys });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id/suggestions', (req, res) => {
  const ds = uploadRoutes.datasets.get(req.params.id);
  if (!ds) return res.status(404).json({ error: 'Dataset not found' });
  res.json({ suggestions: NLPEngine.generateSuggestions(ds.analysis.columns) });
});

module.exports = router;

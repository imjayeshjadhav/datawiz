const express = require('express');
const DataProcessor = require('../utils/dataProcessor');
const uploadRoutes = require('./upload');
const router = express.Router();

// GET detected data quality issues
router.get('/:id/issues', (req, res) => {
  const ds = uploadRoutes.datasets.get(req.params.id);
  if (!ds) return res.status(404).json({ error: 'Dataset not found' });
  const issues = ds.analysis.issues || [];
  res.json({ datasetId: ds.id, issues, summary: { total: issues.length, high: issues.filter(i => i.severity === 'high').length, medium: issues.filter(i => i.severity === 'medium').length, low: issues.filter(i => i.severity === 'low').length } });
});

// POST apply a single cleaning operation
router.post('/:id/apply', (req, res) => {
  try {
    const ds = uploadRoutes.datasets.get(req.params.id);
    if (!ds) return res.status(404).json({ error: 'Dataset not found' });
    const { action, column, params } = req.body;
    if (!action) return res.status(400).json({ error: 'Action required' });
    const result = DataProcessor.applyCleaningOperation(ds.data, ds.analysis.columns, { action, column, params });
    ds.data = result.data;
    ds.analysis = DataProcessor.analyzeDataset(ds.data);
    res.json({ success: true, action: result.action, column: result.column, affectedCount: result.affectedCount, newRowCount: ds.data.length, analysis: ds.analysis });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST auto-clean entire dataset
router.post('/:id/auto-clean', (req, res) => {
  try {
    const ds = uploadRoutes.datasets.get(req.params.id);
    if (!ds) return res.status(404).json({ error: 'Dataset not found' });
    const result = DataProcessor.autoClean(ds.data, ds.analysis.columns);
    ds.data = result.data;
    ds.analysis = DataProcessor.analyzeDataset(ds.data);
    res.json({ success: true, log: result.log, originalCount: result.originalCount, cleanedCount: result.cleanedCount, analysis: ds.analysis });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET download cleaned CSV
router.get('/:id/download', (req, res) => {
  const ds = uploadRoutes.datasets.get(req.params.id);
  if (!ds) return res.status(404).json({ error: 'Dataset not found' });
  const cols = Object.keys(ds.data[0] || {});
  const rows = ds.data.map(r => cols.map(c => { const v = String(r[c] ?? ''); return v.includes(',') || v.includes('"') || v.includes('\n') ? `"${v.replace(/"/g, '""')}"` : v; }).join(','));
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="cleaned_${ds.fileName}"`);
  res.send([cols.join(','), ...rows].join('\n'));
});

module.exports = router;

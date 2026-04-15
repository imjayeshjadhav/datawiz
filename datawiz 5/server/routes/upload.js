const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const csvParser = require('csv-parser');
const XLSX = require('xlsx');
const { v4: uuidv4 } = require('uuid');
const DataProcessor = require('../utils/dataProcessor');
const router = express.Router();

// Shared in-memory store
const datasets = new Map();

const storage = multer.diskStorage({
  destination: (req, file, cb) => { const dir = path.join(__dirname, '../uploads'); if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); cb(null, dir); },
  filename: (req, file, cb) => cb(null, `${uuidv4()}${path.extname(file.originalname)}`),
});
const upload = multer({
  storage, limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    ['.csv', '.tsv', '.json', '.xlsx', '.xls'].includes(path.extname(file.originalname).toLowerCase()) ? cb(null, true) : cb(new Error('Unsupported file type'));
  }
});

function parseCSV(filePath, sep) {
  return new Promise((resolve, reject) => {
    const rows = [];
    fs.createReadStream(filePath).pipe(csvParser({ separator: sep }))
      .on('data', r => rows.push(r)).on('end', () => resolve(rows)).on('error', reject);
  });
}

router.post('/', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const fp = req.file.path, ext = path.extname(req.file.originalname).toLowerCase();
    let data = [];
    if (ext === '.csv' || ext === '.tsv') data = await parseCSV(fp, ext === '.tsv' ? '\t' : ',');
    else if (ext === '.json') { const raw = JSON.parse(fs.readFileSync(fp, 'utf-8')); data = Array.isArray(raw) ? raw : [raw]; }
    else if (ext === '.xlsx' || ext === '.xls') { const wb = XLSX.readFile(fp); data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]); }
    fs.unlinkSync(fp);
    if (!data.length) return res.status(400).json({ error: 'No data found in file' });
    const analysis = DataProcessor.analyzeDataset(data);
    const id = uuidv4();
    datasets.set(id, { id, fileName: req.file.originalname, fileSize: req.file.size, data, analysis });
    res.json({ datasetId: id, fileName: req.file.originalname, fileSize: req.file.size, rowCount: data.length, columnCount: Object.keys(data[0]).length, analysis });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id/data', (req, res) => {
  const ds = datasets.get(req.params.id);
  if (!ds) return res.status(404).json({ error: 'Dataset not found' });
  const page = parseInt(req.query.page) || 1, limit = Math.min(parseInt(req.query.limit) || 100, 1000);
  res.json({ datasetId: ds.id, page, limit, total: ds.data.length, data: ds.data.slice((page - 1) * limit, page * limit) });
});

router.delete('/:id', (req, res) => res.json({ deleted: datasets.delete(req.params.id) }));

router.datasets = datasets;
module.exports = router;

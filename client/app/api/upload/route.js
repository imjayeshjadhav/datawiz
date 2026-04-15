import { NextResponse } from 'next/server';
import { parse as csvParseSync } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import DataProcessor from '@/lib/dataProcessor';
import { datasets } from '@/lib/datasets';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ALLOWED = new Set(['.csv', '.tsv', '.json', '.xlsx', '.xls']);

export async function POST(req) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    const name = file.name || 'upload';
    const ext = path.extname(name).toLowerCase();
    if (!ALLOWED.has(ext)) {
      return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    let data = [];

    if (ext === '.csv' || ext === '.tsv') {
      data = csvParseSync(buf, {
        columns: true,
        delimiter: ext === '.tsv' ? '\t' : ',',
        skip_empty_lines: true,
        relax_column_count: true,
        trim: false,
      });
    } else if (ext === '.json') {
      const raw = JSON.parse(buf.toString('utf-8'));
      data = Array.isArray(raw) ? raw : [raw];
    } else if (ext === '.xlsx' || ext === '.xls') {
      const wb = XLSX.read(buf, { type: 'buffer' });
      data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    }

    if (!data.length) {
      return NextResponse.json({ error: 'No data found in file' }, { status: 400 });
    }

    const analysis = DataProcessor.analyzeDataset(data);
    const id = uuidv4();
    datasets.set(id, { id, fileName: name, fileSize: file.size, data, analysis });

    return NextResponse.json({
      datasetId: id,
      fileName: name,
      fileSize: file.size,
      rowCount: data.length,
      columnCount: Object.keys(data[0]).length,
      analysis,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Upload failed' }, { status: 500 });
  }
}

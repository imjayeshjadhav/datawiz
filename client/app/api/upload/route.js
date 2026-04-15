import { NextResponse } from 'next/server';
import { parse as csvParseSync } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import DataProcessor from '@/lib/dataProcessor';
import { saveDataset } from '@/lib/datasets';
import { mongoEnabled } from '@/lib/mongo';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ALLOWED = new Set(['.csv', '.tsv', '.json', '.xlsx', '.xls']);

function sourceTypeFor(ext) {
  return ext.replace('.', '');
}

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
    let rawData = [];

    if (ext === '.csv' || ext === '.tsv') {
      rawData = csvParseSync(buf, {
        columns: true,
        delimiter: ext === '.tsv' ? '\t' : ',',
        skip_empty_lines: true,
        relax_column_count: true,
        trim: false,
      });
    } else if (ext === '.json') {
      const raw = JSON.parse(buf.toString('utf-8'));
      rawData = Array.isArray(raw) ? raw : [raw];
    } else if (ext === '.xlsx' || ext === '.xls') {
      const wb = XLSX.read(buf, { type: 'buffer' });
      rawData = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    }

    if (!rawData.length) {
      return NextResponse.json({ error: 'No data found in file' }, { status: 400 });
    }

    // Profile first so autoClean has column types/stats to work against.
    const rawAnalysis = DataProcessor.analyzeDataset(rawData);

    // Dynamic cleaning pass — applied automatically at ingestion time.
    const { data: cleaned, log: cleaningLog, originalCount, cleanedCount } =
      DataProcessor.autoClean(rawData, rawAnalysis.columns);

    // Re-profile the cleaned data so the frontend and chat context see
    // post-clean stats (null counts drop, quality score rises, etc.).
    const analysis = DataProcessor.analyzeDataset(cleaned);

    const cleaningReport = {
      applied: cleaningLog.map((entry) => ({
        op: entry.action,
        affected: entry.affected,
      })),
      rowsBefore: originalCount,
      rowsAfter: cleanedCount,
    };

    const doc = {
      // When Mongo is off we need a client-side id; when Mongo is on the
      // inserted _id.toString() replaces this.
      id: uuidv4(),
      fileName: name,
      fileSize: file.size,
      sourceType: sourceTypeFor(ext),
      rowCount: cleaned.length,
      columnCount: Object.keys(cleaned[0] || {}).length,
      rawRowCount: rawData.length,
      data: cleaned,
      analysis,
      cleaningReport,
    };

    const stored = await saveDataset(doc);

    return NextResponse.json({
      datasetId: stored.id,
      fileName: stored.fileName,
      fileSize: stored.fileSize,
      rowCount: stored.rowCount,
      columnCount: stored.columnCount,
      analysis: stored.analysis,
      cleaningReport: stored.cleaningReport,
      storage: mongoEnabled ? 'mongo' : 'memory',
    });
  } catch (err) {
    console.error('[upload] failed:', err);
    return NextResponse.json(
      { error: err?.message || 'Upload failed', stack: err?.stack?.split('\n').slice(0, 5) },
      { status: 500 }
    );
  }
}

// Unified dataset store.
//
// Primary backend:  MongoDB  (when MONGODB_URI is set in .env.local)
// Fallback backend: in-memory Map on globalThis (dev / no-DB mode)
//
// Datasets are stored as a single document per upload:
//   {
//     _id,                     // Mongo ObjectId  OR  uuid string in fallback
//     id,                      // same as _id stringified — what the frontend uses
//     fileName,
//     fileSize,
//     sourceType,              // csv | tsv | xlsx | xls | json
//     rowCount,
//     columnCount,
//     data,                    // cleaned rows as JSON array
//     rawRowCount,             // row count before cleaning
//     analysis,                // DataProcessor.analyzeDataset() output (post-clean)
//     cleaningReport,          // { applied: [...], rowsBefore, rowsAfter }
//     createdAt
//   }
//
// The legacy `datasets` export (a Map with .get/.set) is preserved so older
// routes that haven't migrated yet keep working. New code should use the
// async `getDataset` / `saveDataset` / `updateDataset` helpers.

import { getDatasetsCollection, mongoEnabled, toObjectId } from './mongo';

const g = globalThis;
if (!g.__datawizDatasets) g.__datawizDatasets = new Map();

// Legacy in-memory Map — still exported for backwards compatibility.
export const datasets = g.__datawizDatasets;

export async function saveDataset(doc) {
  const createdAt = new Date();
  if (mongoEnabled) {
    try {
      const col = await getDatasetsCollection();
      if (col) {
        const { insertedId } = await col.insertOne({ ...doc, createdAt });
        const id = insertedId.toString();
        const stored = { ...doc, _id: insertedId, id, createdAt };
        datasets.set(id, stored);
        return stored;
      }
    } catch (err) {
      // Log and fall through to in-memory so uploads never hard-fail
      // because of a DB problem (auth, IP allowlist, 16MB BSON limit).
      console.error('[datasets] Mongo saveDataset failed, falling back to memory:', err?.message || err);
    }
  }
  const stored = { ...doc, createdAt };
  datasets.set(doc.id, stored);
  return stored;
}

export async function getDataset(id) {
  if (!id) return null;
  const cached = datasets.get(id);
  if (cached) return cached;
  if (mongoEnabled) {
    try {
      const col = await getDatasetsCollection();
      if (!col) return null;
      const oid = toObjectId(id);
      if (!oid) return null;
      const doc = await col.findOne({ _id: oid });
      if (!doc) return null;
      const hydrated = { ...doc, id: doc._id.toString() };
      datasets.set(hydrated.id, hydrated);
      return hydrated;
    } catch (err) {
      console.error('[datasets] Mongo getDataset failed:', err?.message || err);
    }
  }
  return null;
}

export async function updateDataset(id, patch) {
  const existing = await getDataset(id);
  if (!existing) return null;
  const merged = { ...existing, ...patch };
  datasets.set(id, merged);
  if (mongoEnabled) {
    try {
      const col = await getDatasetsCollection();
      if (col) {
        const oid = toObjectId(id);
        if (oid) await col.updateOne({ _id: oid }, { $set: patch });
      }
    } catch (err) {
      console.error('[datasets] Mongo updateDataset failed:', err?.message || err);
    }
  }
  return merged;
}

export async function listDatasets(limit = 50) {
  // Prefer Mongo when available — it has the full durable list.
  if (mongoEnabled) {
    try {
      const col = await getDatasetsCollection();
      if (col) {
        const docs = await col
          .find(
            {},
            {
              projection: {
                fileName: 1,
                fileSize: 1,
                sourceType: 1,
                rowCount: 1,
                columnCount: 1,
                rawRowCount: 1,
                createdAt: 1,
                cleaningReport: 1,
              },
            }
          )
          .sort({ createdAt: -1 })
          .limit(limit)
          .toArray();
        return docs.map((d) => ({
          id: d._id.toString(),
          fileName: d.fileName,
          fileSize: d.fileSize,
          sourceType: d.sourceType,
          rowCount: d.rowCount,
          columnCount: d.columnCount,
          rawRowCount: d.rawRowCount,
          createdAt: d.createdAt,
          cleaningOps: d.cleaningReport?.applied?.length || 0,
        }));
      }
    } catch (err) {
      console.error('[datasets] Mongo listDatasets failed:', err?.message || err);
    }
  }
  // Fallback: whatever is cached in memory.
  return Array.from(datasets.values())
    .map((d) => ({
      id: d.id,
      fileName: d.fileName,
      fileSize: d.fileSize,
      sourceType: d.sourceType,
      rowCount: d.rowCount,
      columnCount: d.columnCount,
      rawRowCount: d.rawRowCount,
      createdAt: d.createdAt,
      cleaningOps: d.cleaningReport?.applied?.length || 0,
    }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, limit);
}

export async function deleteDataset(id) {
  datasets.delete(id);
  if (mongoEnabled) {
    const col = await getDatasetsCollection();
    if (col) {
      const oid = toObjectId(id);
      if (oid) await col.deleteOne({ _id: oid });
    }
  }
}

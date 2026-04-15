'use client';
import { useCallback, useEffect, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'framer-motion';
import { Upload, Database, Trash2, ArrowRight, FileSpreadsheet, Clock, Sparkles, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useDataset } from '../providers';
import * as api from '@/lib/api';

function formatBytes(bytes) {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

function formatDate(d) {
  if (!d) return 'unknown';
  const date = new Date(d);
  if (isNaN(date)) return 'unknown';
  const diff = Date.now() - date.getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

export default function DatasetsPage() {
  const { handleUpload, loadDataset, loading } = useDataset();
  const [items, setItems] = useState([]);
  const [fetching, setFetching] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [storageInfo, setStorageInfo] = useState({ storage: 'mongo', mongoConfigured: true, mongoError: null });

  const refresh = useCallback(async () => {
    setFetching(true);
    try {
      const r = await api.listDatasets();
      setItems(r.datasets || []);
      setStorageInfo({
        storage: r.storage || 'mongo',
        mongoConfigured: r.mongoConfigured !== false,
        mongoError: r.mongoError || null,
      });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load datasets');
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onDrop = useCallback(
    async (files) => {
      if (!files[0]) return;
      await handleUpload(files[0]);
      refresh();
    },
    [handleUpload, refresh]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'text/tab-separated-values': ['.tsv'],
      'application/json': ['.json'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
    maxFiles: 1,
    maxSize: 50 * 1024 * 1024,
    disabled: loading,
  });

  const handleDelete = async (id, name) => {
    if (!confirm(`Delete "${name}" from the database?`)) return;
    setDeletingId(id);
    try {
      await api.removeDataset(id);
      setItems((prev) => prev.filter((d) => d.id !== id));
      toast.success('Deleted');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 relative">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8"
      >
        <div className="flex items-center gap-3 mb-2">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-wiz-accent/30 to-wiz-emerald/20 flex items-center justify-center border border-wiz-accent/30">
            <Database size={20} className="text-wiz-accent-light" />
          </div>
          <div>
            <h1 className="text-[28px] font-extrabold font-display gradient-text-simple leading-none">
              My Datasets
            </h1>
            <p className="text-[13px] text-wiz-muted font-mono mt-1 tracking-wider uppercase">
              Saved in MongoDB · Click to load or upload a new one
            </p>
          </div>
        </div>
      </motion.div>

      {/* Mongo status banner */}
      {storageInfo.mongoConfigured && storageInfo.storage !== 'mongo' && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 rounded-xl border border-wiz-amber/40 bg-wiz-amber/5 px-4 py-3 flex gap-3 items-start"
        >
          <AlertTriangle size={18} className="text-wiz-amber shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-wiz-amber font-display">
              MongoDB is configured but unreachable — uploads are being stored in memory only.
            </p>
            <p className="text-[12px] text-wiz-muted mt-1 leading-relaxed">
              {storageInfo.mongoError?.includes('tlsv1') || storageInfo.mongoError?.includes('SSL alert')
                ? 'Your IP is not on the Atlas allowlist. Go to cloud.mongodb.com → Network Access → Add IP Address → "Allow Access from Anywhere" (0.0.0.0/0), wait 60 seconds, then reload this page.'
                : storageInfo.mongoError?.includes('ECONNREFUSED') || storageInfo.mongoError?.includes('querySrv')
                ? 'DNS cannot resolve the Atlas SRV record. Restart the dev server so the public DNS override takes effect.'
                : storageInfo.mongoError || 'Check the dev server terminal for the underlying error.'}
            </p>
          </div>
        </motion.div>
      )}

      {/* Upload dropzone */}
      <motion.div
        {...getRootProps()}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className={`mb-10 relative rounded-2xl border-2 border-dashed transition-all cursor-pointer p-8 flex items-center gap-5 ${
          isDragActive
            ? 'border-wiz-accent bg-wiz-accent/10'
            : 'border-wiz-border/60 hover:border-wiz-accent/50 hover:bg-wiz-accent/5'
        } ${loading ? 'opacity-60 pointer-events-none' : ''}`}
      >
        <input {...getInputProps()} />
        <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-wiz-accent/20 to-wiz-emerald/20 flex items-center justify-center shrink-0">
          <Upload size={22} className="text-wiz-accent-light" />
        </div>
        <div className="flex-1">
          <p className="text-[16px] font-bold font-display text-wiz-text">
            {isDragActive ? 'Drop to upload' : 'Upload a new dataset'}
          </p>
          <p className="text-[12px] text-wiz-muted mt-1">
            CSV, TSV, XLSX, XLS, JSON · up to 50 MB · auto-cleaned and stored in MongoDB
          </p>
        </div>
        <ArrowRight size={18} className="text-wiz-muted shrink-0" />
      </motion.div>

      {/* List */}
      {fetching ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-10 h-10 rounded-full border-3 border-wiz-faint border-t-wiz-accent animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-20 rounded-2xl border border-wiz-border/40 bg-wiz-bg/40"
        >
          <div className="w-16 h-16 rounded-2xl bg-wiz-faint/30 flex items-center justify-center mx-auto mb-4">
            <Database size={24} className="text-wiz-muted" />
          </div>
          <p className="text-wiz-text font-display font-bold text-lg">No saved datasets yet</p>
          <p className="text-wiz-muted text-[13px] mt-2 max-w-md mx-auto">
            Drop a file above — it'll be parsed, auto-cleaned, and saved. You'll see it here next time.
          </p>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((ds, idx) => (
            <motion.div
              key={ds.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.04, 0.4) }}
              whileHover={{ y: -2 }}
              className="group relative rounded-2xl border border-wiz-border/60 bg-wiz-bg/50 backdrop-blur-sm p-5 hover:border-wiz-accent/60 hover:bg-wiz-accent/5 transition-all cursor-pointer overflow-hidden"
              onClick={() => loadDataset(ds.id)}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(ds.id, ds.fileName);
                }}
                disabled={deletingId === ds.id}
                className="absolute top-3 right-3 p-1.5 rounded-lg text-wiz-muted hover:text-wiz-rose hover:bg-wiz-rose/10 opacity-0 group-hover:opacity-100 transition-all disabled:opacity-30"
                aria-label="Delete dataset"
              >
                <Trash2 size={14} />
              </button>

              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-9 h-9 rounded-lg bg-wiz-accent/15 border border-wiz-accent/30 flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={16} className="text-wiz-accent-light" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold text-wiz-text font-display truncate" title={ds.fileName}>
                    {ds.fileName}
                  </p>
                  <p className="text-[10px] text-wiz-muted font-mono uppercase tracking-wider mt-0.5">
                    {ds.sourceType || 'csv'} · {formatBytes(ds.fileSize)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mb-3">
                <div className="px-2.5 py-1.5 rounded-lg bg-wiz-bg/60 border border-wiz-border/40">
                  <p className="text-[9px] text-wiz-muted font-mono uppercase tracking-wider">Rows</p>
                  <p className="text-[13px] text-wiz-text font-semibold font-mono">
                    {ds.rowCount?.toLocaleString() || 0}
                  </p>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-wiz-bg/60 border border-wiz-border/40">
                  <p className="text-[9px] text-wiz-muted font-mono uppercase tracking-wider">Cols</p>
                  <p className="text-[13px] text-wiz-text font-semibold font-mono">
                    {ds.columnCount || 0}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-wiz-muted font-mono">
                <span className="flex items-center gap-1">
                  <Clock size={11} /> {formatDate(ds.createdAt)}
                </span>
                {ds.cleaningOps > 0 && (
                  <span className="flex items-center gap-1 text-wiz-emerald">
                    <Sparkles size={11} /> {ds.cleaningOps} cleaned
                  </span>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

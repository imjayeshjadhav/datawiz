'use client';
import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Upload, BarChart3, Sparkles, Brain, Wrench, FileSpreadsheet, ArrowRight, Zap, Database, FolderOpen } from 'lucide-react';
import { useDataset } from './providers';
import { COLORS } from '@/lib/tokens';

const feats = [
  { icon: Brain,      title: 'Smart Detection',    desc: 'Auto-detects numeric, categorical & time-series columns', color: COLORS.accent,  delay: 0    },
  { icon: BarChart3,  title: '15+ Chart Types',    desc: 'Bar, Scatter, Heatmap, Radar, Treemap, Box Plot & more',   color: COLORS.emerald, delay: 0.1  },
  { icon: Sparkles,   title: 'Chat to Visualize',  desc: 'Ask the in-app chatbot for any chart in plain English',    color: COLORS.amber,   delay: 0.2  },
  { icon: Wrench,     title: 'Data Cleaning',      desc: 'Fix missing values, outliers & inconsistencies',           color: COLORS.rose,    delay: 0.3  },
];

export default function UploadPage() {
  const { handleUpload, loading } = useDataset();
  const onDrop = useCallback((f) => { if (f[0]) handleUpload(f[0]); }, [handleUpload]);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: { 'text/csv':['.csv'], 'text/tab-separated-values':['.tsv'], 'application/json':['.json'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx'], 'application/vnd.ms-excel':['.xls'] },
    maxFiles: 1, maxSize: 50*1024*1024, disabled: loading,
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 relative">
      <div className="absolute top-20 left-10 w-72 h-72 bg-wiz-accent/5 rounded-full blur-[100px] pointer-events-none animate-float" />
      <div className="absolute bottom-20 right-10 w-64 h-64 bg-wiz-emerald/4 rounded-full blur-[80px] pointer-events-none animate-float-slow" />

      {/* Hero */}
      <motion.div
        className="text-center mb-10 relative z-10"
        initial={{ opacity: 0, y: -30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      >
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-wiz-accent-light t-label mb-6"
        >
          <Zap size={13} className="text-wiz-amber" aria-hidden="true" />
          AI-POWERED DATA VISUALIZATION
        </motion.div>
        <h1 className="t-hero gradient-text mb-4 leading-[1.05]">
          See Your Data<br />Like Never Before
        </h1>
        <p className="t-body text-wiz-muted max-w-lg mx-auto leading-relaxed">
          Upload any dataset and get instant AI analysis, Tableau-style recommendations, and a smart cleaning toolkit.
        </p>
      </motion.div>

      {/* Two entry points: Upload (primary) + Browse saved (co-equal) */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.6 }}
        className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-14"
      >
        {/* Upload zone — spans 3/5 on md+ to emphasize primacy */}
        <div
          {...getRootProps()}
          className={`md:col-span-3 relative rounded-3xl border-2 border-dashed p-10 text-center cursor-pointer transition-all duration-500 group overflow-hidden ${
            isDragActive
              ? 'border-wiz-accent bg-wiz-accent/5 scale-[1.01]'
              : 'border-wiz-border/60 hover:border-wiz-accent/40'
          }`}
        >
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 bg-gradient-to-br from-wiz-accent/[0.03] via-transparent to-wiz-emerald/[0.03] pointer-events-none" />
          <input {...getInputProps()} />
          <motion.div
            className={`w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center transition-all duration-300 ${
              isDragActive
                ? 'bg-wiz-accent/15 shadow-lg shadow-wiz-accent/20 scale-110'
                : 'bg-wiz-card border border-wiz-border/50 group-hover:border-wiz-accent/30 group-hover:shadow-lg group-hover:shadow-wiz-accent/10'
            }`}
            animate={isDragActive ? { rotate: [0, -5, 5, 0], scale: 1.1 } : {}}
            transition={{ duration: 0.5 }}
          >
            <Upload
              size={26}
              className={`transition-colors duration-300 ${
                isDragActive ? 'text-wiz-accent' : 'text-wiz-muted group-hover:text-wiz-accent-light'
              }`}
              aria-hidden="true"
            />
          </motion.div>
          <h3 className="t-h1 text-wiz-text mb-2">
            {isDragActive ? 'Drop it here!' : 'Upload a new dataset'}
          </h3>
          <p className="t-body text-wiz-muted mb-5">CSV, TSV, JSON, Excel — up to 50MB</p>
          <button className="wiz-btn wiz-btn-primary">
            <FileSpreadsheet size={16} aria-hidden="true" />
            Browse Files
          </button>
          <div className="flex items-center justify-center gap-2 mt-5 flex-wrap">
            {['CSV', 'TSV', 'JSON', 'XLSX', 'XLS'].map((e, i) => (
              <motion.span
                key={e}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 + i * 0.05 }}
                className="wiz-chip"
              >
                .{e.toLowerCase()}
              </motion.span>
            ))}
          </div>
        </div>

        {/* Saved datasets card — co-equal entry point for returning users */}
        <Link
          href="/datasets"
          className="md:col-span-2 group relative rounded-3xl border border-wiz-border/60 bg-wiz-surface/40 backdrop-blur-sm p-8 flex flex-col items-start justify-between hover:border-wiz-accent/40 hover:bg-wiz-accent/[0.04] transition-all overflow-hidden"
        >
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 bg-gradient-to-br from-wiz-accent/[0.05] via-transparent to-wiz-emerald/[0.03] pointer-events-none" />
          <div className="relative z-10">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-wiz-accent/20 to-wiz-emerald/15 border border-wiz-accent/25 flex items-center justify-center mb-4">
              <FolderOpen size={22} className="text-wiz-accent-light" aria-hidden="true" />
            </div>
            <h3 className="t-h1 text-wiz-text mb-2">Saved datasets</h3>
            <p className="t-body text-wiz-muted mb-5 leading-relaxed">
              Pick up a previously uploaded file — analyses, cleaning reports, and charts load instantly.
            </p>
          </div>
          <span className="relative z-10 inline-flex items-center gap-1.5 t-body-sm font-semibold text-wiz-accent-light group-hover:gap-2 transition-all">
            Browse library <ArrowRight size={14} aria-hidden="true" />
          </span>
        </Link>
      </motion.div>

      {/* Features */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-14">
        {feats.map((f, i) => {
          const Icon = f.icon;
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 + f.delay, duration: 0.5 }}
              className="p-5 rounded-2xl bg-wiz-surface/60 border border-wiz-border/40 hover:border-wiz-accent/20 transition-all card-lift group"
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center mb-3 transition-transform group-hover:scale-110"
                style={{ background: `${f.color}10` }}
              >
                <Icon size={22} style={{ color: f.color }} aria-hidden="true" />
              </div>
              <h4 className="t-h3 text-wiz-text mb-1">{f.title}</h4>
              <p className="t-body-sm text-wiz-muted leading-relaxed">{f.desc}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Flow */}
      <motion.div
        className="flex items-center justify-center gap-3 flex-wrap"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.9 }}
      >
        {[
          { s: '01', l: 'Upload Data' },
          { s: '02', l: 'AI Analyzes' },
          { s: '03', l: 'Smart Charts' },
          { s: '04', l: 'Clean & Export' },
        ].map((s, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold font-display gradient-text-simple">{s.s}</span>
              <span className="t-body-sm text-wiz-text-secondary font-semibold">{s.l}</span>
            </div>
            {i < 3 && <ArrowRight size={14} className="text-wiz-faint mx-1 hidden sm:block" aria-hidden="true" />}
          </div>
        ))}
      </motion.div>
    </div>
  );
}

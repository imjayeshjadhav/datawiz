'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Database, Upload, FolderOpen } from 'lucide-react';

// Shared empty state for analysis / dashboard / cleaning pages when no
// dataset is loaded. Always offers two explicit paths out: fresh upload
// OR browse previously saved datasets in Mongo. Prevents the dead-end
// where a user lands on these routes directly and can't find a way out.
export default function EmptyDatasetState({ page }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center"
    >
      <div
        className="w-20 h-20 rounded-3xl bg-wiz-faint/30 border border-wiz-border/40 flex items-center justify-center mb-5"
        role="img"
        aria-label="No dataset loaded"
      >
        <Database size={32} className="text-wiz-muted" aria-hidden="true" />
      </div>
      <h2 className="text-2xl font-extrabold font-display text-wiz-text mb-2">
        No dataset loaded
      </h2>
      <p className="text-[14px] text-wiz-muted font-body max-w-sm mb-6">
        {page
          ? `Load a dataset to use the ${page} tab — upload a fresh file or pick one you've already saved.`
          : 'Upload a dataset to get started, or pick one you already saved.'}
      </p>
      <div className="flex items-center gap-3 flex-wrap justify-center">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-wiz-accent-deep to-wiz-accent text-white text-[14px] font-semibold shadow-lg shadow-wiz-accent/20 btn-press"
        >
          <Upload size={16} />
          Upload new
        </Link>
        <Link
          href="/datasets"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-wiz-border/60 text-wiz-muted hover:text-wiz-accent-light hover:border-wiz-accent/40 hover:bg-wiz-accent/5 text-[14px] font-semibold font-body transition-all"
        >
          <FolderOpen size={16} />
          Browse saved datasets
        </Link>
      </div>
    </motion.div>
  );
}

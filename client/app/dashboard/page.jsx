'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { LayoutDashboard, Database, TrendingUp, Sparkles } from 'lucide-react';
import ChartCard from '@/components/ChartCard';
import * as api from '@/lib/api';
import { useDataset } from '../providers';

export default function DashboardPage() {
  const { dataset, analysis } = useDataset();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!dataset?.id) return;
    setLoading(true);
    api.getDashboard(dataset.id)
      .then(setDashboard)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [dataset]);

  if (!dataset || !analysis)
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-wiz-muted">
        <Database size={48} className="mb-4 opacity-30" />
        <p className="text-base">No dataset loaded.</p>
        <button
          onClick={() => router.push('/')}
          className="mt-3 text-wiz-accent text-base font-semibold hover:underline"
        >
          Upload
        </button>
      </div>
    );

  if (loading)
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="spinner w-12 h-12 mb-4" />
        <p className="text-base text-wiz-muted font-mono">
          Generating domain-aware dashboard…
        </p>
      </div>
    );

  if (!dashboard) return null;

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6"
      >
        <h2 className="text-2xl font-extrabold font-display text-wiz-text mb-1 flex items-center gap-2">
          <LayoutDashboard size={22} className="text-wiz-accent" />
          Auto-Generated Dashboard
        </h2>
        <p className="text-[14px] text-wiz-muted font-body">
          {dashboard.source === 'groq' ? 'Domain-aware AI recommendations' : 'Tableau-style recommendations'} for{' '}
          <span className="text-wiz-text font-mono">{dashboard.fileName}</span>
        </p>
      </motion.div>

      {(dashboard.domain || dashboard.narrative) && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-6 p-4 rounded-2xl glass border-l-2 border-wiz-accent/60"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-wiz-accent/15 flex items-center justify-center shrink-0">
              <Sparkles size={16} className="text-wiz-accent-light" />
            </div>
            <div className="flex-1 min-w-0">
              {dashboard.domain && (
                <p className="text-[12px] font-mono text-wiz-accent-light font-bold tracking-wider uppercase mb-1.5">
                  Detected domain · {dashboard.domain}
                </p>
              )}
              {dashboard.narrative && (
                <p className="text-[15px] text-wiz-text-secondary font-body leading-relaxed">
                  {dashboard.narrative}
                </p>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {dashboard.keyMetrics?.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {dashboard.keyMetrics.map((m, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: i * 0.08 }}
              className="p-5 rounded-2xl bg-wiz-surface/50 border border-wiz-border/40 card-lift"
            >
              <p className="text-[12px] text-wiz-muted font-mono uppercase tracking-wider mb-2">
                {m.name}
              </p>
              <p className="text-3xl font-extrabold font-display text-wiz-text mb-1 tracking-tight">
                {typeof m.value === 'number'
                  ? m.value >= 1e6
                    ? `${(m.value / 1e6).toFixed(1)}M`
                    : m.value >= 1e3
                      ? `${(m.value / 1e3).toFixed(1)}K`
                      : m.value.toLocaleString()
                  : m.value}
              </p>
              <p className="text-[12px] font-mono text-wiz-dim">
                avg {m.mean} · range {m.min}–{m.max}
              </p>
              {m.reason && (
                <p className="text-[13px] text-wiz-accent-light/80 font-body mt-2 italic leading-snug">
                  {m.reason}
                </p>
              )}
            </motion.div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {dashboard.charts.map((chart, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + i * 0.07 }}
          >
            <ChartCard
              spec={chart}
              chartData={chart.chartData}
              stackKeys={chart.stackKeys}
              title={chart.title}
              subtitle={chart.reason}
              tags={chart.tags}
              insight={chart.insight || chart.domain_value}
              footer={
                chart.domain_value ? (
                  <p className="text-[12px] text-wiz-muted font-body italic leading-snug line-clamp-1">
                    {chart.domain_value}
                  </p>
                ) : null
              }
              height={280}
            />
          </motion.div>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1 }}
        className="mt-8 p-4 rounded-2xl glass text-center"
      >
        <p className="text-[13px] text-wiz-muted font-body">
          <TrendingUp size={14} className="inline mr-1.5 text-wiz-accent" />
          {dashboard.charts.length} visualizations from{' '}
          {dashboard.summary.rows.toLocaleString()} rows · powered by{' '}
          {dashboard.source === 'groq' ? 'Groq + RAG' : 'rule-based recommender'}
        </p>
      </motion.div>
    </div>
  );
}

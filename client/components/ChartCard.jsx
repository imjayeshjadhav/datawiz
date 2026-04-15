'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Lightbulb, X, ArrowRight, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import * as api from '@/lib/api';
import ChartRenderer from './ChartRenderer';
import { useDataset } from '@/app/providers';

// A self-contained card wrapper around ChartRenderer. Every chart shown
// anywhere in the app (dashboard, prompt-to-viz, inline chat) goes
// through this so the "AI Review" button is available everywhere.
//
// Clicking AI Review calls /api/chart-review -> Python /review -> Groq
// and displays the grounded summary inline without leaving the chart.
export default function ChartCard({
  spec,
  chartData,
  stackKeys,
  height = 280,
  title,
  subtitle,
  tags,
  insight,
  headerRight,
  footer,
  className = '',
  variant = 'solid', // 'solid' | 'ghost'
}) {
  const { dataset } = useDataset();
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const askReview = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const r = await api.reviewChart(dataset?.id, { ...spec, title: title || spec?.title }, chartData || []);
      setReview(r);
    } catch (e) {
      const msg = e?.response?.data?.error || e?.message || 'Review failed';
      setError(msg);
      toast.error('AI review unavailable');
    } finally {
      setLoading(false);
    }
  };

  const wrapper =
    variant === 'ghost'
      ? ''
      : 'rounded-2xl bg-wiz-surface/40 border border-wiz-border/40 overflow-hidden card-lift';

  return (
    <div className={`${wrapper} ${className}`}>
      {(title || subtitle || tags || spec?.type || headerRight) && (
        <div className="px-5 py-3.5 border-b border-wiz-border/30">
          <div className="flex items-start justify-between gap-3 mb-1">
            <div className="flex-1 min-w-0">
              {title && (
                <h4 className="text-sm font-bold font-display text-wiz-text truncate">{title}</h4>
              )}
              {subtitle && (
                <p className="text-[11px] text-wiz-muted font-body mt-0.5 line-clamp-2">{subtitle}</p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {tags?.slice(0, 2).map((t, j) => (
                <span
                  key={j}
                  className="px-1.5 py-0.5 rounded-md text-[8px] font-mono bg-wiz-bg/60 text-wiz-dim border border-wiz-border/30"
                >
                  {t}
                </span>
              ))}
              {spec?.type && (
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-wiz-accent/10 text-wiz-accent-light uppercase">
                  {spec.type.replace('_', ' ')}
                </span>
              )}
              {headerRight}
            </div>
          </div>
          {insight && (
            <div className="flex items-start gap-2 mt-2 p-2.5 rounded-xl bg-wiz-bg/40 border border-wiz-border/20">
              <Lightbulb size={13} className="text-wiz-amber mt-0.5 shrink-0" />
              <p className="text-[10px] text-wiz-muted leading-relaxed font-body">{insight}</p>
            </div>
          )}
        </div>
      )}

      <div className="px-3 py-4">
        <ChartRenderer spec={spec} chartData={chartData} stackKeys={stackKeys} height={height} />
      </div>

      {/* AI Review strip */}
      <div className="px-4 py-2.5 border-t border-wiz-border/30 flex items-center justify-between gap-3">
        {footer ? <div className="flex-1 min-w-0">{footer}</div> : <div className="flex-1" />}
        <motion.button
          onClick={askReview}
          disabled={loading}
          whileHover={{ scale: loading ? 1 : 1.04 }}
          whileTap={{ scale: 0.96 }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold font-body transition-all shrink-0 ${
            loading
              ? 'bg-wiz-accent/20 text-wiz-accent-light cursor-wait'
              : 'bg-gradient-to-r from-wiz-accent-deep/90 to-wiz-accent/80 text-white shadow-md shadow-wiz-accent/20 hover:shadow-wiz-accent/40'
          } btn-press`}
        >
          {loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
          {loading ? 'Reviewing…' : 'AI Review'}
        </motion.button>
      </div>

      <AnimatePresence>
        {(review || error) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="border-t border-wiz-accent/20 bg-gradient-to-br from-wiz-accent/5 via-transparent to-wiz-emerald/5 overflow-hidden"
          >
            <div className="px-5 py-4 relative">
              <button
                onClick={() => { setReview(null); setError(null); }}
                className="absolute top-3 right-3 p-1 rounded-lg text-wiz-muted hover:text-wiz-rose hover:bg-wiz-rose/10 transition-colors"
              >
                <X size={12} />
              </button>

              {error && (
                <p className="text-[11px] text-wiz-rose font-body leading-relaxed pr-6">{error}</p>
              )}

              {review && (
                <>
                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles size={11} className="text-wiz-accent-light" />
                    <span className="text-[9px] font-mono font-bold text-wiz-accent-light tracking-wider uppercase">
                      AI Review
                    </span>
                  </div>
                  {review.headline && (
                    <p className="text-[13px] font-semibold font-display text-wiz-text mb-1.5 pr-6 leading-snug">
                      {review.headline}
                    </p>
                  )}
                  {review.summary && (
                    <p className="text-[11.5px] text-wiz-text-secondary font-body leading-relaxed mb-2.5">
                      {review.summary}
                    </p>
                  )}
                  {Array.isArray(review.findings) && review.findings.length > 0 && (
                    <ul className="space-y-1 mb-2.5">
                      {review.findings.slice(0, 5).map((f, i) => (
                        <li key={i} className="flex items-start gap-1.5 text-[11px] text-wiz-text-secondary font-body leading-relaxed">
                          <span className="text-wiz-accent-light mt-[1px] shrink-0">-</span>
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {review.suggested_next && (
                    <div className="flex items-start gap-1.5 mt-2 pt-2 border-t border-wiz-border/30">
                      <ArrowRight size={10} className="text-wiz-emerald mt-[2px] shrink-0" />
                      <p className="text-[10.5px] text-wiz-muted font-body italic leading-relaxed">
                        {review.suggested_next}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

'use client';
import { memo, useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Lightbulb, X, ArrowRight, Loader2, Lock, Download, Image, FileSpreadsheet } from 'lucide-react';
import toast from 'react-hot-toast';
import * as api from '@/lib/api';
import ChartRenderer from './ChartRenderer';
import { useDataset } from '@/app/providers';

function exportChartAsPng(containerEl, title) {
  const svgEl = containerEl?.querySelector('svg');
  if (!svgEl) { toast.error('No chart to export'); return; }

  const clone = svgEl.cloneNode(true);
  const { width, height } = svgEl.getBoundingClientRect();
  clone.setAttribute('width', width);
  clone.setAttribute('height', height);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  // Inline computed styles for external rendering
  const allEls = clone.querySelectorAll('*');
  const srcEls = svgEl.querySelectorAll('*');
  allEls.forEach((el, i) => {
    if (srcEls[i]) {
      const cs = window.getComputedStyle(srcEls[i]);
      el.setAttribute('style', `fill:${cs.fill};stroke:${cs.stroke};font-family:${cs.fontFamily};font-size:${cs.fontSize};opacity:${cs.opacity};`);
    }
  });

  const svgData = new XMLSerializer().serializeToString(clone);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const scale = 2;
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#0C1220';
  ctx.fillRect(0, 0, width, height);

  const img = new window.Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, width, height);
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.download = `${(title || 'chart').replace(/[^a-zA-Z0-9]/g, '_')}.png`;
    a.href = url;
    a.click();
    toast.success('Chart exported as PNG');
  };
  img.onerror = () => toast.error('Export failed');
  img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
}

function exportChartAsCsv(chartData, title) {
  if (!chartData?.length) { toast.error('No data to export'); return; }
  const keys = Object.keys(chartData[0]).filter(k => !k.startsWith('_'));
  const csv = [
    keys.join(','),
    ...chartData.map(row => keys.map(k => {
      const v = row[k];
      return typeof v === 'string' && v.includes(',') ? `"${v}"` : String(v ?? '');
    }).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.download = `${(title || 'chart-data').replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
  a.href = url;
  a.click();
  URL.revokeObjectURL(url);
  toast.success('Data exported as CSV');
}

function ChartCard({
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
  variant = 'solid',
}) {
  const { dataset } = useDataset();
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showExport, setShowExport] = useState(false);
  const chartRef = useRef(null);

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

  const handleExportPng = useCallback(() => {
    exportChartAsPng(chartRef.current, title || spec?.title || 'chart');
    setShowExport(false);
  }, [title, spec?.title]);

  const handleExportCsv = useCallback(() => {
    exportChartAsCsv(chartData, title || spec?.title || 'chart-data');
    setShowExport(false);
  }, [chartData, title, spec?.title]);

  const wrapper =
    variant === 'ghost'
      ? ''
      : 'rounded-2xl bg-wiz-surface/40 border border-wiz-border/40 overflow-hidden card-lift';

  return (
    <div className={`${wrapper} ${className}`}>
      {(title || subtitle || tags || spec?.type || headerRight) && (
        <div className="px-5 py-4 border-b border-wiz-border/30">
          <div className="flex items-start justify-between gap-3 mb-1">
            <div className="flex-1 min-w-0">
              {title && (
                <h4 className="text-[16px] font-bold font-display text-wiz-text truncate">{title}</h4>
              )}
              {subtitle && (
                <p className="text-[13px] text-wiz-muted font-body mt-1 line-clamp-2">{subtitle}</p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {tags?.slice(0, 2).map((t, j) => (
                <span
                  key={j}
                  className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-wiz-bg/60 text-wiz-dim border border-wiz-border/30"
                >
                  {t}
                </span>
              ))}
              {spec?.type && (
                <span className="px-2 py-0.5 rounded-lg text-[12px] font-mono font-bold bg-wiz-accent/10 text-wiz-accent-light uppercase">
                  {spec.type.replace('_', ' ')}
                </span>
              )}
              {headerRight}
            </div>
          </div>
          {insight && (
            <div className="flex items-start gap-2 mt-2.5 p-3 rounded-xl bg-wiz-bg/40 border border-wiz-border/20">
              <Lightbulb size={15} className="text-wiz-amber mt-0.5 shrink-0" />
              <p className="text-[13px] text-wiz-muted leading-relaxed font-body">{insight}</p>
            </div>
          )}
        </div>
      )}

      <div className="px-3 py-4" ref={chartRef}>
        <ChartRenderer spec={spec} chartData={chartData} stackKeys={stackKeys} height={height} />
      </div>

      {/* Export + AI Review strip */}
      <div className="px-4 py-3 border-t border-wiz-border/40 bg-wiz-bg/30 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {footer ? <div className="min-w-0">{footer}</div> : null}

          {/* Export dropdown */}
          <div className="relative">
            <motion.button
              onClick={() => setShowExport(v => !v)}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-wiz-card/70 border border-wiz-border/40 text-[12px] font-semibold text-wiz-muted hover:text-wiz-emerald hover:border-wiz-emerald/30 transition-all btn-press"
            >
              <Download size={13} />
              Export
            </motion.button>
            <AnimatePresence>
              {showExport && (
                <motion.div
                  initial={{ opacity: 0, y: 4, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.95 }}
                  className="absolute bottom-full left-0 mb-2 z-20 min-w-[140px] rounded-xl bg-wiz-card border border-wiz-border/60 shadow-xl shadow-black/40 overflow-hidden"
                >
                  <button
                    onClick={handleExportPng}
                    className="flex items-center gap-2 w-full px-3.5 py-2.5 text-[13px] text-wiz-text-secondary hover:bg-wiz-accent/10 hover:text-wiz-accent-light transition-colors font-body"
                  >
                    <Image size={13} /> Export PNG
                  </button>
                  <button
                    onClick={handleExportCsv}
                    className="flex items-center gap-2 w-full px-3.5 py-2.5 text-[13px] text-wiz-text-secondary hover:bg-wiz-accent/10 hover:text-wiz-accent-light transition-colors font-body border-t border-wiz-border/30"
                  >
                    <FileSpreadsheet size={13} /> Export CSV
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <motion.button
          onClick={askReview}
          disabled={loading || !dataset?.id}
          whileHover={{ scale: loading || !dataset?.id ? 1 : 1.04 }}
          whileTap={{ scale: 0.96 }}
          aria-label={!dataset?.id ? 'AI review unavailable' : 'Ask AI to review this chart'}
          title={!dataset?.id ? 'Load a dataset to enable AI review' : undefined}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl t-body-sm font-semibold transition-all shrink-0 ${
            !dataset?.id
              ? 'bg-wiz-bg/60 text-wiz-dim border border-dashed border-wiz-border/70 cursor-not-allowed'
              : loading
                ? 'bg-wiz-accent/20 text-wiz-accent-light cursor-wait border border-wiz-accent/30'
                : 'bg-gradient-to-r from-wiz-accent-deep to-wiz-accent text-white shadow-md shadow-wiz-accent/25 hover:shadow-wiz-accent/45 border border-transparent'
          } btn-press`}
        >
          {!dataset?.id
            ? <Lock size={13} aria-hidden="true" />
            : loading
              ? <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              : <Sparkles size={14} aria-hidden="true" />}
          {!dataset?.id ? 'AI Review' : loading ? 'Reviewing...' : 'AI Review'}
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
                className="absolute top-3 right-3 p-1.5 rounded-lg text-wiz-muted hover:text-wiz-rose hover:bg-wiz-rose/10 transition-colors"
              >
                <X size={14} />
              </button>

              {error && (
                <p className="text-[13px] text-wiz-rose font-body leading-relaxed pr-6">{error}</p>
              )}

              {review && (
                <>
                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles size={13} className="text-wiz-accent-light" />
                    <span className="text-[11px] font-mono font-bold text-wiz-accent-light tracking-wider uppercase">
                      AI Review
                    </span>
                  </div>
                  {review.headline && (
                    <p className="text-[15px] font-semibold font-display text-wiz-text mb-1.5 pr-6 leading-snug">
                      {review.headline}
                    </p>
                  )}
                  {review.summary && (
                    <p className="text-[14px] text-wiz-text-secondary font-body leading-relaxed mb-2.5">
                      {review.summary}
                    </p>
                  )}
                  {Array.isArray(review.findings) && review.findings.length > 0 && (
                    <ul className="space-y-1.5 mb-2.5">
                      {review.findings.slice(0, 5).map((f, i) => (
                        <li key={i} className="flex items-start gap-1.5 text-[13px] text-wiz-text-secondary font-body leading-relaxed">
                          <span className="text-wiz-accent-light mt-[1px] shrink-0">-</span>
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {review.suggested_next && (
                    <div className="flex items-start gap-1.5 mt-2 pt-2 border-t border-wiz-border/30">
                      <ArrowRight size={13} className="text-wiz-emerald mt-[2px] shrink-0" />
                      <p className="text-[13px] text-wiz-muted font-body italic leading-relaxed">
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

export default memo(ChartCard);

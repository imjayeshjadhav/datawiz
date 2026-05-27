'use client';
import { useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Hash, Tag, Clock, Type, GripVertical, X, Sparkles, BarChart3,
  ArrowRight, Trash2, Lightbulb, ChevronDown, Play,
} from 'lucide-react';
import { COLUMN_TYPE } from '@/lib/tokens';

const TYPE_ICONS = { numeric: Hash, categorical: Tag, temporal: Clock, text: Type };

function ColumnChip({ col, onDragStart }) {
  const t = COLUMN_TYPE[col.type] || COLUMN_TYPE.unknown;
  const Icon = TYPE_ICONS[col.type] || Type;
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify(col));
        onDragStart?.(col);
      }}
      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-wiz-card border border-wiz-border/60 cursor-grab active:cursor-grabbing hover:border-wiz-accent/40 hover:bg-wiz-elevated/80 transition-all group select-none"
    >
      <GripVertical size={12} className="text-wiz-dim group-hover:text-wiz-muted shrink-0" />
      <Icon size={13} style={{ color: t.color }} className="shrink-0" />
      <span className="text-[13px] font-mono text-wiz-text truncate">{col.name}</span>
      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md ml-auto shrink-0" style={{ background: `${t.color}18`, color: t.color }}>{t.label}</span>
    </div>
  );
}

function DropZone({ label, fields, onDrop, onRemove, icon: ZoneIcon, accentColor, dragOver, onDragOver, onDragLeave }) {
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); onDragOver?.(); }}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`rounded-2xl border-2 border-dashed p-4 min-h-[80px] transition-all ${
        dragOver
          ? 'border-wiz-accent bg-wiz-accent/8 scale-[1.01]'
          : fields.length > 0
            ? 'border-wiz-border bg-wiz-card/60'
            : 'border-wiz-border/50 bg-wiz-surface/60'
      }`}
    >
      <div className="flex items-center gap-2 mb-2">
        <ZoneIcon size={14} style={{ color: accentColor }} />
        <span className="text-[12px] font-mono font-bold uppercase tracking-wider" style={{ color: accentColor }}>
          {label}
        </span>
        {fields.length > 0 && (
          <span className="text-[11px] font-mono text-wiz-muted ml-auto">{fields.length} field{fields.length > 1 ? 's' : ''}</span>
        )}
      </div>
      {fields.length === 0 ? (
        <p className="text-[12px] text-wiz-dim font-body italic text-center py-3">
          Drag columns here
        </p>
      ) : (
        <div className="space-y-1.5">
          {fields.map((col, i) => {
            const t = COLUMN_TYPE[col.type] || COLUMN_TYPE.unknown;
            const Icon = TYPE_ICONS[col.type] || Type;
            return (
              <motion.div
                key={col.name}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-wiz-surface border border-wiz-border/50"
              >
                <Icon size={12} style={{ color: t.color }} />
                <span className="text-[12px] font-mono text-wiz-text flex-1 truncate">{col.name}</span>
                <button onClick={() => onRemove(i)} className="p-0.5 rounded text-wiz-dim hover:text-wiz-rose transition-colors">
                  <X size={11} />
                </button>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RecommendationCard({ rec, onGenerate, index }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08 }}
      className="rounded-xl border border-wiz-border bg-wiz-card hover:border-wiz-accent/40 hover:bg-wiz-elevated/80 transition-all group overflow-hidden"
    >
      {/* Colored top accent bar */}
      <div className="h-1 bg-gradient-to-r from-wiz-accent to-wiz-emerald" />

      <div className="p-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-wiz-accent/15 border border-wiz-accent/20 flex items-center justify-center shrink-0">
            <BarChart3 size={18} className="text-wiz-accent-light" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-wiz-accent/12 text-wiz-accent-light uppercase border border-wiz-accent/15">
                {rec.type.replace('_', ' ')}
              </span>
            </div>
            <p className="text-[14px] font-semibold text-wiz-text font-body leading-snug mb-1">{rec.title}</p>
            <p className="text-[12px] text-wiz-muted font-body leading-relaxed">{rec.reason}</p>
          </div>
        </div>

        <motion.button
          onClick={() => onGenerate(rec)}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-wiz-accent/12 border border-wiz-accent/20 text-wiz-accent-light text-[13px] font-semibold hover:bg-wiz-accent/20 hover:border-wiz-accent/35 transition-all btn-press"
        >
          <Play size={13} />
          Generate This Chart
        </motion.button>
      </div>
    </motion.div>
  );
}

export default function FieldBuilder({ analysis, dataset, onGenerateChart }) {
  const [xFields, setXFields] = useState([]);
  const [yFields, setYFields] = useState([]);
  const [xDragOver, setXDragOver] = useState(false);
  const [yDragOver, setYDragOver] = useState(false);
  const [showAllCols, setShowAllCols] = useState(false);

  const columns = analysis?.columns || [];
  const numCols = columns.filter(c => c.type === 'numeric');
  const catCols = columns.filter(c => c.type === 'categorical');
  const timCols = columns.filter(c => c.type === 'temporal');

  const recommendations = useMemo(() => {
    if (xFields.length === 0 && yFields.length === 0) return [];

    const recs = [];
    const xCol = xFields[0];
    const yCols = yFields;

    if (xCol && yCols.length > 0) {
      const yCol = yCols[0];
      const xType = xCol.type;
      const yType = yCol.type;

      if (xType === 'categorical' && yType === 'numeric') {
        recs.push({ type: 'bar', title: `${yCol.name} by ${xCol.name}`, x: xCol.name, y: yCol.name, reason: 'Bar chart - best for comparing values across categories', score: 95, tags: ['comparison'] });
        if ((xCol.stats?.unique || 99) <= 8)
          recs.push({ type: 'pie', title: `${yCol.name} share by ${xCol.name}`, x: xCol.name, y: yCol.name, category: xCol.name, value: yCol.name, reason: 'Pie chart - shows proportional breakdown', score: 78, tags: ['proportion'] });
        recs.push({ type: 'horizontal_bar', title: `${yCol.name} ranking`, x: xCol.name, y: yCol.name, reason: 'Horizontal bar - good for long labels and ranking', score: 82, tags: ['ranking'] });
      }

      if (xType === 'temporal' && yType === 'numeric') {
        recs.push({ type: 'line', title: `${yCol.name} over ${xCol.name}`, x: xCol.name, y: yCol.name, reason: 'Line chart - gold standard for time-series trends', score: 96, tags: ['trend'] });
        recs.push({ type: 'area', title: `${yCol.name} volume over time`, x: xCol.name, y: yCol.name, reason: 'Area chart - emphasizes magnitude over time', score: 80, tags: ['volume'] });
      }

      if (xType === 'numeric' && yType === 'numeric') {
        recs.push({ type: 'scatter', title: `${xCol.name} vs ${yCol.name}`, x: xCol.name, y: yCol.name, reason: 'Scatter plot - reveals correlations and clusters', score: 92, tags: ['correlation'] });
        recs.push({ type: 'line', title: `${yCol.name} trend by ${xCol.name}`, x: xCol.name, y: yCol.name, reason: 'Line chart - shows progression across numeric range', score: 75, tags: ['trend'] });
      }

      if (yCols.length >= 2) {
        const y2Col = yCols[1];
        if (xType === 'categorical') {
          recs.push({ type: 'grouped_bar', title: `${yCol.name} & ${y2Col.name} by ${xCol.name}`, x: xCol.name, y: yCol.name, y2: y2Col.name, reason: 'Grouped bar - compare two measures side by side', score: 88, tags: ['comparison'] });
          recs.push({ type: 'combo', title: `${yCol.name} (bar) + ${y2Col.name} (line)`, x: xCol.name, y: yCol.name, y2: y2Col.name, reason: 'Combo chart - dual axis for different scales', score: 83, tags: ['dual-axis'] });
        }
        if (xType === 'temporal') {
          recs.push({ type: 'multi_line', title: `${yCol.name} & ${y2Col.name} trends`, x: xCol.name, y: yCol.name, y2: y2Col.name, reason: 'Multi-line - overlay multiple trends', score: 87, tags: ['trend'] });
        }
      }

      if (yCols.length >= 3 && yCols.every(c => c.type === 'numeric')) {
        recs.push({ type: 'radar', title: 'Multi-metric profile', x: 'metric', y: 'value', metrics: yCols.slice(0, 6).map(c => c.name), reason: 'Radar chart - compare multiple metrics at once', score: 72, tags: ['profile'] });
      }

      if (xType === 'categorical' && yCols.length > 0) {
        const catY = yCols.find(c => c.type === 'categorical');
        const numY = yCols.find(c => c.type === 'numeric');
        if (catY && numY) {
          recs.push({ type: 'heatmap', title: `${numY.name}: ${xCol.name} x ${catY.name}`, x: xCol.name, y: catY.name, value: numY.name, reason: 'Heatmap - color intensity reveals 2D patterns', score: 76, tags: ['pattern'] });
        }
      }
    }

    if (xFields.length === 0 && yCols.length >= 1) {
      const yCol = yCols[0];
      if (yCol.type === 'numeric') {
        recs.push({ type: 'histogram', title: `${yCol.name} distribution`, x: yCol.name, y: 'count', reason: 'Histogram - see value distribution', score: 85, tags: ['distribution'] });
      }
      if (yCols.length >= 3 && yCols.every(c => c.type === 'numeric')) {
        recs.push({ type: 'radar', title: 'Multi-metric radar', x: 'metric', y: 'value', metrics: yCols.slice(0, 6).map(c => c.name), reason: 'Radar - compare normalized metrics', score: 70, tags: ['profile'] });
      }
    }

    return recs.sort((a, b) => b.score - a.score).slice(0, 3);
  }, [xFields, yFields]);

  const handleDropX = useCallback((e) => {
    e.preventDefault();
    setXDragOver(false);
    try {
      const col = JSON.parse(e.dataTransfer.getData('text/plain'));
      setXFields(prev => {
        if (prev.find(f => f.name === col.name)) return prev;
        return [...prev, col];
      });
    } catch {}
  }, []);

  const handleDropY = useCallback((e) => {
    e.preventDefault();
    setYDragOver(false);
    try {
      const col = JSON.parse(e.dataTransfer.getData('text/plain'));
      setYFields(prev => {
        if (prev.find(f => f.name === col.name)) return prev;
        return [...prev, col];
      });
    } catch {}
  }, []);

  const removeX = (i) => setXFields(prev => prev.filter((_, idx) => idx !== i));
  const removeY = (i) => setYFields(prev => prev.filter((_, idx) => idx !== i));

  const clearAll = () => {
    setXFields([]);
    setYFields([]);
  };

  const handleGenerate = (rec) => {
    onGenerateChart?.(rec);
  };

  const generateAll = () => {
    recommendations.forEach(rec => onGenerateChart?.(rec));
  };

  if (!columns.length) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4">
        <div className="w-16 h-16 rounded-2xl bg-wiz-card border border-wiz-border flex items-center justify-center mb-4">
          <BarChart3 size={24} className="text-wiz-dim" />
        </div>
        <p className="text-[14px] text-wiz-muted font-body text-center">Upload a dataset to start building charts</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Available columns */}
      <div className="px-4 pt-4 pb-3 border-b border-wiz-border/60 shrink-0 overflow-y-auto max-h-[40%]">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-[13px] font-mono font-bold text-wiz-text-secondary uppercase tracking-wider">
            Available Fields
          </h4>
          {xFields.length + yFields.length > 0 && (
            <button onClick={clearAll} className="flex items-center gap-1 text-[11px] font-mono text-wiz-dim hover:text-wiz-rose transition-colors">
              <Trash2 size={11} /> Clear
            </button>
          )}
        </div>

        <div className="space-y-2 max-h-[200px] overflow-y-auto scrollbar-thin pr-1">
          {numCols.length > 0 && (
            <div>
              <p className="text-[10px] font-mono text-wiz-muted uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <Hash size={10} className="text-wiz-accent" /> Numeric ({numCols.length})
              </p>
              <div className="space-y-1">
                {(showAllCols ? numCols : numCols.slice(0, 4)).map(col => (
                  <ColumnChip key={col.name} col={col} />
                ))}
              </div>
            </div>
          )}
          {catCols.length > 0 && (
            <div>
              <p className="text-[10px] font-mono text-wiz-muted uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <Tag size={10} className="text-wiz-emerald" /> Categorical ({catCols.length})
              </p>
              <div className="space-y-1">
                {(showAllCols ? catCols : catCols.slice(0, 4)).map(col => (
                  <ColumnChip key={col.name} col={col} />
                ))}
              </div>
            </div>
          )}
          {timCols.length > 0 && (
            <div>
              <p className="text-[10px] font-mono text-wiz-muted uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <Clock size={10} className="text-wiz-amber" /> Temporal ({timCols.length})
              </p>
              <div className="space-y-1">
                {(showAllCols ? timCols : timCols.slice(0, 2)).map(col => (
                  <ColumnChip key={col.name} col={col} />
                ))}
              </div>
            </div>
          )}
        </div>
        {columns.length > 8 && (
          <button
            onClick={() => setShowAllCols(v => !v)}
            className="mt-2 flex items-center gap-1 text-[11px] font-mono text-wiz-accent-light hover:text-wiz-accent w-full justify-center"
          >
            <ChevronDown size={12} className={`transition-transform ${showAllCols ? 'rotate-180' : ''}`} />
            {showAllCols ? 'Show less' : `Show all ${columns.length} fields`}
          </button>
        )}
      </div>

      {/* Drop zones */}
      <div className="px-4 py-3 space-y-3 border-b border-wiz-border/60 shrink-0 overflow-y-auto">
        <DropZone
          label="X-Axis"
          fields={xFields}
          onDrop={handleDropX}
          onRemove={removeX}
          icon={ArrowRight}
          accentColor="#38BDF8"
          dragOver={xDragOver}
          onDragOver={() => setXDragOver(true)}
          onDragLeave={() => setXDragOver(false)}
        />
        <DropZone
          label="Y-Axis"
          fields={yFields}
          onDrop={handleDropY}
          onRemove={removeY}
          icon={BarChart3}
          accentColor="#818CF8"
          dragOver={yDragOver}
          onDragOver={() => setYDragOver(true)}
          onDragLeave={() => setYDragOver(false)}
        />
      </div>

      {/* AI Recommendations */}
      <div className="flex-1 overflow-y-auto px-4 py-4 min-h-0">
        {recommendations.length > 0 ? (
          <>
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-wiz-border/40">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-wiz-accent to-wiz-emerald flex items-center justify-center">
                <Sparkles size={13} className="text-white" />
              </div>
              <div>
                <span className="text-[13px] font-bold text-wiz-text font-display">
                  AI Suggests {recommendations.length} Chart{recommendations.length > 1 ? 's' : ''}
                </span>
                <p className="text-[11px] text-wiz-muted">Based on your field selection</p>
              </div>
            </div>

            <div className="space-y-3 mb-4">
              {recommendations.map((rec, i) => (
                <RecommendationCard key={`${rec.type}-${i}`} rec={rec} onGenerate={handleGenerate} index={i} />
              ))}
            </div>

            {recommendations.length > 1 && (
              <motion.button
                onClick={generateAll}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-wiz-accent-deep to-wiz-accent text-white text-[14px] font-bold shadow-lg shadow-wiz-accent/25 btn-press"
              >
                <Sparkles size={15} />
                Generate All {recommendations.length} Charts
              </motion.button>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <div className="w-14 h-14 rounded-2xl bg-wiz-card border border-wiz-border flex items-center justify-center mb-4">
              <Lightbulb size={22} className="text-wiz-amber" />
            </div>
            <p className="text-[14px] text-wiz-text-secondary font-body font-medium mb-1">
              Drag fields to get started
            </p>
            <p className="text-[12px] text-wiz-muted font-body leading-relaxed max-w-[200px]">
              Drop columns onto X and Y axes. AI will suggest the best chart types for your data.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

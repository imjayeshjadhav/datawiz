'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Hash, Tag, Clock, Type, ChevronDown, ChevronRight, Database, Layers, TrendingUp, ArrowRight, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import * as api from '@/lib/api';
import { useDataset } from '../providers';
import EmptyDatasetState from '@/components/EmptyDatasetState';
import { COLUMN_TYPE, COLORS } from '@/lib/tokens';

const TYPE_ICONS = { numeric: Hash, categorical: Tag, temporal: Clock, text: Type, unknown: AlertCircle };
const tc = Object.fromEntries(
  Object.entries(COLUMN_TYPE).map(([k, v]) => [k, { ...v, icon: TYPE_ICONS[k] || AlertCircle }])
);

export default function AnalysisPage() {
  const { dataset, analysis } = useDataset();
  const [openCol, setOpenCol] = useState(null);
  const [preview, setPreview] = useState(null);
  const [showAllCorr, setShowAllCorr] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (!dataset?.id) return;
    api.getDatasetData(dataset.id, 1, 20)
      .then(setPreview)
      .catch((err) => toast.error(err.response?.data?.error || 'Failed to load preview'));
  }, [dataset]);

  if (!dataset || !analysis) return <EmptyDatasetState page="analysis" />;
  const {summary,columns,correlations} = analysis;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} className="flex items-start justify-between mb-6">
        <div><h2 className="text-2xl font-extrabold font-display text-wiz-text mb-1">Data Analysis</h2><p className="t-body text-wiz-muted font-mono">{dataset.fileName} — {summary.rows.toLocaleString()} rows × {summary.columns} columns</p></div>
        <motion.button onClick={()=>router.push('/dashboard')} whileHover={{scale:1.04}} whileTap={{scale:0.96}} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-wiz-accent-deep to-wiz-accent text-white text-[14px] font-semibold shadow-lg shadow-wiz-accent/20 btn-press">View Dashboard <ArrowRight size={16}/></motion.button>
      </motion.div>

      <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 mb-8">
        {[{l:'Rows',v:summary.rows.toLocaleString(),c:'#818CF8'},{l:'Columns',v:summary.columns,c:'#38BDF8'},{l:'Numeric',v:summary.numericColumns,c:'#818CF8'},{l:'Categorical',v:summary.categoricalColumns,c:'#34D399'},{l:'Temporal',v:summary.temporalColumns,c:'#FBBF24'},{l:'Quality',v:`${summary.qualityScore}%`,c:summary.qualityScore>90?'#34D399':'#FBBF24'}].map((c,i)=>
          <motion.div key={i} initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{delay:i*0.05}} className="p-4 rounded-2xl bg-wiz-surface/50 border border-wiz-border/40 card-lift"><p className="t-label text-wiz-muted mb-1">{c.l}</p><p className="text-2xl font-extrabold font-display" style={{color:c.c}}>{c.v}</p></motion.div>
        )}
      </div>

      <h3 className="t-h2 text-wiz-text mb-3 flex items-center gap-2"><Layers size={18} className="text-wiz-accent"/>Column Profiles</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-8">
        {columns.map((col,i) => {
          const t=tc[col.type]||tc.unknown; const Icon=t.icon; const open=openCol===i;
          return (
            <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:i*0.03}}
              className={`rounded-2xl border transition-all cursor-pointer ${open?'bg-wiz-card border-wiz-accent/25 shadow-lg shadow-wiz-accent/5':'bg-wiz-surface/40 border-wiz-border/40 hover:border-wiz-accent/15 card-lift'}`} onClick={()=>setOpenCol(open?null:i)}>
              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{background:`${t.color}10`}}><Icon size={17} style={{color:t.color}}/></div>
                  <div><p className="t-h3 text-wiz-text">{col.name}</p><p className="t-caption text-wiz-muted font-mono">{col.stats.count} vals · {col.stats.nullCount||0} nulls</p></div>
                </div>
                <div className="flex items-center gap-2"><span className="px-2 py-0.5 rounded-lg text-[12px] font-mono font-bold" style={{background:`${t.color}12`,color:t.color}}>{t.label}</span>{open?<ChevronDown size={16} className="text-wiz-muted"/>:<ChevronRight size={16} className="text-wiz-muted"/>}</div>
              </div>
              {open && <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:'auto'}} className="px-4 pb-4 border-t border-wiz-border/30 pt-3">
                {col.type==='numeric' && <div className="grid grid-cols-3 gap-2">{[{l:'Mean',v:col.stats.mean},{l:'Median',v:col.stats.median},{l:'Std Dev',v:col.stats.stdDev},{l:'Min',v:col.stats.min},{l:'Max',v:col.stats.max},{l:'Range',v:col.stats.range},{l:'Q1',v:col.stats.q1},{l:'Q3',v:col.stats.q3},{l:'Outliers',v:col.stats.outlierCount}].map((s,j)=><div key={j} className="p-2.5 rounded-xl bg-wiz-bg/60"><p className="t-label text-wiz-dim">{s.l}</p><p className="t-body text-wiz-text font-mono font-semibold">{s.v}</p></div>)}</div>}
                {col.type==='categorical' && <div><p className="text-[13px] text-wiz-muted mb-2">{col.stats.unique} unique</p>{col.stats.topCategories?.slice(0,5).map((c,j)=><div key={j} className="flex items-center gap-2 mb-1.5"><div className="flex-1 h-6 bg-wiz-bg/50 rounded-lg overflow-hidden"><div className="h-full rounded-lg transition-all" style={{width:`${c.percentage}%`,background:`${t.color}50`,minWidth:'3px'}}/></div><span className="text-[13px] font-mono text-wiz-text w-20 truncate">{c.name}</span><span className="text-[13px] font-mono text-wiz-muted w-12 text-right">{c.percentage}%</span></div>)}</div>}
                {col.type==='temporal' && <div className="grid grid-cols-2 gap-2">{[{l:'Earliest',v:col.stats.earliest?.split('T')[0]||'N/A'},{l:'Latest',v:col.stats.latest?.split('T')[0]||'N/A'},{l:'Span',v:`${col.stats.spanDays}d`},{l:'Unique',v:col.stats.unique}].map((s,j)=><div key={j} className="p-2.5 rounded-xl bg-wiz-bg/60"><p className="t-label text-wiz-dim">{s.l}</p><p className="t-body text-wiz-text font-mono font-semibold">{s.v}</p></div>)}</div>}
              </motion.div>}
            </motion.div>
          );
        })}
      </div>

      {correlations?.length>0 && <div className="mb-8"><div className="flex items-center justify-between mb-3"><h3 className="t-h2 text-wiz-text flex items-center gap-2"><TrendingUp size={18} className="text-wiz-accent"/>Correlations <span className="text-[12px] font-mono text-wiz-muted ml-1">({correlations.length})</span></h3>{correlations.length > 8 && <button onClick={() => setShowAllCorr((v) => !v)} className="text-[12px] font-mono font-semibold text-wiz-accent-light hover:text-wiz-accent">{showAllCorr ? 'Show top 8' : `Show all ${correlations.length}`}</button>}</div>
        <div className="overflow-x-auto rounded-2xl border border-wiz-border/40 bg-wiz-surface/30"><table className="w-full"><thead><tr className="t-label text-wiz-muted border-b border-wiz-border/40"><th className="text-left p-3">Col 1</th><th className="text-left p-3">Col 2</th><th className="text-left p-3">r</th><th className="text-left p-3">Strength</th></tr></thead><tbody>
        {(showAllCorr ? correlations : correlations.slice(0,8)).map((c,i)=><tr key={i} className="border-b border-wiz-border/20 hover:bg-wiz-card/30 transition-colors"><td className="p-3 text-[14px] font-mono text-wiz-text">{c.column1}</td><td className="p-3 text-[14px] font-mono text-wiz-text">{c.column2}</td><td className="p-3 text-[14px] font-mono font-semibold" style={{color:c.correlation>0?'#34D399':'#FB7185'}}>{c.correlation}</td><td className="p-3"><span className={`text-[12px] font-mono font-bold px-2 py-0.5 rounded-lg ${c.strength==='strong'?'bg-emerald-500/10 text-emerald-400':c.strength==='moderate'?'bg-amber-500/10 text-amber-400':'bg-slate-500/10 text-slate-400'}`}>{c.strength}</span></td></tr>)}
        </tbody></table></div></div>}

      {preview?.data && <div><h3 className="t-h2 text-wiz-text mb-3 flex items-center gap-2"><Database size={18} className="text-wiz-accent"/>Data Preview</h3>
        <div className="rounded-2xl border border-wiz-border/40 overflow-hidden bg-wiz-surface/20"><div className="overflow-x-auto max-h-[420px]"><table className="w-full text-[13px]"><thead className="sticky top-0 bg-wiz-surface z-10"><tr>{columns.map((c,i)=><th key={i} className="text-left p-3 text-wiz-muted font-mono font-semibold text-[12px] uppercase border-b-2 border-wiz-border/40 whitespace-nowrap">{c.name}</th>)}</tr></thead><tbody>{preview.data.map((r,ri)=><tr key={ri} className="border-b border-wiz-border/20 hover:bg-wiz-card/20 transition-colors">{columns.map((c,ci)=><td key={ci} className="p-3 text-wiz-text-secondary font-mono whitespace-nowrap max-w-[200px] truncate">{String(r[c.name]??'')}</td>)}</tr>)}</tbody></table></div></div></div>}
    </div>
  );
}

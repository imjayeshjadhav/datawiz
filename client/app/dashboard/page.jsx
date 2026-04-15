'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { LayoutDashboard, Database, TrendingUp, Lightbulb } from 'lucide-react';
import ChartRenderer from '@/components/ChartRenderer';
import * as api from '@/lib/api';
import { useDataset } from '../providers';

export default function DashboardPage() {
  const { dataset, analysis } = useDataset();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  useEffect(() => { if (dataset?.id) { setLoading(true); api.getDashboard(dataset.id).then(setDashboard).catch(console.error).finally(() => setLoading(false)); } }, [dataset]);

  if (!dataset||!analysis) return <div className="flex flex-col items-center justify-center min-h-[60vh] text-wiz-muted"><Database size={48} className="mb-4 opacity-30"/><p className="text-sm">No dataset loaded.</p><button onClick={()=>router.push('/')} className="mt-3 text-wiz-accent text-sm font-semibold hover:underline">Upload</button></div>;
  if (loading) return <div className="flex flex-col items-center justify-center min-h-[60vh]"><div className="spinner w-12 h-12 mb-4"/><p className="text-sm text-wiz-muted font-mono">Generating dashboard...</p></div>;
  if (!dashboard) return null;

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} className="mb-6">
        <h2 className="text-xl font-extrabold font-display text-wiz-text mb-1 flex items-center gap-2"><LayoutDashboard size={20} className="text-wiz-accent"/>Auto-Generated Dashboard</h2>
        <p className="text-sm text-wiz-muted font-body">Tableau-style AI recommendations for <span className="text-wiz-text font-mono">{dashboard.fileName}</span></p>
      </motion.div>

      {dashboard.keyMetrics?.length>0 && <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {dashboard.keyMetrics.map((m,i)=>(
          <motion.div key={i} initial={{opacity:0,y:16,scale:0.96}} animate={{opacity:1,y:0,scale:1}} transition={{delay:i*0.08}}
            className="p-5 rounded-2xl bg-wiz-surface/50 border border-wiz-border/40 card-lift group">
            <p className="text-[10px] text-wiz-muted font-mono uppercase tracking-wider mb-2">{m.name}</p>
            <p className="text-3xl font-extrabold font-display text-wiz-text mb-1 tracking-tight">{typeof m.value==='number'?m.value>=1e6?`${(m.value/1e6).toFixed(1)}M`:m.value>=1e3?`${(m.value/1e3).toFixed(1)}K`:m.value.toLocaleString():m.value}</p>
            <p className="text-[10px] font-mono text-wiz-dim">avg {m.mean} · range {m.min}–{m.max}</p>
          </motion.div>
        ))}
      </div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {dashboard.charts.map((chart,i)=>(
          <motion.div key={i} initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} transition={{delay:0.15+i*0.07}}
            className="rounded-2xl bg-wiz-surface/40 border border-wiz-border/40 overflow-hidden card-lift">
            <div className="px-5 py-4 border-b border-wiz-border/30">
              <div className="flex items-center justify-between mb-1.5">
                <h4 className="text-sm font-bold font-display text-wiz-text">{chart.title}</h4>
                <div className="flex items-center gap-1.5">
                  {chart.tags?.slice(0,2).map((t,j)=><span key={j} className="px-1.5 py-0.5 rounded-md text-[8px] font-mono bg-wiz-bg/60 text-wiz-dim border border-wiz-border/30">{t}</span>)}
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-wiz-accent/10 text-wiz-accent-light uppercase">{chart.type.replace('_',' ')}</span>
                </div>
              </div>
              <p className="text-[11px] text-wiz-muted font-body">{chart.reason}</p>
              {chart.insight && <div className="flex items-start gap-2 mt-2.5 p-2.5 rounded-xl bg-wiz-bg/40 border border-wiz-border/20">
                <Lightbulb size={13} className="text-wiz-amber mt-0.5 shrink-0"/>
                <p className="text-[10px] text-wiz-muted leading-relaxed font-body">{chart.insight}</p>
              </div>}
            </div>
            <div className="px-3 py-4"><ChartRenderer spec={chart} chartData={chart.chartData} stackKeys={chart.stackKeys} height={280}/></div>
          </motion.div>
        ))}
      </div>

      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1}} className="mt-8 p-4 rounded-2xl glass text-center">
        <p className="text-xs text-wiz-muted font-body"><TrendingUp size={12} className="inline mr-1.5 text-wiz-accent"/>{dashboard.charts.length} recommended visualizations from {dashboard.summary.rows.toLocaleString()} rows</p>
      </motion.div>
    </div>
  );
}

import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'framer-motion';
import { Upload, BarChart3, Sparkles, Brain, Wrench, FileSpreadsheet, ArrowRight, Zap } from 'lucide-react';

const feats = [
  { icon: Brain, title: 'Smart Detection', desc: 'Auto-detects numeric, categorical & time-series columns', color: '#818CF8', delay: 0 },
  { icon: BarChart3, title: '15+ Chart Types', desc: 'Bar, Scatter, Heatmap, Radar, Treemap, Box Plot & more', color: '#34D399', delay: 0.1 },
  { icon: Sparkles, title: 'Prompt-to-Viz', desc: 'Natural language to any chart — just describe it', color: '#FBBF24', delay: 0.2 },
  { icon: Wrench, title: 'Data Cleaning', desc: 'Fix missing values, outliers & inconsistencies', color: '#FB7185', delay: 0.3 },
];

export default function UploadPage({ onUpload, loading }) {
  const onDrop = useCallback((f) => { if (f[0]) onUpload(f[0]); }, [onUpload]);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: { 'text/csv':['.csv'], 'text/tab-separated-values':['.tsv'], 'application/json':['.json'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx'], 'application/vnd.ms-excel':['.xls'] },
    maxFiles: 1, maxSize: 50*1024*1024, disabled: loading,
  });

  return (
    <div className="max-w-4xl mx-auto px-6 py-12 relative">
      {/* Floating orbs */}
      <div className="absolute top-20 left-10 w-72 h-72 bg-wiz-accent/5 rounded-full blur-[100px] pointer-events-none animate-float"/>
      <div className="absolute bottom-20 right-10 w-64 h-64 bg-wiz-emerald/4 rounded-full blur-[80px] pointer-events-none animate-float-slow"/>

      {/* Hero */}
      <motion.div className="text-center mb-12 relative z-10" initial={{opacity:0,y:-30}} animate={{opacity:1,y:0}} transition={{duration:0.7,ease:[0.16,1,0.3,1]}}>
        <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}} transition={{delay:0.2}} className="inline-flex items-center gap-2 px-5 py-2 rounded-full glass text-wiz-accent-light text-[11px] font-mono font-semibold mb-6">
          <Zap size={12} className="text-wiz-amber"/>AI-POWERED DATA VISUALIZATION
        </motion.div>
        <h1 className="text-5xl sm:text-6xl font-extrabold font-display gradient-text mb-5 leading-[1.1] tracking-tight">
          See Your Data<br/>Like Never Before
        </h1>
        <p className="text-wiz-muted text-base max-w-lg mx-auto leading-relaxed font-body">
          Upload any dataset and get instant AI analysis, Tableau-style recommendations, and a smart cleaning toolkit.
        </p>
      </motion.div>

      {/* Upload Zone */}
      <motion.div initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.6}}>
        <div {...getRootProps()} className={`relative rounded-3xl border-2 border-dashed p-14 text-center cursor-pointer transition-all duration-500 group overflow-hidden ${isDragActive ? 'border-wiz-accent bg-wiz-accent/5 scale-[1.01]' : 'border-wiz-border/60 hover:border-wiz-accent/40'}`}>
          {/* Animated gradient bg on hover */}
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 bg-gradient-to-br from-wiz-accent/[0.03] via-transparent to-wiz-emerald/[0.03] pointer-events-none"/>

          <input {...getInputProps()} />
          <motion.div className={`w-20 h-20 rounded-2xl mx-auto mb-6 flex items-center justify-center transition-all duration-300 ${isDragActive ? 'bg-wiz-accent/15 shadow-lg shadow-wiz-accent/20 scale-110' : 'bg-wiz-card border border-wiz-border/50 group-hover:border-wiz-accent/30 group-hover:shadow-lg group-hover:shadow-wiz-accent/10'}`}
            animate={isDragActive ? {rotate:[0,-5,5,0],scale:1.1} : {}} transition={{duration:0.5}}>
            <Upload size={32} className={`transition-colors duration-300 ${isDragActive ? 'text-wiz-accent' : 'text-wiz-muted group-hover:text-wiz-accent-light'}`}/>
          </motion.div>
          <h3 className="text-xl font-bold font-display text-wiz-text mb-2">{isDragActive ? 'Drop it here!' : 'Drop your dataset here'}</h3>
          <p className="text-wiz-muted text-sm mb-6 font-body">CSV, TSV, JSON, Excel — up to 50MB</p>
          <button className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-wiz-accent-deep to-wiz-accent text-white text-sm font-semibold shadow-xl shadow-wiz-accent/25 hover:shadow-wiz-accent/40 transition-shadow btn-press">
            <FileSpreadsheet size={16}/>Browse Files
          </button>
          <div className="flex items-center justify-center gap-3 mt-6">
            {['CSV','TSV','JSON','XLSX','XLS'].map((e,i)=>(
              <motion.span key={e} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.05}} className="px-3 py-1.5 rounded-lg bg-wiz-bg/80 border border-wiz-border/40 text-[10px] font-mono font-bold text-wiz-dim">.{e.toLowerCase()}</motion.span>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Features */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-16">
        {feats.map((f, i) => {
          const Icon = f.icon;
          return (
            <motion.div key={i} initial={{opacity:0,y:24}} animate={{opacity:1,y:0}} transition={{delay:0.5+f.delay,duration:0.5}}
              className="p-5 rounded-2xl bg-wiz-surface/60 border border-wiz-border/40 hover:border-wiz-accent/20 transition-all card-lift group">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-3 transition-transform group-hover:scale-110" style={{background:`${f.color}10`}}>
                <Icon size={22} style={{color:f.color}}/>
              </div>
              <h4 className="text-sm font-bold font-display text-wiz-text mb-1">{f.title}</h4>
              <p className="text-xs text-wiz-muted leading-relaxed font-body">{f.desc}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Steps */}
      <motion.div className="mt-16 flex items-center justify-center gap-3 flex-wrap" initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}>
        {[{s:'01',l:'Upload Data'},{s:'02',l:'AI Analyzes'},{s:'03',l:'Smart Charts'},{s:'04',l:'Clean & Export'}].map((s,i)=>(
          <div key={i} className="flex items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl font-extrabold font-display gradient-text-simple">{s.s}</span>
              <span className="text-sm text-wiz-text-secondary font-medium font-body">{s.l}</span>
            </div>
            {i<3 && <ArrowRight size={14} className="text-wiz-faint mx-1 hidden sm:block"/>}
          </div>
        ))}
      </motion.div>
    </div>
  );
}

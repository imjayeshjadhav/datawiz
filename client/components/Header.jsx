'use client';
import { memo } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { BarChart3, Table2, LayoutDashboard, RotateCcw, Wrench, Database } from 'lucide-react';

const tabs = [
  { id: 'analysis', label: 'Analysis', icon: Table2, color: '#818CF8' },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: '#34D399' },
  { id: 'cleaning', label: 'Cleaning', icon: Wrench, color: '#FBBF24' },
];

function Header({ dataset, activeTab, onTabChange, onReset }) {
  return (
    <header className="sticky top-0 z-40 glass border-b border-white/[0.04]">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 px-5 py-3">
        {/* Logo + persistent Datasets link */}
        <div className="flex items-center gap-3 shrink-0">
          <motion.div className="flex items-center gap-3 cursor-pointer group" onClick={() => onTabChange('upload')} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-wiz-accent to-wiz-emerald flex items-center justify-center shadow-lg shadow-wiz-accent/20 group-hover:shadow-wiz-accent/40 transition-shadow">
              <BarChart3 size={20} className="text-white" />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-[20px] font-extrabold font-display gradient-text-simple leading-tight">Data Wiz</h1>
              <p className="text-[11px] text-wiz-muted font-mono tracking-[0.2em] uppercase">AI Visualization Engine</p>
            </div>
          </motion.div>
          <Link
            href="/datasets"
            className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-wiz-border/50 text-wiz-muted hover:text-wiz-accent-light hover:border-wiz-accent/40 hover:bg-wiz-accent/5 text-[12px] font-semibold font-body transition-all"
            title="Browse saved datasets"
          >
            <Database size={14}/><span className="hidden lg:inline">Datasets</span>
          </Link>
        </div>

        {/* Tab Navigation */}
        {dataset && (
          <nav className="flex items-center bg-wiz-bg/60 backdrop-blur-sm rounded-2xl p-1.5 border border-wiz-border/50 gap-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <motion.button key={tab.id} onClick={() => onTabChange(tab.id)}
                  className={`relative flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-[13px] font-semibold font-body transition-all outline-none ${active ? 'text-white' : 'text-wiz-muted hover:text-wiz-text-secondary'}`}
                  whileHover={{ scale: active ? 1 : 1.03 }} whileTap={{ scale: 0.97 }}>
                  {active && (
                    <motion.div layoutId="activeTab" className="absolute inset-0 rounded-xl" style={{ background: `linear-gradient(135deg, ${tab.color}DD, ${tab.color}88)`, boxShadow: `0 4px 20px ${tab.color}30` }}
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}/>
                  )}
                  <span className="relative z-10 flex items-center gap-1.5"><Icon size={15}/>{tab.label}</span>
                </motion.button>
              );
            })}
          </nav>
        )}

        {/* Dataset info & Reset */}
        {dataset ? (
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:block text-right">
              <p className="text-[13px] text-wiz-text font-medium truncate max-w-[180px]">{dataset.fileName}</p>
              <p className="text-[12px] text-wiz-muted font-mono">{dataset.rowCount?.toLocaleString()} × {dataset.columnCount}</p>
            </div>
            <motion.button onClick={onReset} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-wiz-border/50 text-wiz-muted hover:text-wiz-rose hover:border-wiz-rose/30 hover:bg-wiz-rose/5 text-[13px] font-semibold transition-all btn-press">
              <RotateCcw size={14}/><span className="hidden sm:inline">New</span>
            </motion.button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[12px] text-wiz-dim font-mono">
            <div className="w-1.5 h-1.5 rounded-full bg-wiz-emerald animate-pulse-soft"/>v2.0
          </div>
        )}
      </div>
    </header>
  );
}

export default memo(Header);

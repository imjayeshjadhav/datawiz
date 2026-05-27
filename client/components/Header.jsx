'use client';
import { memo } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { BarChart3, Table2, LayoutDashboard, RotateCcw, Wrench, Database, MessageSquare, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { TAB_ACCENTS } from '@/lib/tokens';

const tabs = [
  { id: 'analysis',  label: 'Analysis',  href: '/analysis',  icon: Table2,          color: TAB_ACCENTS.analysis },
  { id: 'dashboard', label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, color: TAB_ACCENTS.dashboard },
  { id: 'cleaning',  label: 'Cleaning',  href: '/cleaning',  icon: Wrench,          color: TAB_ACCENTS.cleaning },
];

function Header({ dataset, activeTab, onReset, chatOpen, setChatOpen }) {
  return (
    <header className="sticky top-0 z-40 glass border-b border-white/[0.04]">
      <div className="mx-auto flex items-center justify-between gap-2 px-4 sm:px-5 py-3">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 group shrink-0" aria-label="Go to upload page">
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="w-9 h-9 rounded-xl bg-gradient-to-br from-wiz-accent to-wiz-emerald flex items-center justify-center shadow-lg shadow-wiz-accent/20 group-hover:shadow-wiz-accent/40 transition-shadow">
            <BarChart3 size={18} className="text-white" aria-hidden="true" />
          </motion.div>
          <div className="hidden sm:block">
            <h1 className="text-[16px] font-extrabold font-display gradient-text-simple leading-tight">Data Wiz</h1>
            <p className="text-[10px] font-mono text-wiz-muted uppercase tracking-wider">AI Visualization</p>
          </div>
        </Link>

        {/* Tab Navigation */}
        <nav className="flex items-center bg-wiz-bg/60 backdrop-blur-sm rounded-2xl p-1 border border-wiz-border/50 gap-0.5 shrink-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const disabled = !dataset;

            const inner = (
              <>
                {active && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute inset-0 rounded-xl"
                    style={{ background: `linear-gradient(135deg, ${tab.color}DD, ${tab.color}88)`, boxShadow: `0 4px 20px ${tab.color}30` }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <Icon size={14} aria-hidden="true" />
                  <span className="hidden md:inline">{tab.label}</span>
                </span>
              </>
            );

            const base = 'relative flex items-center gap-1.5 px-3 py-2 rounded-xl t-body-sm font-semibold outline-none transition-all';

            if (disabled) {
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => toast('Load a dataset first', { icon: '📂' })}
                  className={`${base} text-wiz-dim border border-dashed border-wiz-border/70 bg-wiz-bg/40 cursor-not-allowed hover:text-wiz-muted`}
                  aria-disabled="true"
                >
                  {inner}
                </button>
              );
            }
            return (
              <Link
                key={tab.id}
                href={tab.href}
                className={`${base} ${active ? 'text-white' : 'text-wiz-muted hover:text-wiz-text-secondary'}`}
              >
                {inner}
              </Link>
            );
          })}
        </nav>

        {/* Right side: Datasets + info + chat toggle */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <Link
            href="/datasets"
            className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border transition-all shrink-0 ${
              activeTab === 'datasets'
                ? 'border-wiz-accent/50 text-wiz-accent-light bg-wiz-accent/10'
                : 'border-wiz-border/50 text-wiz-muted hover:text-wiz-accent-light hover:border-wiz-accent/40 hover:bg-wiz-accent/5'
            }`}
            title="Browse saved datasets"
          >
            <Database size={14} />
            <span className="hidden lg:inline t-body-sm font-semibold">Datasets</span>
          </Link>

          {dataset && (
            <>
              <div className="hidden lg:block text-right min-w-0 pl-1">
                <p className="t-body-sm text-wiz-text font-medium truncate max-w-[140px]" title={dataset.fileName}>{dataset.fileName}</p>
                <p className="t-caption text-wiz-muted t-num">{dataset.rowCount?.toLocaleString()} x {dataset.columnCount}</p>
              </div>
              <motion.button
                onClick={onReset}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-wiz-border/50 text-wiz-muted hover:text-wiz-rose hover:border-wiz-rose/30 hover:bg-wiz-rose/5 t-body-sm font-semibold transition-all"
              >
                <RotateCcw size={14} />
                <span className="hidden sm:inline">New</span>
              </motion.button>
            </>
          )}

          {/* Chat toggle */}
          <motion.button
            onClick={() => setChatOpen?.(v => !v)}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[13px] font-semibold transition-all btn-press ${
              chatOpen
                ? 'bg-wiz-accent/15 border-wiz-accent/40 text-wiz-accent-light shadow-md shadow-wiz-accent/10'
                : 'border-wiz-border/50 text-wiz-muted hover:text-wiz-accent-light hover:border-wiz-accent/40 hover:bg-wiz-accent/5'
            }`}
            title={chatOpen ? 'Close WIZ AI panel' : 'Open WIZ AI panel'}
          >
            {chatOpen ? <PanelRightClose size={15} /> : <MessageSquare size={15} />}
            <span className="hidden sm:inline">{chatOpen ? 'Close AI' : 'WIZ AI'}</span>
          </motion.button>
        </div>
      </div>
    </header>
  );
}

export default memo(Header);

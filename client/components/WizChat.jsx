'use client';
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePathname, useRouter } from 'next/navigation';
import {
  Sparkles, Send, X, MessageSquare, BarChart3, ArrowRight,
  Compass, Wand2, Wrench, Download, RotateCcw, Zap, Layers,
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as api from '@/lib/api';
import { think } from '@/lib/chatBrain';
import { generateChartData } from '@/lib/chartDataGenerator';
import ChartCard from './ChartCard';
import FieldBuilder from './FieldBuilder';

const ACTION_ICON = {
  navigate: Compass,
  auto_clean: Wrench,
  download: Download,
  reset: RotateCcw,
  chart: BarChart3,
};

function Avatar() {
  return (
    <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-wiz-accent to-wiz-emerald flex items-center justify-center shadow-md shadow-wiz-accent/30 shrink-0">
      <Sparkles size={14} className="text-white" />
    </div>
  );
}

function useTypewriter(text, speed = 10) {
  const [out, setOut] = useState('');
  const [done, setDone] = useState(false);
  useEffect(() => {
    setOut('');
    setDone(false);
    if (!text) { setDone(true); return; }
    let i = 0;
    const t = setInterval(() => {
      i++;
      setOut(text.slice(0, i));
      if (i >= text.length) { clearInterval(t); setDone(true); }
    }, speed);
    return () => clearInterval(t);
  }, [text, speed]);
  return [out, done];
}

const ACTION_LABEL = (a) => {
  if (a.label) return a.label;
  if (a.type === 'navigate') return `Open ${a.to}`;
  if (a.type === 'auto_clean') return 'Run Auto-Clean';
  if (a.type === 'download') return 'Download CSV';
  if (a.type === 'reset') return 'Reset dataset';
  if (a.type === 'chart') return 'Open on dashboard';
  return a.type;
};

function AssistantBubble({ msg, onAction }) {
  const [text, done] = useTypewriter(msg.content);
  return (
    <div className="flex gap-3 group">
      <Avatar />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="text-[12px] font-mono font-bold text-wiz-accent tracking-wider uppercase">Wiz</span>
          {!done && <span className="text-[11px] text-wiz-dim font-mono">typing...</span>}
        </div>
        <div className="text-[14px] leading-relaxed text-wiz-text-secondary font-body whitespace-pre-wrap">
          {text}
          {!done && <span className="inline-block w-[2px] h-[12px] bg-wiz-accent ml-0.5 align-text-bottom animate-pulse-soft" />}
        </div>

        {msg.chart && done && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-3 rounded-xl border border-wiz-border/40 bg-wiz-surface/40 overflow-hidden"
          >
            <ChartCard
              spec={msg.chart}
              chartData={msg.chart.chartData}
              stackKeys={msg.chart.stackKeys}
              title={msg.chart.query || msg.chart.title}
              subtitle={`${msg.chart.x || ''} x ${msg.chart.y || ''}`}
              variant="ghost"
              height={200}
            />
          </motion.div>
        )}

        {msg.actions?.length > 0 && done && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="mt-3 flex flex-wrap gap-1.5"
          >
            {msg.actions.map((a, i) => {
              const Icon = ACTION_ICON[a.type] || ArrowRight;
              return (
                <button
                  key={i}
                  onClick={() => onAction(a)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-wiz-card/70 border border-wiz-border/40 text-[13px] text-wiz-text-secondary hover:text-wiz-accent-light hover:border-wiz-accent/30 hover:bg-wiz-accent/5 transition-all font-body btn-press"
                >
                  <Icon size={13} />
                  {ACTION_LABEL(a)}
                </button>
              );
            })}
          </motion.div>
        )}
      </div>
    </div>
  );
}

function UserBubble({ msg }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] px-4 py-2.5 rounded-2xl rounded-tr-md bg-wiz-accent/15 border border-wiz-accent/25 text-[14px] text-wiz-text font-body leading-relaxed whitespace-pre-wrap">
        {msg.content}
      </div>
    </div>
  );
}

function deriveStarters(analysis) {
  const cols = analysis?.columns || [];
  if (!cols.length) {
    return [
      'What can you do?',
      'How do I upload a dataset?',
      'Which file types do you support?',
    ];
  }
  const num = cols.filter(c => c.type === 'numeric').map(c => c.name);
  const cat = cols.filter(c => c.type === 'categorical').map(c => c.name);
  const tim = cols.filter(c => c.type === 'temporal').map(c => c.name);
  const out = [];
  if (num[0] && cat[0]) out.push(`Show me ${num[0]} by ${cat[0]}`);
  if (num[0] && tim[0]) out.push(`Trend of ${num[0]} over ${tim[0]}`);
  if (num.length >= 2) out.push(`Scatter of ${num[0]} vs ${num[1]}`);
  if (cat.length >= 2 && num[0]) out.push(`Heatmap of ${num[0]} by ${cat[0]} and ${cat[1]}`);
  if (num[0]) out.push(`Histogram of ${num[0]}`);
  out.push('What issues does my data have?');
  out.push('Run Auto-Clean on my data');
  out.push('Suggest the best charts for my data');
  return out.slice(0, 6);
}

export default function WizChat({ isOpen, setIsOpen, dataset, analysis, onReset }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [recentCharts, setRecentCharts] = useState([]);
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'builder'
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  useEffect(() => {
    if (isOpen) setTimeout(() => inputRef.current?.focus(), 300);
  }, [isOpen]);

  // Greeting + auto-guide after upload
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length > 0) return prev;
      if (dataset) {
        const cols = analysis?.columns || [];
        const numCount = cols.filter(c => c.type === 'numeric').length;
        const catCount = cols.filter(c => c.type === 'categorical').length;
        const quality = analysis?.summary?.qualityScore || 0;

        let greeting = `${dataset.fileName} is loaded — ${dataset.rowCount?.toLocaleString() || 0} rows x ${dataset.columnCount || 0} columns.`;
        greeting += `\n\nI found ${numCount} numeric and ${catCount} categorical columns.`;
        if (quality < 90) {
          greeting += ` Data quality is ${quality}% — I'd recommend running a cleaning pass first.`;
        } else {
          greeting += ` Data quality looks great at ${quality}%.`;
        }
        greeting += '\n\nYou can:\n- Ask me for any chart in plain English\n- Use the Chart Builder tab to drag-and-drop fields\n- Ask me to clean or analyze your data\n\nWhat would you like to explore?';

        return [{ id: 'greet', role: 'assistant', content: greeting, actions: quality < 90 ? [{ type: 'navigate', to: '/cleaning', label: 'Review data quality' }] : [] }];
      }
      return [{ id: 'greet', role: 'assistant', content: 'Upload a CSV, Excel, or JSON file to get started. I\'ll analyze it and guide you through visualization and cleaning.\n\nI\'m your AI data assistant — the entire workflow runs through me.', actions: [] }];
    });
  }, [dataset?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, setIsOpen]);

  const runAction = async (a) => {
    if (a.type === 'navigate' && a.to) { router.push(a.to); return; }
    if (a.type === 'reset') { onReset?.(); return; }
    if (a.type === 'auto_clean') {
      if (!dataset?.id) return;
      const tid = toast.loading('Running Auto-Clean...');
      try {
        await api.autoClean(dataset.id);
        toast.success('Auto-Clean complete', { id: tid });
        router.push('/cleaning');
      } catch {
        toast.error('Auto-Clean failed', { id: tid });
      }
      return;
    }
    if (a.type === 'download' && a.url) { window.open(a.url, '_blank'); return; }
    if (a.type === 'chart') { router.push('/dashboard'); return; }
  };

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    setInput('');
    // Switch to chat tab when sending a message
    setActiveTab('chat');
    const userMsg = { id: Date.now(), role: 'user', content };
    const history = messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => ({ role: m.role, content: m.content }));
    setMessages(prev => [...prev, userMsg]);
    setBusy(true);
    try {
      const reply = await think({
        message: content,
        history,
        ctx: { dataset, analysis, pathname, recentCharts },
      });
      const asst = {
        id: Date.now() + 1,
        role: 'assistant',
        content: reply.text,
        actions: reply.actions || [],
        chart: reply.chart,
      };
      setMessages(prev => [...prev, asst]);

      if (reply.chart) {
        setRecentCharts(prev => [
          ...prev,
          { type: reply.chart.type, x: reply.chart.x, y: reply.chart.y, query: content },
        ].slice(-10));
      }

      for (const a of (reply.actions || [])) {
        if (a.type === 'navigate') {
          await runAction(a);
        }
      }
    } catch (e) {
      setMessages(prev => [...prev, {
        id: Date.now() + 2,
        role: 'assistant',
        content: `Chat error: ${e.message || 'unknown'}. Is GROQ_API_KEY set on the server?`,
        actions: [],
      }]);
    } finally {
      setBusy(false);
    }
  };

  // Handle chart generation from FieldBuilder
  const handleBuilderChart = useCallback(async (spec) => {
    setActiveTab('chat');
    const queryLabel = `${spec.type.replace('_', ' ')}: ${spec.title || `${spec.x || ''} vs ${spec.y || ''}`}`;

    // Add a user-like message showing what was built
    setMessages(prev => [...prev, {
      id: Date.now(),
      role: 'user',
      content: `[Chart Builder] Generate: ${queryLabel}`,
    }]);

    setBusy(true);
    try {
      // Try to get chart data via the API if we have a dataset
      if (dataset?.id) {
        const dataResp = await api.getDatasetData(dataset.id, 1, 5000);
        const rawData = dataResp?.data || [];
        const columns = analysis?.columns || [];
        const chartData = generateChartData(spec, rawData, columns);
        const stackKeys = chartData?._stackKeys;

        const chart = {
          ...spec,
          chartData: Array.isArray(chartData) ? chartData : [],
          stackKeys,
          query: queryLabel,
        };

        // Get a narrative from the AI
        const reply = await think({
          message: `I just built a ${spec.type} chart showing ${spec.title || queryLabel}. Give me a brief insight about what this visualization reveals. Keep it to 1-2 sentences.`,
          history: [],
          ctx: { dataset, analysis, pathname, recentCharts },
        });

        setMessages(prev => [...prev, {
          id: Date.now() + 1,
          role: 'assistant',
          content: reply.text || `Here's your ${spec.type.replace('_', ' ')} chart. ${spec.reason || ''}`,
          actions: [],
          chart,
        }]);

        setRecentCharts(prev => [...prev, { type: spec.type, x: spec.x, y: spec.y, query: queryLabel }].slice(-10));
      }
    } catch (e) {
      setMessages(prev => [...prev, {
        id: Date.now() + 2,
        role: 'assistant',
        content: `Could not generate chart: ${e.message || 'unknown error'}. Try asking in natural language instead.`,
        actions: [],
      }]);
    } finally {
      setBusy(false);
    }
  }, [dataset, analysis, pathname, recentCharts]);

  const starterPrompts = useMemo(() => deriveStarters(analysis), [analysis]);

  if (!isOpen) return null;

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: '50%', opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 32 }}
      className="h-full flex flex-col border-l border-wiz-border/50 bg-wiz-bg/95 backdrop-blur-xl relative shrink-0"
      style={{ overflowX: 'clip' }}
    >
      {/* Header with tabs */}
      <div className="px-4 py-3 border-b border-wiz-border/40 shrink-0">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-wiz-accent to-wiz-emerald flex items-center justify-center shadow-lg shadow-wiz-accent/30">
              <Sparkles size={14} className="text-white" />
            </div>
            <div>
              <h3 className="text-[15px] font-extrabold font-display text-wiz-text leading-tight">WIZ AI</h3>
              <div className="flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-wiz-emerald animate-pulse-soft" />
                <p className="text-[10px] font-mono text-wiz-muted tracking-wider uppercase">
                  {dataset ? 'grounded in your data' : 'no dataset loaded'}
                </p>
              </div>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="p-1.5 rounded-lg text-wiz-muted hover:text-wiz-text hover:bg-wiz-card/60 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-wiz-surface/60 border border-wiz-border/30">
          <button
            onClick={() => setActiveTab('chat')}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-all ${
              activeTab === 'chat'
                ? 'bg-wiz-accent/15 text-wiz-accent-light border border-wiz-accent/25'
                : 'text-wiz-muted hover:text-wiz-text-secondary border border-transparent'
            }`}
          >
            <MessageSquare size={13} />
            Chat
          </button>
          <button
            onClick={() => setActiveTab('builder')}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-all ${
              activeTab === 'builder'
                ? 'bg-wiz-accent/15 text-wiz-accent-light border border-wiz-accent/25'
                : 'text-wiz-muted hover:text-wiz-text-secondary border border-transparent'
            }`}
          >
            <Layers size={13} />
            Chart Builder
          </button>
        </div>
      </div>

      {/* Tab content */}
      {activeTab === 'chat' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-5 min-h-0">
            {messages.map(m =>
              m.role === 'user'
                ? <UserBubble key={m.id} msg={m} />
                : <AssistantBubble key={m.id} msg={m} onAction={runAction} />
            )}
            {busy && (
              <div className="flex gap-3">
                <Avatar />
                <div className="flex items-center gap-1 pt-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-wiz-accent/70 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-wiz-accent/70 animate-bounce" style={{ animationDelay: '120ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-wiz-accent/70 animate-bounce" style={{ animationDelay: '240ms' }} />
                </div>
              </div>
            )}
          </div>

          {/* Starter prompts */}
          {!busy && starterPrompts.length > 0 && (
            <div className="px-4 pb-2 shrink-0 border-t border-wiz-border/30 pt-2">
              <p className="text-[11px] font-mono text-wiz-dim uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Zap size={12} className="text-wiz-amber" aria-hidden="true" />
                {messages.length <= 1 ? 'Try asking' : 'Quick prompts'}
              </p>
              <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin">
                {starterPrompts.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => send(s)}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-wiz-card/60 border border-wiz-border/40 text-[12px] text-wiz-muted hover:text-wiz-accent-light hover:border-wiz-accent/30 transition-all font-body btn-press whitespace-nowrap"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <div className="px-4 py-3 border-t border-wiz-border/40 shrink-0">
            <div className={`flex items-center gap-2 px-3 py-1 rounded-2xl border-2 transition-all ${busy ? 'border-wiz-accent/40 glow-sm' : 'border-wiz-border/50 focus-within:border-wiz-accent/40 focus-within:glow-sm'} bg-wiz-bg/60`}>
              <input
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && send()}
                placeholder={dataset ? 'Ask anything about your data...' : 'Ask WIZ anything...'}
                disabled={busy}
                className="flex-1 bg-transparent border-none outline-none text-[14px] text-wiz-text placeholder:text-wiz-faint py-2.5 font-body"
              />
              <motion.button
                onClick={() => send()}
                disabled={busy || !input.trim()}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 ${input.trim() && !busy ? 'bg-gradient-to-br from-wiz-accent-deep to-wiz-accent text-white shadow-lg shadow-wiz-accent/30' : 'bg-wiz-card text-wiz-dim cursor-not-allowed'}`}
              >
                <Send size={15} />
              </motion.button>
            </div>
          </div>
        </div>
      ) : (
        /* Builder tab */
        <FieldBuilder
          analysis={analysis}
          dataset={dataset}
          onGenerateChart={handleBuilderChart}
        />
      )}
    </motion.aside>
  );
}

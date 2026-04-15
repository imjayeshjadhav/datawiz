'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePathname, useRouter } from 'next/navigation';
import {
  Sparkles, Send, X, PanelRightClose, PanelRightOpen, ArrowRight,
  Compass, Wand2, Wrench, Download, RotateCcw, BarChart3, Zap,
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as api from '@/lib/api';
import { think } from '@/lib/chatBrain';
import ChartCard from './ChartCard';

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

// Typewriter for assistant messages.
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
  if (a.type === 'chart') return 'Pin to Prompt-to-Viz';
  return a.type;
};

function AssistantBubble({ msg, onAction }) {
  const [text, done] = useTypewriter(msg.content);
  return (
    <div className="flex gap-3 group">
      <Avatar />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="text-[10px] font-mono font-bold text-wiz-accent tracking-wider uppercase">Wiz</span>
          {!done && <span className="text-[9px] text-wiz-dim font-mono">typing…</span>}
        </div>
        <div className="text-[13px] leading-relaxed text-wiz-text-secondary font-body whitespace-pre-wrap">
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
              subtitle={`${msg.chart.x || ''} × ${msg.chart.y || ''}`}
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-wiz-card/70 border border-wiz-border/40 text-[11px] text-wiz-text-secondary hover:text-wiz-accent-light hover:border-wiz-accent/30 hover:bg-wiz-accent/5 transition-all font-body btn-press"
                >
                  <Icon size={11} />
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
      <div className="max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-tr-md bg-wiz-accent/15 border border-wiz-accent/25 text-[13px] text-wiz-text font-body leading-relaxed whitespace-pre-wrap">
        {msg.content}
      </div>
    </div>
  );
}

// Starter prompts are derived from the user's actual columns — not hardcoded.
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
  out.push('Run Auto-Clean on my data');
  out.push('Which columns have the most missing values?');
  return out.slice(0, 6);
}

export default function WizChat({ isOpen, setIsOpen, dataset, analysis, onReset }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [recentCharts, setRecentCharts] = useState([]);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const router = useRouter();
  const pathname = usePathname();

  // Auto-scroll to newest message.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  // Focus input when opened.
  useEffect(() => {
    if (isOpen) setTimeout(() => inputRef.current?.focus(), 300);
  }, [isOpen]);

  // Dynamic greeting: ask Groq for the opening line so even the first message
  // is grounded in the user's live dataset.
  useEffect(() => {
    if (!isOpen || messages.length > 0 || busy) return;
    let cancelled = false;
    (async () => {
      setBusy(true);
      try {
        const reply = await think({
          message: dataset
            ? 'Greet me in one sentence and suggest what I could explore in my dataset right now. Do not call any tools.'
            : 'Greet me in one sentence and tell me how to get started with DataWiz. Do not call any tools.',
          history: [],
          ctx: { dataset, analysis, pathname, recentCharts },
        });
        if (cancelled) return;
        setMessages([{
          id: 'greet',
          role: 'assistant',
          content: reply.text,
          actions: reply.actions || [],
          chart: reply.chart,
        }]);
      } catch {
        if (cancelled) return;
        setMessages([{
          id: 'greet',
          role: 'assistant',
          content: dataset
            ? `Ready when you are — ask anything about ${dataset.fileName}.`
            : 'Ready when you are — upload a dataset to get started.',
          actions: [],
        }]);
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, dataset]); // eslint-disable-line react-hooks/exhaustive-deps

  const runAction = async (a) => {
    if (a.type === 'navigate' && a.to) {
      router.push(a.to);
      return;
    }
    if (a.type === 'reset') {
      onReset?.();
      return;
    }
    if (a.type === 'auto_clean') {
      if (!dataset?.id) return;
      const tid = toast.loading('Running Auto-Clean…');
      try {
        await api.autoClean(dataset.id);
        toast.success('Auto-Clean complete', { id: tid });
        router.push('/cleaning');
      } catch {
        toast.error('Auto-Clean failed', { id: tid });
      }
      return;
    }
    if (a.type === 'download' && a.url) {
      window.open(a.url, '_blank');
      return;
    }
    if (a.type === 'chart' && a.spec) {
      // Stash for /nlp page pickup and emit an event for any listener.
      try {
        const pending = JSON.parse(sessionStorage.getItem('wiz_pending_charts') || '[]');
        pending.unshift(a.spec);
        sessionStorage.setItem('wiz_pending_charts', JSON.stringify(pending.slice(0, 20)));
        window.dispatchEvent(new CustomEvent('wiz:pending-chart', { detail: a.spec }));
      } catch {}
      return;
    }
  };

  // Labels shown on chip buttons for server-emitted actions.
  const labelFor = (a) => {
    if (a.label) return a.label;
    if (a.type === 'navigate') return `Open ${a.to}`;
    if (a.type === 'auto_clean') return 'Run Auto-Clean';
    if (a.type === 'download') return 'Download CSV';
    if (a.type === 'reset') return 'Reset dataset';
    if (a.type === 'chart') return 'Pin to Prompt-to-Viz';
    return a.type;
  };

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    setInput('');
    const userMsg = { id: Date.now(), role: 'user', content };
    // Build the history we send to Groq from the existing messages.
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

      // Auto-execute server-decided actions that the user shouldn't have
      // to click (navigation, cleaning, reset). Chart actions are left as
      // optional chips so the user can pin them to /nlp if they want.
      for (const a of (reply.actions || [])) {
        if (a.type === 'navigate' || a.type === 'auto_clean' || a.type === 'reset') {
          // eslint-disable-next-line no-await-in-loop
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

  const starterPrompts = useMemo(() => deriveStarters(analysis), [analysis]);

  return (
    <>
      {/* Toggle handle — always visible, pinned to right edge */}
      <motion.button
        onClick={() => setIsOpen(v => !v)}
        className="fixed top-1/2 -translate-y-1/2 right-0 z-40 h-24 w-8 rounded-l-2xl bg-gradient-to-b from-wiz-accent-deep to-wiz-accent text-white shadow-xl shadow-wiz-accent/30 flex items-center justify-center border-l border-t border-b border-wiz-accent/40 hover:w-9 transition-all"
        whileTap={{ scale: 0.95 }}
        animate={{ x: isOpen ? 0 : 0 }}
      >
        {isOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.aside
            key="wizchat"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 260, damping: 32 }}
            className="fixed top-0 right-0 h-screen w-full sm:w-[440px] z-30 flex flex-col glass border-l border-wiz-border/50 shadow-2xl shadow-black/50"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-wiz-border/40 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-wiz-accent to-wiz-emerald flex items-center justify-center shadow-lg shadow-wiz-accent/30">
                  <Sparkles size={16} className="text-white" />
                </div>
                <div>
                  <h3 className="text-[14px] font-extrabold font-display text-wiz-text leading-tight">WIZ AI</h3>
                  <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-wiz-emerald animate-pulse-soft" />
                    <p className="text-[9px] font-mono text-wiz-muted tracking-wider uppercase">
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

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-5 space-y-5 min-h-0">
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
            {messages.length <= 1 && !busy && (
              <div className="px-5 pb-3 shrink-0">
                <p className="text-[9px] font-mono text-wiz-dim uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Zap size={9} className="text-wiz-amber" />
                  Try asking
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {starterPrompts.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => send(s)}
                      className="px-2.5 py-1.5 rounded-lg bg-wiz-card/60 border border-wiz-border/40 text-[11px] text-wiz-muted hover:text-wiz-accent-light hover:border-wiz-accent/30 transition-all font-body btn-press"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Input */}
            <div className="px-5 py-4 border-t border-wiz-border/40 shrink-0">
              <div className={`flex items-center gap-2 px-3 py-1 rounded-2xl border-2 transition-all ${busy ? 'border-wiz-accent/40 glow-sm' : 'border-wiz-border/50 focus-within:border-wiz-accent/40 focus-within:glow-sm'} bg-wiz-bg/60`}>
                <input
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && send()}
                  placeholder={dataset ? 'Ask anything about your data…' : 'Ask WIZ anything…'}
                  disabled={busy}
                  className="flex-1 bg-transparent border-none outline-none text-[13px] text-wiz-text placeholder:text-wiz-faint py-2.5 font-body"
                />
                <motion.button
                  onClick={() => send()}
                  disabled={busy || !input.trim()}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 ${input.trim() && !busy ? 'bg-gradient-to-br from-wiz-accent-deep to-wiz-accent text-white shadow-lg shadow-wiz-accent/30' : 'bg-wiz-card text-wiz-dim cursor-not-allowed'}`}
                >
                  <Send size={14} />
                </motion.button>
              </div>
              <p className="text-[9px] text-wiz-dim font-mono mt-2 text-center tracking-wider uppercase">
                Grounded in your live dataset · Actions run on the page
              </p>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}

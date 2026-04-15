'use client';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, MessageCircle } from 'lucide-react';

// Context-aware messages for each page
const pageMessages = {
  upload: [
    "Hey there! I'm Wiz 👋 Drop a CSV, JSON, or Excel file to get started!",
    "I'll analyze your data instantly — detecting types, patterns, and quality issues.",
    "Tip: Try datasets with numeric + categorical columns for the best chart recommendations!",
  ],
  analysis: [
    "Here's your data profile! Click any column card to see detailed statistics.",
    "I've detected column types automatically — numeric, categorical, and time-series.",
    "Check the correlations table below — strong correlations make great scatter plots!",
  ],
  dashboard: [
    "I picked the best chart for each data pattern — just like Tableau's 'Show Me'!",
    "Each chart has an insight box 💡 explaining what to look for in the visualization.",
    "We support 15+ chart types including heatmaps, radar charts, and treemaps!",
  ],
  cleaning: [
    "Let me help clean your data! I've detected quality issues automatically.",
    "Try the ✨ Auto-Clean button — it fixes common issues in one click!",
    "After cleaning, download your structured dataset as a CSV file.",
  ],
  nlp: [
    "Type what you want to see in plain English — I'll figure out the rest!",
    "Try: 'heatmap of sales by region and product' or 'box plot of price by category'",
    "I understand chart types, column names, aggregations, and groupings!",
  ],
};

// SVG mascot - curly brown hair, brown skin, glasses
function WizMascot({ isWaving, isTalking }) {
  return (
    <svg viewBox="0 0 120 120" width="56" height="56" className="drop-shadow-lg">
      {/* Body */}
      <ellipse cx="60" cy="108" rx="22" ry="10" fill="#818CF8" opacity="0.9"/>
      <rect x="45" y="82" width="30" height="28" rx="8" fill="#818CF8"/>
      {/* Neck */}
      <rect x="54" y="76" width="12" height="12" rx="3" fill="#8B6914"/>
      {/* Head */}
      <ellipse cx="60" cy="52" rx="28" ry="30" fill="#A0782C"/>
      {/* Curly hair */}
      <g fill="#3D2B1F">
        <circle cx="35" cy="32" r="10"/>
        <circle cx="48" cy="22" r="11"/>
        <circle cx="62" cy="19" r="12"/>
        <circle cx="76" cy="22" r="11"/>
        <circle cx="87" cy="32" r="10"/>
        <circle cx="33" cy="44" r="8"/>
        <circle cx="89" cy="44" r="8"/>
        <circle cx="40" cy="25" r="8"/>
        <circle cx="82" cy="25" r="8"/>
        <circle cx="55" cy="17" r="7"/>
        <circle cx="68" cy="17" r="7"/>
        <circle cx="36" cy="38" r="7"/>
        <circle cx="86" cy="38" r="7"/>
      </g>
      {/* Ears */}
      <ellipse cx="32" cy="55" rx="5" ry="7" fill="#A0782C"/>
      <ellipse cx="88" cy="55" rx="5" ry="7" fill="#A0782C"/>
      {/* Eyes (white) */}
      <ellipse cx="48" cy="52" rx="8" ry="8.5" fill="white"/>
      <ellipse cx="72" cy="52" rx="8" ry="8.5" fill="white"/>
      {/* Pupils */}
      <circle cx={isTalking ? 49 : 48} cy="53" r="4.5" fill="#1E1B4B"/>
      <circle cx={isTalking ? 73 : 72} cy="53" r="4.5" fill="#1E1B4B"/>
      {/* Eye shine */}
      <circle cx="46" cy="50" r="1.8" fill="white"/>
      <circle cx="70" cy="50" r="1.8" fill="white"/>
      {/* Glasses */}
      <g fill="none" stroke="#334155" strokeWidth="2.2">
        <rect x="37" y="44" width="22" height="18" rx="9"/>
        <rect x="61" y="44" width="22" height="18" rx="9"/>
        <line x1="59" y1="52" x2="61" y2="52"/>
        <line x1="37" y1="52" x2="32" y2="50"/>
        <line x1="83" y1="52" x2="88" y2="50"/>
      </g>
      {/* Nose */}
      <ellipse cx="60" cy="60" rx="3" ry="2.5" fill="#8B6914" opacity="0.6"/>
      {/* Mouth */}
      {isTalking ? (
        <ellipse cx="60" cy="68" rx="6" ry="4" fill="#7C3AED" opacity="0.7"/>
      ) : (
        <path d="M52 67 Q60 74 68 67" fill="none" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round"/>
      )}
      {/* Blush */}
      <circle cx="40" cy="63" r="5" fill="#FF9F9F" opacity="0.25"/>
      <circle cx="80" cy="63" r="5" fill="#FF9F9F" opacity="0.25"/>
      {/* Waving hand */}
      {isWaving && (
        <g className="animate-wiggle" style={{transformOrigin:'95px 90px'}}>
          <circle cx="100" cy="82" r="6" fill="#A0782C"/>
          <rect x="94" y="82" width="12" height="3" rx="1.5" fill="#A0782C" transform="rotate(-30 100 84)"/>
        </g>
      )}
    </svg>
  );
}

export default function AIAssistant({ currentPage }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [currentMsg, setCurrentMsg] = useState(0);
  const [displayedText, setDisplayedText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [hasGreeted, setHasGreeted] = useState(false);
  const timeoutRef = useRef(null);

  const messages = pageMessages[currentPage] || pageMessages.upload;

  // Auto-open on first visit
  useEffect(() => {
    if (!hasGreeted) {
      const t = setTimeout(() => { setIsOpen(true); setHasGreeted(true); }, 1500);
      return () => clearTimeout(t);
    }
  }, [hasGreeted]);

  // Reset message index on page change
  useEffect(() => {
    setCurrentMsg(0);
  }, [currentPage]);

  // Typing effect
  useEffect(() => {
    if (!isOpen) return;
    const msg = messages[currentMsg] || messages[0];
    setIsTyping(true);
    setDisplayedText('');
    let i = 0;
    const interval = setInterval(() => {
      if (i <= msg.length) {
        setDisplayedText(msg.slice(0, i));
        i++;
      } else {
        clearInterval(interval);
        setIsTyping(false);
      }
    }, 25);
    return () => clearInterval(interval);
  }, [isOpen, currentMsg, currentPage]);

  // Auto-cycle messages
  useEffect(() => {
    if (!isOpen || isTyping) return;
    timeoutRef.current = setTimeout(() => {
      setCurrentMsg(prev => (prev + 1) % messages.length);
    }, 5000);
    return () => clearTimeout(timeoutRef.current);
  }, [isOpen, isTyping, currentMsg, messages.length]);

  const nextMessage = () => {
    clearTimeout(timeoutRef.current);
    setCurrentMsg(prev => (prev + 1) % messages.length);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
      {/* Speech Bubble */}
      <AnimatePresence>
        {isOpen && !isMinimized && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.85 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="glass rounded-2xl p-4 max-w-[280px] shadow-2xl shadow-black/40 relative"
          >
            {/* Close & minimize */}
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono text-wiz-accent font-bold tracking-wider uppercase">Wiz Assistant</span>
              <div className="flex gap-1">
                <button onClick={() => setIsMinimized(true)} className="p-0.5 rounded hover:bg-wiz-faint/30 text-wiz-dim hover:text-wiz-muted transition-colors text-xs">—</button>
                <button onClick={() => setIsOpen(false)} className="p-0.5 rounded hover:bg-wiz-faint/30 text-wiz-dim hover:text-wiz-muted transition-colors"><X size={12}/></button>
              </div>
            </div>

            {/* Message */}
            <p className="text-[13px] text-wiz-text-secondary leading-relaxed font-body min-h-[48px]">
              {displayedText}
              {isTyping && <span className="inline-block w-[2px] h-[14px] bg-wiz-accent ml-0.5 animate-pulse-soft align-text-bottom"/>}
            </p>

            {/* Navigation dots */}
            <div className="flex items-center justify-between mt-3">
              <div className="flex gap-1.5">
                {messages.map((_, i) => (
                  <button key={i} onClick={() => { clearTimeout(timeoutRef.current); setCurrentMsg(i); }}
                    className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${i === currentMsg ? 'bg-wiz-accent w-4' : 'bg-wiz-faint hover:bg-wiz-dim'}`}/>
                ))}
              </div>
              <button onClick={nextMessage} className="text-[10px] text-wiz-accent font-semibold hover:text-wiz-accent-light transition-colors">
                Next tip →
              </button>
            </div>

            {/* Bubble tail */}
            <div className="absolute -bottom-2 right-8 w-4 h-4 rotate-45 glass" style={{borderTop:'none',borderLeft:'none'}}/>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mascot Button */}
      <motion.button
        onClick={() => { if (isMinimized) { setIsMinimized(false); setIsOpen(true); } else setIsOpen(!isOpen); }}
        className="relative group"
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.95 }}
        animate={!isOpen ? { y: [0, -6, 0] } : {}}
        transition={!isOpen ? { duration: 3, repeat: Infinity, ease: 'easeInOut' } : {}}
      >
        {/* Glow ring */}
        <div className={`absolute inset-0 rounded-full transition-all duration-500 ${isOpen ? 'bg-wiz-accent/20 scale-125 blur-md' : 'bg-wiz-accent/10 scale-110 blur-sm group-hover:bg-wiz-accent/25 group-hover:scale-130'}`}/>

        {/* Badge for minimized */}
        {isMinimized && (
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-wiz-rose flex items-center justify-center z-10">
            <MessageCircle size={8} className="text-white"/>
          </motion.div>
        )}

        {/* Mascot container */}
        <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-wiz-accent-deep/20 to-wiz-emerald-deep/10 border-2 border-wiz-accent/30 flex items-center justify-center overflow-hidden group-hover:border-wiz-accent/50 transition-all shadow-lg shadow-wiz-accent-deep/20">
          <WizMascot isWaving={!isOpen} isTalking={isOpen && isTyping} />
        </div>
      </motion.button>
    </div>
  );
}

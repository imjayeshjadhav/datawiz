'use client';
import { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Toaster } from 'react-hot-toast';
import toast from 'react-hot-toast';
import Header from '@/components/Header';
import WizChat from '@/components/WizChat';
import * as api from '@/lib/api';

const DatasetContext = createContext(null);

export function useDataset() {
  const ctx = useContext(DatasetContext);
  if (!ctx) throw new Error('useDataset must be used within Providers');
  return ctx;
}

export default function Providers({ children }) {
  const [dataset, setDataset] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  // Persist chat open state
  useEffect(() => {
    const saved = typeof window !== 'undefined' && localStorage.getItem('wiz_chat_open');
    if (saved === '1') setChatOpen(true);
  }, []);
  useEffect(() => {
    if (typeof window !== 'undefined') localStorage.setItem('wiz_chat_open', chatOpen ? '1' : '0');
  }, [chatOpen]);

  // Auto-open chat after dataset loads
  useEffect(() => {
    if (dataset?.id && !chatOpen) setChatOpen(true);
  }, [dataset?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUpload = useCallback(
    async (file) => {
      setLoading(true);
      try {
        const r = await api.uploadFile(file);
        setDataset({
          id: r.datasetId,
          fileName: r.fileName,
          fileSize: r.fileSize,
          rowCount: r.rowCount,
          columnCount: r.columnCount,
        });
        setAnalysis(r.analysis);
        toast.success(`Loaded ${r.rowCount.toLocaleString()} rows x ${r.columnCount} columns`);
        router.push('/analysis');
      } catch (err) {
        toast.error(err.response?.data?.error || 'Upload failed');
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  const loadDataset = useCallback(
    async (id) => {
      setLoading(true);
      try {
        const r = await api.loadDataset(id);
        setDataset({
          id: r.datasetId,
          fileName: r.fileName,
          fileSize: r.fileSize,
          rowCount: r.rowCount,
          columnCount: r.columnCount,
        });
        setAnalysis(r.analysis);
        toast.success(`Loaded ${r.fileName}`);
        router.push('/analysis');
      } catch (err) {
        toast.error(err.response?.data?.error || 'Failed to load dataset');
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  const handleReset = useCallback(() => {
    if (dataset?.id) api.deleteDataset(dataset.id).catch(() => {});
    setDataset(null);
    setAnalysis(null);
    router.push('/');
  }, [dataset, router]);

  const updateAnalysis = useCallback((a) => {
    setAnalysis(a);
    if (a?.summary) {
      setDataset((p) => (p ? { ...p, rowCount: a.summary.rows, columnCount: a.summary.columns } : p));
    }
  }, []);

  const activeTab = (pathname || '/').replace(/^\//, '').split('/')[0] || 'upload';

  return (
    <DatasetContext.Provider
      value={{ dataset, analysis, loading, handleUpload, handleReset, updateAnalysis, loadDataset, chatOpen, setChatOpen }}
    >
      <div className="mesh-bg noise h-screen flex flex-col relative overflow-hidden">
        <Header dataset={dataset} activeTab={activeTab} onReset={handleReset} chatOpen={chatOpen} setChatOpen={setChatOpen} />

        <AnimatePresence>
          {loading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-wiz-bg/90 backdrop-blur-md"
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                className="w-14 h-14 rounded-full border-3 border-wiz-faint border-t-wiz-accent mb-5"
                style={{ borderWidth: 3 }}
              />
              <motion.p
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-wiz-accent-light font-display text-base font-semibold"
              >
                Analyzing your data...
              </motion.p>
              <motion.p
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.4 }}
                className="text-wiz-muted text-xs mt-2 font-body"
              >
                Detecting types - Computing stats - Finding patterns
              </motion.p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 50/50 split layout: main content left, chat right */}
        <div className="flex-1 flex min-h-0 relative z-10">
          <main
            className="h-full overflow-y-auto transition-all duration-300 ease-out"
            style={{ width: chatOpen ? '50%' : '100%' }}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>

          <WizChat
            isOpen={chatOpen}
            setIsOpen={setChatOpen}
            dataset={dataset}
            analysis={analysis}
            onReset={handleReset}
            currentPage={pathname}
          />
        </div>
      </div>

      <Toaster
        position="bottom-left"
        toastOptions={{
          style: {
            background: '#111827',
            color: '#F1F5F9',
            border: '1px solid #1E293B',
            borderRadius: '14px',
            fontFamily: '"DM Sans"',
            fontSize: '13px',
            padding: '12px 16px',
            boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
          },
          success: { iconTheme: { primary: '#34D399', secondary: '#111827' } },
          error: { iconTheme: { primary: '#FB7185', secondary: '#111827' } },
        }}
      />
    </DatasetContext.Provider>
  );
}

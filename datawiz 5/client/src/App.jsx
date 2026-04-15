import { useState, useCallback } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import Header from './components/Header';
import AIAssistant from './components/AIAssistant';
import UploadPage from './pages/UploadPage';
import AnalysisPage from './pages/AnalysisPage';
import DashboardPage from './pages/DashboardPage';
import NLPPage from './pages/NLPPage';
import CleaningPage from './pages/CleaningPage';
import * as api from './utils/api';

export default function App() {
  const [dataset, setDataset] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleUpload = useCallback(async (file) => {
    setLoading(true);
    try {
      const r = await api.uploadFile(file);
      setDataset({ id: r.datasetId, fileName: r.fileName, fileSize: r.fileSize, rowCount: r.rowCount, columnCount: r.columnCount });
      setAnalysis(r.analysis);
      toast.success(`Loaded ${r.rowCount.toLocaleString()} rows × ${r.columnCount} columns`);
      navigate('/analysis');
    } catch (err) { toast.error(err.response?.data?.error || 'Upload failed'); }
    finally { setLoading(false); }
  }, [navigate]);

  const handleReset = useCallback(() => {
    if (dataset?.id) api.deleteDataset(dataset.id).catch(() => {});
    setDataset(null); setAnalysis(null); navigate('/');
  }, [dataset, navigate]);

  const updateAnalysis = useCallback((a) => {
    setAnalysis(a);
    if (a?.summary) setDataset(p => p ? { ...p, rowCount: a.summary.rows, columnCount: a.summary.columns } : p);
  }, []);

  const activeTab = location.pathname.replace('/', '') || 'upload';

  return (
    <div className="mesh-bg noise min-h-screen flex flex-col relative">
      <Header dataset={dataset} activeTab={activeTab} onTabChange={(t) => navigate(t === 'upload' ? '/' : `/${t}`)} onReset={handleReset} />

      {/* Loading overlay */}
      <AnimatePresence>
        {loading && (
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-wiz-bg/90 backdrop-blur-md">
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} className="w-14 h-14 rounded-full border-3 border-wiz-faint border-t-wiz-accent mb-5" style={{ borderWidth: 3 }}/>
            <motion.p initial={{y:10,opacity:0}} animate={{y:0,opacity:1}} transition={{delay:0.2}} className="text-wiz-accent-light font-display text-base font-semibold">Analyzing your data...</motion.p>
            <motion.p initial={{y:10,opacity:0}} animate={{y:0,opacity:1}} transition={{delay:0.4}} className="text-wiz-muted text-xs mt-2 font-body">Detecting types · Computing stats · Finding patterns</motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto relative z-10">
        <AnimatePresence mode="wait">
          <motion.div key={location.pathname}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
            <Routes>
              <Route path="/" element={<UploadPage onUpload={handleUpload} loading={loading} />} />
              <Route path="/analysis" element={<AnalysisPage dataset={dataset} analysis={analysis} />} />
              <Route path="/dashboard" element={<DashboardPage dataset={dataset} analysis={analysis} />} />
              <Route path="/cleaning" element={<CleaningPage dataset={dataset} analysis={analysis} onAnalysisUpdate={updateAnalysis} />} />
              <Route path="/nlp" element={<NLPPage dataset={dataset} analysis={analysis} />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>

      {/* AI Assistant - always visible */}
      <AIAssistant currentPage={activeTab} />
    </div>
  );
}

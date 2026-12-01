import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ToastContainer } from './components/Toast';
import { ExitConfirmModal } from './components/ExitConfirmModal';
import { RouteSeo } from './utils/seo';
import { useThemeStore } from './store/useThemeStore';
import Home from './features/Home';

const FileUpload = lazy(() => import('./features/FileUpload'));
const FilePreview = lazy(() => import('./features/FilePreview'));
const NoteLobby = lazy(() => import('./features/NoteLobby'));
const Notepad = lazy(() => import('./features/Notepad'));
const ScreenShare = lazy(() => import('./features/ScreenShare'));
const AdminPanel = lazy(() => import('./features/AdminPanel'));

const PageLoader = () => (
  <div className="pt-36 min-h-[60vh] flex items-center justify-center text-ink-muted">
    <Loader2 className="w-8 h-8 animate-spin text-brand-primary" />
  </div>
);

const App = () => {
  const initTheme = useThemeStore((s) => s.initTheme);

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  return (
    <Router>
      <RouteSeo />
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/share" element={<FileUpload />} />
              <Route path="/s/:token" element={<FilePreview />} />
              <Route path="/notes" element={<NoteLobby />} />
              <Route path="/notes/:token" element={<Notepad />} />
              <Route path="/screen" element={<ScreenShare />} />
              <Route path="/screen/:token" element={<ScreenShare />} />
              <Route path="/admin" element={<AdminPanel />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
        <ToastContainer />
        <ExitConfirmModal />
      </div>
    </Router>
  );
};

export default App;

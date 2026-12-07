import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ToastContainer } from './components/Toast';
import { ConfirmModal } from './components/ConfirmModal';
import { PwaInstallModal } from './components/PwaInstallModal';
import { RouteSeo } from './utils/seo';
import { healthApi } from './utils/api';
import { useThemeStore } from './store/useThemeStore';
import Home from './features/Home';

const FileUpload = lazy(() => import('./features/FileUpload'));
const FilePreview = lazy(() => import('./features/FilePreview'));
const NoteLobby = lazy(() => import('./features/NoteLobby'));
const Notepad = lazy(() => import('./features/Notepad'));
const BoardLobby = lazy(() => import('./features/BoardLobby'));
const Whiteboard = lazy(() => import('./features/Whiteboard'));
const ScreenShare = lazy(() => import('./features/ScreenShare'));
const RemoteControl = lazy(() => import('./features/RemoteControl'));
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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname.startsWith('/admin')) return;
    if (sessionStorage.getItem('dropnote_visit_logged')) return;

    let vid = localStorage.getItem('dropnote_vid');
    if (!vid) {
      vid =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('dropnote_vid', vid);
    }

    sessionStorage.setItem('dropnote_visit_logged', '1');
    healthApi.trackVisit(vid, window.location.pathname).catch(() => {
      sessionStorage.removeItem('dropnote_visit_logged');
    });
  }, []);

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
              <Route path="/board" element={<BoardLobby />} />
              <Route path="/board/:token" element={<Whiteboard />} />
              <Route path="/screen" element={<ScreenShare />} />
              <Route path="/screen/:token" element={<ScreenShare />} />
              <Route path="/remote" element={<RemoteControl />} />
              <Route path="/remote/:token" element={<RemoteControl />} />
              <Route path="/admin" element={<AdminPanel />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
        <ToastContainer />
        <ConfirmModal />
        <PwaInstallModal />
      </div>
    </Router>
  );
};

export default App;

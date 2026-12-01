import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ToastContainer } from './components/Toast';
import { RouteSeo } from './utils/seo';
import { useThemeStore } from './store/useThemeStore';
import Home from './features/Home';
import FileUpload from './features/FileUpload';
import FilePreview from './features/FilePreview';
import NoteLobby from './features/NoteLobby';
import Notepad from './features/Notepad';
import AdminPanel from './features/AdminPanel';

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
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/share" element={<FileUpload />} />
            <Route path="/s/:token" element={<FilePreview />} />
            <Route path="/notes" element={<NoteLobby />} />
            <Route path="/notes/:token" element={<Notepad />} />
            <Route path="/admin" element={<AdminPanel />} />
          </Routes>
        </main>
        <Footer />
        <ToastContainer />
      </div>
    </Router>
  );
};

export default App;

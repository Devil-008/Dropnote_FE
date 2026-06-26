import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FileUp, FileText, Share2, Zap, Upload, Globe } from 'lucide-react';

const Navbar = () => (
  <nav className="fixed top-0 w-full z-50 px-6 py-4">
    <div className="max-w-7xl mx-auto flex justify-between items-center glass-card px-6 py-3">
      <Link to="/" className="text-2xl font-bold bg-liquid-gradient bg-clip-text text-transparent flex items-center gap-2">
        <Zap className="text-brand-primary fill-brand-primary" /> DropNote
      </Link>
      <div className="flex gap-6">
        <Link to="/share" className="hover:text-brand-primary transition-colors text-sm font-medium">Share Files</Link>
        <Link to="/notes" className="hover:text-brand-primary transition-colors text-sm font-medium">Collaborate</Link>
      </div>
    </div>
  </nav>
);

const FileTransferIllustration = () => {
  return (
    <div className="relative w-full h-48 bg-slate-950/40 rounded-2xl border border-glass-border overflow-hidden flex items-center justify-between px-8 mb-6">
      {/* Node Left - Sender */}
      <motion.div 
        className="z-10 flex flex-col items-center gap-1.5"
        animate={{ y: [0, -4, 0] }}
        transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
      >
        <div className="w-12 h-12 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
          <Upload className="w-6 h-6" />
        </div>
        <span className="text-[9px] text-indigo-300 font-mono tracking-wider">SENDER</span>
      </motion.div>

      {/* SVG curve line */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" xmlns="http://www.w3.org/2000/svg">
        <path 
          d="M 90,96 C 150,50 210,50 270,96" 
          fill="none" 
          stroke="rgba(168, 85, 247, 0.25)" 
          strokeWidth="2" 
          strokeDasharray="6 6"
        />
      </svg>

      {/* Floating file animation */}
      <motion.div
        className="absolute w-8 h-10 bg-slate-900 border border-indigo-500/30 rounded-lg flex items-center justify-center text-indigo-400 shadow-xl z-20"
        style={{ left: '20%', top: '40%' }}
        animate={{ 
          x: [0, 90, 180], 
          y: [0, -25, 0],
          opacity: [0, 1, 1, 0],
          scale: [0.8, 1.1, 0.8],
          rotate: [0, 15, 0]
        }}
        transition={{ 
          repeat: Infinity, 
          duration: 3.5, 
          ease: "easeInOut"
        }}
      >
        <FileUp className="w-4 h-4 text-indigo-300" />
      </motion.div>

      {/* Secondary data packets */}
      <motion.div
        className="absolute w-2 h-2 bg-purple-500 rounded-full z-10"
        style={{ left: '25%', top: '45%' }}
        animate={{ 
          x: [0, 80, 160], 
          y: [0, -22, 0],
          opacity: [0, 0.8, 0]
        }}
        transition={{ 
          repeat: Infinity, 
          duration: 3.5, 
          delay: 1.2,
          ease: "easeInOut"
        }}
      />
      <motion.div
        className="absolute w-2.5 h-2.5 bg-pink-500 rounded-full z-10"
        style={{ left: '22%', top: '43%' }}
        animate={{ 
          x: [0, 85, 170], 
          y: [0, -24, 0],
          opacity: [0, 0.8, 0]
        }}
        transition={{ 
          repeat: Infinity, 
          duration: 3.5, 
          delay: 2.2,
          ease: "easeInOut"
        }}
      />

      {/* Node Right - Receiver */}
      <motion.div 
        className="z-10 flex flex-col items-center gap-1.5"
        animate={{ y: [0, 4, 0] }}
        transition={{ repeat: Infinity, duration: 3, ease: "easeInOut", delay: 1.5 }}
      >
        <div className="w-12 h-12 rounded-xl bg-pink-500/20 border border-pink-500/40 flex items-center justify-center text-pink-400">
          <Globe className="w-6 h-6 animate-pulse" />
        </div>
        <span className="text-[9px] text-pink-300 font-mono tracking-wider">RECEIVER</span>
      </motion.div>
    </div>
  );
};

const RealtimeCollaborationIllustration = () => {
  return (
    <div className="relative w-full h-48 bg-slate-950/40 rounded-2xl border border-glass-border overflow-hidden p-4 flex flex-col justify-between mb-6">
      {/* Mock Editor Headers */}
      <div className="flex items-center justify-between border-b border-glass-border pb-2 mb-2">
        <div className="flex gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-rose-500/60" />
          <div className="w-2.5 h-2.5 rounded-full bg-amber-500/60" />
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/60" />
        </div>
        <div className="flex gap-1 items-center bg-slate-900/80 px-2 py-0.5 rounded border border-glass-border">
          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
          <span className="text-[8px] text-slate-400 font-mono">3 Active</span>
        </div>
      </div>

      {/* Editor Content Area */}
      <div className="flex-grow flex flex-col gap-2 relative mt-1">
        {/* Mock Lines of Text */}
        <div className="flex items-center gap-2">
          <span className="text-[8px] text-slate-600 font-mono w-4">01</span>
          <div className="h-2.5 bg-slate-800 rounded w-1/3" />
          <div className="h-2.5 bg-slate-800 rounded w-1/4" />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[8px] text-slate-600 font-mono w-4">02</span>
          {/* Animated Collaborative Text Entry A */}
          <div className="flex items-center">
            <motion.div 
              className="h-3 bg-purple-500/20 border border-purple-500/30 rounded text-[8px] px-1 font-mono text-purple-200 flex items-center overflow-hidden whitespace-nowrap"
              animate={{ width: [0, 110, 110, 0] }}
              transition={{ repeat: Infinity, duration: 6, ease: "easeInOut", times: [0, 0.4, 0.8, 1] }}
            >
              const note = "Realtime";
            </motion.div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[8px] text-slate-600 font-mono w-4">03</span>
          {/* Animated Collaborative Text Entry B */}
          <div className="flex items-center">
            <motion.div 
              className="h-3 bg-sky-500/20 border border-sky-500/30 rounded text-[8px] px-1 font-mono text-sky-200 flex items-center overflow-hidden whitespace-nowrap"
              animate={{ width: [0, 120, 120, 0] }}
              transition={{ repeat: Infinity, duration: 6, ease: "easeInOut", delay: 1.2, times: [0, 0.4, 0.8, 1] }}
            >
              console.log(note);
            </motion.div>
          </div>
        </div>

        {/* Cursor A (Purple) */}
        <motion.div
          className="absolute flex flex-col items-start z-10 pointer-events-none"
          style={{ left: '20px', top: '12px' }}
          animate={{
            x: [0, 115, 115, 0],
            y: [0, 12, 12, 0]
          }}
          transition={{ repeat: Infinity, duration: 6, ease: "easeInOut" }}
        >
          <svg className="w-3 h-3 text-purple-400 drop-shadow" viewBox="0 0 24 24" fill="currentColor">
            <path d="M4.5 3v15.5l4.5-4.5h6l-10.5-11z" />
          </svg>
          <span className="bg-purple-500 text-[6px] text-white font-mono px-0.5 rounded shadow">Sarah</span>
        </motion.div>

        {/* Cursor B (Sky Blue) */}
        <motion.div
          className="absolute flex flex-col items-start z-10 pointer-events-none"
          style={{ left: '20px', top: '26px' }}
          animate={{
            x: [0, 125, 125, 0],
            y: [0, 10, 10, 0]
          }}
          transition={{ repeat: Infinity, duration: 6, ease: "easeInOut", delay: 1.2 }}
        >
          <svg className="w-3 h-3 text-sky-400 drop-shadow" viewBox="0 0 24 24" fill="currentColor">
            <path d="M4.5 3v15.5l4.5-4.5h6l-10.5-11z" />
          </svg>
          <span className="bg-sky-500 text-[6px] text-white font-mono px-0.5 rounded shadow">Alex</span>
        </motion.div>
      </div>
    </div>
  );
};

const Home = () => (
  <div className="pt-32 px-6 pb-20">
    <div className="max-w-6xl mx-auto text-center">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
      >
        <span className="px-3 py-1.5 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-mono font-bold tracking-wider uppercase inline-block mb-6">
          🚀 Next-gen temporary workspace
        </span>
      </motion.div>
      
      <motion.h1 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.1 }}
        className="text-4xl md:text-6xl font-extrabold mb-6 tracking-tight leading-tight"
      >
        Share Files and <span className="text-brand-primary bg-liquid-gradient bg-clip-text text-transparent">Collaborate</span> Instantly
      </motion.h1>
      
      <motion.p 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.2 }}
        className="text-lg md:text-xl text-slate-400 mb-16 max-w-3xl mx-auto leading-relaxed"
      >
        DropNote is a developer-styled ephemeral platform for secure file transfers and live document editing. Get things done immediately, without any user accounts.
      </motion.p>

      <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto mt-8">
        {/* Secure File Sharing Card */}
        <motion.div 
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
          whileHover={{ y: -5 }}
          className="glass-card p-8 text-left group flex flex-col justify-between border-glass-border hover:border-brand-primary/40 transition-all duration-300"
        >
          <div>
            <FileTransferIllustration />
            <h3 className="text-2xl font-bold mb-3 text-white flex items-center gap-2 group-hover:text-brand-primary transition-colors">
              <Share2 className="w-5 h-5 text-indigo-400" /> Secure File Share
            </h3>
            <p className="text-slate-400 text-sm mb-8 leading-relaxed font-mono">
              Upload documents, media, or archives up to 1GB. Set custom expiration times and passcodes. Sent securely across the web.
            </p>
          </div>
          <Link to="/share" className="liquid-button inline-block text-center py-2.5 text-sm font-semibold tracking-wider uppercase">
            Start Uploading
          </Link>
        </motion.div>

        {/* Real-time Collaboration Card */}
        <motion.div 
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
          whileHover={{ y: -5 }}
          className="glass-card p-8 text-left group flex flex-col justify-between border-glass-border hover:border-brand-secondary/40 transition-all duration-300"
        >
          <div>
            <RealtimeCollaborationIllustration />
            <h3 className="text-2xl font-bold mb-3 text-white flex items-center gap-2 group-hover:text-brand-secondary transition-colors" style={{ color: '#d946ef' }}>
              <FileText className="w-5 h-5 text-pink-400" /> Real-time Notepad
            </h3>
            <p className="text-slate-400 text-sm mb-8 leading-relaxed font-mono">
              Create a document, get a unique 6-digit room code, and collaborate in real-time. Watch updates fly synchronously across tabs.
            </p>
          </div>
          <Link 
            to="/notes" 
            className="liquid-button inline-block text-center py-2.5 text-sm font-semibold tracking-wider uppercase" 
            style={{ background: 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)' }}
          >
            Create Notepad
          </Link>
        </motion.div>
      </div>
    </div>
  </div>
);

import FileUpload from './features/FileUpload';
import FilePreview from './features/FilePreview';
import NoteLobby from './features/NoteLobby';
import Notepad from './features/Notepad';

const App = () => {
  return (
    <Router>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/share" element={<FileUpload />} />
        <Route path="/s/:token" element={<FilePreview />} />
        <Route path="/notes" element={<NoteLobby />} />
        <Route path="/notes/:token" element={<Notepad />} />
      </Routes>
    </Router>
  );
};

export default App;

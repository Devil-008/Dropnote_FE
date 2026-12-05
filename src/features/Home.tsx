import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FileUp,
  FileText,
  Share2,
  ShieldCheck,
  Clock,
  Zap,
  ArrowRight,
  Image as ImageIcon,
  Film,
  Archive,
  Gauge,
  QrCode,
  Download,
  MonitorUp,
  PenTool,
  Pencil,
  Type,
  StickyNote,
  FileImage,
  Shapes,
  Mic,
  Video,
} from 'lucide-react';
import { SegmentedRing } from '../components/SegmentedRing';
import { FaqSection } from '../components/FaqSection';
import { StrokeText } from '../components/StrokeText';
import { SplitFlapText } from '../components/SplitFlapText';

const CATEGORY_CARDS = [
  {
    label: 'Documents',
    limit: 'PDF, DOCX, Code',
    icon: FileText,
    color: 'bg-rose-500',
    tint: 'text-rose-500 bg-rose-500/12',
  },
  {
    label: 'Images',
    limit: 'RAW, PNG, SVG',
    icon: ImageIcon,
    color: 'bg-sky-500',
    tint: 'text-sky-500 bg-sky-500/12',
  },
  {
    label: 'Video & Audio',
    limit: 'Up to 1 GB',
    icon: Film,
    color: 'bg-emerald-500',
    tint: 'text-emerald-500 bg-emerald-500/12',
  },
  {
    label: 'Archives',
    limit: 'ZIP, TAR, 7Z',
    icon: Archive,
    color: 'bg-violet-500',
    tint: 'text-violet-500 bg-violet-500/12',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Drop File or Open Note',
    description:
      'Upload any file up to 1 GB in parallel-ready 5 MB chunks with real-time speed telemetry, or spin up a live notepad in one click.',
    icon: FileUp,
    accent: 'text-brand-primary bg-brand-primary/12',
  },
  {
    step: '02',
    title: 'Share 6-Digit Code or QR',
    description:
      'Instantly receive a short 6-digit token, copyable link, and scannable QR code—with optional bcrypt passcode protection.',
    icon: QrCode,
    accent: 'text-brand-secondary bg-brand-secondary/12',
  },
  {
    step: '03',
    title: 'Self-Destructs Automatically',
    description:
      'Files auto-delete after 10 minutes or immediately after download so nothing lingers on servers longer than needed.',
    icon: Clock,
    accent: 'text-brand-accent bg-brand-accent/12',
  },
];

const Home = () => {
  const navigate = useNavigate();
  const [quickCode, setQuickCode] = useState('');

  const handleQuickReceive = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickCode.replace(/\D/g, '');
    if (cleaned.length === 6) {
      navigate(`/s/${cleaned}`);
    }
  };

  return (
    <div className="pt-28 sm:pt-32 pb-8 overflow-hidden">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 text-center">
        <div className="mb-6 flex justify-center">
          <SplitFlapText
            text="Zero-Account Ephemeral Workspace"
            // icon={<Sparkles className="w-3.5 h-3.5" />}
          />
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-tight leading-[1.12] text-ink-primary max-w-4xl mx-auto">
          Share Files &amp; Collaborate at{' '}
          <span className="block mt-1">
            <StrokeText text="Realtime Speed" />
          </span>
        </h1>

        <p className="text-base sm:text-lg text-ink-muted max-w-2xl mx-auto mt-5 leading-relaxed">
          Drop files up to 5 GB directly via encrypted cloud &amp; chunked transfer, collaborate on live notepads &amp; whiteboards, or share your screen P2P with interactive room voice and 60-minute free client recording.
        </p>

        {/* Primary Hero CTAs + Quick Code Jump */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.24 }}
          className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5"
        >
          <Link
            to="/share"
            className="w-full sm:w-auto liquid-button px-7 py-3.5 text-sm sm:text-base inline-flex items-center justify-center gap-2.5"
          >
            <Share2 className="w-4 h-4" />
            <span>Share a File</span>
            <ArrowRight className="w-4 h-4" />
          </Link>

          <Link
            to="/notes"
            className="w-full sm:w-auto btn-secondary px-7 py-3.5 text-sm sm:text-base"
          >
            <FileText className="w-4 h-4 text-brand-secondary" />
            <span>Open Live Notepad</span>
          </Link>

          <Link
            to="/board"
            className="w-full sm:w-auto btn-secondary px-7 py-3.5 text-sm sm:text-base"
          >
            <PenTool className="w-4 h-4 text-brand-primary" />
            <span>Whiteboard</span>
          </Link>

          <Link
            to="/screen"
            className="w-full sm:w-auto btn-secondary px-7 py-3.5 text-sm sm:text-base"
          >
            <MonitorUp className="w-4 h-4 text-brand-accent" />
            <span>Screen Share</span>
          </Link>
        </motion.div>

        {/* Quick 6-digit Receive Bar */}
        <motion.form
          onSubmit={handleQuickReceive}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.32 }}
          className="mt-6 inline-flex items-center gap-2 p-1.5 pl-4 rounded-3xl bg-surface-card/90 border border-glass-border shadow-sm max-w-full"
        >
          <Download className="w-4 h-4 text-ink-muted flex-shrink-0" />
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={quickCode}
            onChange={(e) => setQuickCode(e.target.value.replace(/\D/g, ''))}
            placeholder="Enter 6-digit code..."
            aria-label="Enter 6-digit file code"
            className="bg-transparent text-sm font-mono text-ink-primary placeholder:text-ink-muted focus:outline-none w-40 sm:w-44"
          />
          <button
            type="submit"
            disabled={quickCode.length !== 6}
            className="px-4 py-1.5 text-xs sm:text-sm liquid-button disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Receive
          </button>
        </motion.form>
      </section>

      {/* Reference-Inspired Bento Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Bento: Transfer Engine + Category Cards */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.25 }}
            className="lg:col-span-7 glass-card p-6 sm:p-8 flex flex-col justify-between gap-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-brand-primary font-semibold mb-1.5">
                  <Gauge className="w-4 h-4" /> Real-time File Transfer
                </div>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-ink-primary">
                  Up to 5 GB Direct &amp; E2EE Sharing
                </h2>
                <p className="text-sm text-ink-muted mt-1">
                  Monitor live throughput (MB/s), ETA, AES-256 E2EE, and zero-VPS-load direct large file delivery.
                </p>
              </div>
              <Link
                to="/share"
                className="self-start sm:self-auto px-4 py-2 text-xs liquid-button flex-shrink-0"
              >
                Start Upload <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Segmented Ring + Category Mini Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-5 flex flex-col items-center justify-center p-4 rounded-3xl bg-surface-muted/55 border border-glass-border">
                <SegmentedRing
                  size={162}
                  dotCount={30}
                  centerLabel="84%"
                  centerSublabel="42.6 MB/s Live"
                  segments={[
                    { value: 30, color: '#6366f1' },
                    { value: 24, color: '#38bdf8' },
                    { value: 20, color: '#10b981' },
                    { value: 12, color: '#f43f5e' },
                    { value: 14, color: 'rgba(148,163,184,0.25)' },
                  ]}
                />
                <div className="mt-3 flex items-center gap-2 text-xs font-mono text-ink-muted">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  5 MB Chunk Streaming
                </div>
              </div>

              <div className="sm:col-span-7 grid grid-cols-2 gap-3">
                {CATEGORY_CARDS.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <div
                      key={cat.label}
                      className="rounded-2xl bg-surface-card/90 border border-glass-border p-4 hover:-translate-y-0.5 transition-transform shadow-sm"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${cat.tint}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className={`w-2 h-2 rounded-full ${cat.color}`} />
                      </div>
                      <div className="font-display font-bold text-sm text-ink-primary">
                        {cat.label}
                      </div>
                      <div className="text-[11px] text-ink-muted mt-0.5 font-mono">
                        {cat.limit}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>

          {/* Right Bento: Live Collaborative Notepad Preview */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.35 }}
            className="lg:col-span-5 glass-card p-6 sm:p-8 flex flex-col justify-between gap-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-brand-secondary font-semibold mb-1.5">
                  <Zap className="w-4 h-4" /> WebSocket Sync
                </div>
                <h2 className="text-2xl font-display font-bold text-ink-primary">
                  Live Notepad Rooms
                </h2>
                <p className="text-sm text-ink-muted mt-1">
                  Rich formatting &amp; instant multi-user cursors.
                </p>
              </div>
              <div className="flex -space-x-2">
                {['SR', 'AK', 'RJ'].map((init, i) => (
                  <span
                    key={init}
                    className={`w-8 h-8 rounded-full border-2 border-surface-card flex items-center justify-center text-[10px] font-bold text-white shadow-sm ${
                      i === 0 ? 'bg-indigo-500' : i === 1 ? 'bg-sky-500' : 'bg-emerald-500'
                    }`}
                  >
                    {init}
                  </span>
                ))}
              </div>
            </div>

            {/* Animated Editor Mockup */}
            <div className="relative rounded-2xl bg-surface-muted/65 border border-glass-border p-4 space-y-3 overflow-hidden">
              <div className="flex items-center justify-between pb-2.5 border-b border-glass-border">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-surface-card text-ink-secondary border border-glass-border">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  3 Active
                </span>
              </div>

              <div className="space-y-2.5 font-mono text-xs py-1">
                <div className="flex items-center gap-2 text-ink-muted">
                  <span className="opacity-50 w-5">01</span>
                  <span># Sprint Release Checklist</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-ink-muted opacity-50 w-5">02</span>
                  <motion.div
                    className="px-2 py-1 rounded-lg bg-brand-primary/15 border border-brand-primary/30 text-brand-primary truncate"
                    animate={{ opacity: [0.65, 1, 0.65] }}
                    transition={{ repeat: Infinity, duration: 3 }}
                  >
                    const token = &quot;849201&quot;; // Live sync
                  </motion.div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-ink-muted opacity-50 w-5">03</span>
                  <motion.div
                    className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 truncate"
                    animate={{ opacity: [1, 0.65, 1] }}
                    transition={{ repeat: Infinity, duration: 3, delay: 1 }}
                  >
                    status: &quot;Encrypted &amp; Ready&quot;
                  </motion.div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>Instant 6-digit room link</span>
              </div>
              <Link
                to="/notes"
                className="liquid-button px-5 py-2.5 text-sm inline-flex items-center gap-2"
              >
                Create Note <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>
        </div>

        {/* Screen Share & Live Paint Intro Banner */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5 }}
          className="mt-6 glass-card p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-brand-primary font-semibold">
              <MonitorUp className="w-4 h-4" /> P2P WebRTC Screen Share
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-ink-primary">
              Present Live, Talk in Room &amp; Record Up to 60 Min
            </h2>
            <p className="text-sm sm:text-base text-ink-muted leading-relaxed max-w-2xl">
              Share any window or tab P2P with a 6-digit code, speak together with host-moderated mic controls, annotate live over the stream, and save 45–60 minute recordings straight to your device for free.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-rose-500/12 text-rose-500">
                <Video className="w-3.5 h-3.5" /> 60m Recording
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <Mic className="w-3.5 h-3.5" /> Host-Moderated Voice
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-500/12 text-amber-600 dark:text-amber-400">
                <Pencil className="w-3.5 h-3.5" /> Paint &amp; Highlighter
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-brand-primary/12 text-brand-primary">
                <Type className="w-3.5 h-3.5" /> Laser &amp; Text
              </span>
              <Link
                to="/screen"
                className="ml-auto sm:ml-2 px-5 py-2 text-xs sm:text-sm liquid-button"
              >
                <span>Try Screen Share</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Mini Annotated Screen Preview (Theme-adaptive like Live Notepad Rooms) */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl bg-surface-muted/65 border border-glass-border p-4 overflow-hidden">
              <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-glass-border">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-card border border-glass-border">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  <span className="text-[10px] font-mono text-rose-500 uppercase font-bold">
                    Live #482910
                  </span>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-surface-card border border-glass-border">
                  {['#f43f5e', '#6366f1', '#10b981', '#f59e0b'].map((hex) => (
                    <span
                      key={hex}
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="relative h-28 rounded-xl bg-surface-card/90 border border-glass-border p-3 flex flex-col justify-between overflow-hidden shadow-xs">
                <div className="space-y-2">
                  <div className="h-2.5 w-2/3 rounded-full bg-brand-primary/15" />
                  <div className="h-2.5 w-1/2 rounded-full bg-surface-muted" />
                </div>

                {/* Animated Highlighter & Pencil Strokes */}
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 320 112"
                  fill="none"
                  aria-hidden="true"
                >
                  <motion.path
                    d="M 28 74 Q 110 48 215 66"
                    stroke="#f59e0b"
                    strokeOpacity="0.45"
                    strokeWidth="12"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={100}
                    initial={{ strokeDashoffset: 100 }}
                    animate={{ strokeDashoffset: [100, 0, 0] }}
                    transition={{ repeat: Infinity, duration: 3.5, times: [0, 0.45, 1] }}
                  />
                  <motion.path
                    d="M 40 42 C 95 22, 165 28, 235 45"
                    stroke="#f43f5e"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={100}
                    initial={{ strokeDashoffset: 100 }}
                    animate={{ strokeDashoffset: [100, 0, 0] }}
                    transition={{ repeat: Infinity, duration: 3.5, delay: 0.4, times: [0, 0.45, 1] }}
                  />
                </svg>

                <div className="relative z-10 self-end px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-[11px] font-bold">
                  Look here ✓
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Instant Collaborative Whiteboard Bento Banner */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, delay: 0.06 }}
          className="mt-6 glass-card p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          {/* Mini Whiteboard Canvas Preview */}
          <div className="lg:col-span-5 order-2 lg:order-1">
            <div className="relative rounded-2xl bg-surface-muted/65 border border-glass-border p-4 overflow-hidden">
              <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-glass-border">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-card border border-glass-border">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] font-mono text-brand-primary font-bold">
                    Board #739201
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-brand-primary/15 text-brand-primary text-[10px] font-mono font-bold">
                    PNG
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-brand-secondary/15 text-brand-secondary text-[10px] font-mono font-bold">
                    SVG
                  </span>
                </div>
              </div>

              <div
                className="relative h-28 rounded-xl bg-surface-card/95 border border-glass-border p-3 flex items-center justify-between overflow-hidden shadow-xs"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(148,163,184,0.28) 1px, transparent 1px)',
                  backgroundSize: '14px 14px',
                }}
              >
                {/* Mini Sticky Note */}
                <div className="relative z-10 w-28 h-20 rounded-xl bg-[#fef08a] border border-black/10 p-2.5 shadow-sm -rotate-2">
                  <div className="text-[10px] font-bold text-slate-900 leading-tight">
                    UI Flow
                  </div>
                  <div className="text-[9px] text-slate-700 mt-1 font-mono">
                    Ship v2.0 ✓
                  </div>
                </div>

                {/* Animated Arrow Connector */}
                <svg
                  className="w-16 h-12 pointer-events-none shrink-0"
                  viewBox="0 0 64 48"
                  fill="none"
                  aria-hidden="true"
                >
                  <motion.path
                    d="M 6 28 Q 28 10 54 22"
                    stroke="#6366f1"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={100}
                    initial={{ strokeDashoffset: 100 }}
                    animate={{ strokeDashoffset: [100, 0, 0] }}
                    transition={{ repeat: Infinity, duration: 3.2, times: [0, 0.5, 1] }}
                  />
                  <polygon points="56,23 48,17 50,27" fill="#6366f1" />
                </svg>

                {/* Mini Shape Node + Collaborator Cursor */}
                <div className="relative z-10 px-3 py-2 rounded-xl border-2 border-brand-primary bg-brand-primary/10 text-xs font-bold text-brand-primary">
                  Deploy
                  <motion.div
                    className="absolute -bottom-3 -right-2 px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-mono font-bold shadow"
                    animate={{ x: [0, -6, 0], y: [0, -4, 0] }}
                    transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
                  >
                    AK
                  </motion.div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 order-1 lg:order-2 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-brand-secondary font-semibold">
              <PenTool className="w-4 h-4" /> Real-Time Collaborative Canvas
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-ink-primary">
              Instant Collaborative Whiteboard &amp; Sticky Notes
            </h2>
            <p className="text-sm sm:text-base text-ink-muted leading-relaxed max-w-2xl">
              Sketch diagrams, drop colorful sticky notes, draw shapes &amp; arrows, and type editable text together in real time—with refresh persistence, 30-min post-close auto-wipe, and 1-click PNG / SVG export.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-500/12 text-amber-600 dark:text-amber-400">
                <StickyNote className="w-3.5 h-3.5" /> Sticky Notes
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-brand-primary/12 text-brand-primary">
                <Shapes className="w-3.5 h-3.5" /> Shapes &amp; Arrows
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <FileImage className="w-3.5 h-3.5" /> PNG / SVG Export
              </span>
              <Link
                to="/board"
                className="ml-auto sm:ml-2 px-5 py-2 text-xs sm:text-sm liquid-button"
              >
                <span>Open Whiteboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </motion.div>
      </section>

      {/* How It Works Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-20">
        <div className="text-center mb-10">
          <h2 className="text-3xl sm:text-4xl font-display font-bold text-ink-primary">
            Designed for Effortless Handoffs
          </h2>
          <p className="text-sm sm:text-base text-ink-muted mt-2 max-w-xl mx-auto">
            From device to device in seconds — clean, fast, and automatically wiped.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                whileHover={{ y: -4 }}
                className="glass-card p-6 sm:p-7 flex flex-col justify-between gap-5"
              >
                <div className="flex items-center justify-between">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${item.accent}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <span className="font-mono text-xs font-bold px-3 py-1 rounded-full bg-surface-muted text-ink-muted">
                    STEP {item.step}
                  </span>
                </div>
                <div>
                  <h3 className="text-xl font-display font-bold text-ink-primary mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-ink-muted leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* FAQs Section */}
      <FaqSection />
    </div>
  );
};

export default Home;

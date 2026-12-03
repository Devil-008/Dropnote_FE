import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Zap,
  ArrowUpRight,
  ArrowUp,
  ShieldCheck,
  Clock,
  Lock,
} from 'lucide-react';
import { THEMES, useThemeStore } from '../store/useThemeStore';
import { getWorkspaceLabel, openWorkspaceExitConfirm } from '../store/useConfirmModalStore';

const WORDMARK_LETTERS = ['D', 'r', 'o', 'p', 'N', 'o', 't', 'e'];

export const Footer = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useThemeStore((s) => s.theme);
  const isDark = THEMES.find((t) => t.id === theme)?.isDark ?? false;

  const handleBrandClick = (e: React.MouseEvent) => {
    e.preventDefault();
    const activeWorkspace = getWorkspaceLabel(location.pathname);
    if (activeWorkspace) {
      openWorkspaceExitConfirm(activeWorkspace, () => {
        navigate('/');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      return;
    }
    if (location.pathname !== '/') {
      navigate('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFaqLink = (e: React.MouseEvent) => {
    e.preventDefault();
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        document.getElementById('faqs')?.scrollIntoView({ behavior: 'smooth' });
      }, 140);
    } else {
      document.getElementById('faqs')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer
      className="relative mt-24 border-t border-glass-border overflow-hidden transition-colors duration-300"
      style={{
        background:
          'linear-gradient(180deg, rgba(var(--bg-card-rgb), 0.72) 0%, rgba(var(--bg-header-rgb), 0.48) 100%)',
        backdropFilter: 'blur(24px)',
      }}
    >
      {/* Top 4-Column SaaS Grid */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-14 sm:pt-16 pb-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Col 1: Brand & Pitch */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-5 space-y-5"
          >
            <Link
              to="/"
              onClick={handleBrandClick}
              className="inline-flex items-center gap-2.5 group"
            >
              <div className="w-10 h-10 rounded-2xl bg-brand-primary/15 border border-brand-primary/25 flex items-center justify-center text-brand-primary group-hover:scale-105 transition-transform">
                <Zap className="w-5 h-5 fill-current" />
              </div>
              <span className="font-display font-bold text-2xl text-ink-primary">
                Drop<span className="text-brand-primary">Note</span>
              </span>
            </Link>

            <p className="text-sm sm:text-base text-ink-muted max-w-sm leading-relaxed">
              Effortless, zero-account ephemeral transfers and{' '}
              <span
                className="italic text-ink-primary font-normal text-lg"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                realtime
              </span>{' '}
              collaborative workspaces—built to disappear cleanly when you are done.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <ShieldCheck className="w-3.5 h-3.5" /> Clean Verified
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-full bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                <Clock className="w-3.5 h-3.5" /> 10-Min Auto Wipe
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-full bg-brand-secondary/10 text-brand-secondary border border-brand-secondary/20">
                <Lock className="w-3.5 h-3.5" /> Passcode Ready
              </span>
            </div>
          </motion.div>

          {/* Col 2: Product */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.06 }}
            className="lg:col-span-2 space-y-4"
          >
            <h3
              className="text-xl italic text-ink-primary tracking-wide font-normal"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              Workspace
            </h3>
            <ul className="space-y-2.5 text-sm text-ink-muted">
              <li>
                <Link
                  to="/share"
                  className="group inline-flex items-center gap-1 hover:text-brand-primary transition-colors"
                >
                  <span>Send Files</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </Link>
              </li>
              <li>
                <Link
                  to="/share?code="
                  className="group inline-flex items-center gap-1 hover:text-brand-primary transition-colors"
                >
                  <span>Receive Code</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </Link>
              </li>
              <li>
                <Link
                  to="/notes"
                  className="group inline-flex items-center gap-1 hover:text-brand-primary transition-colors"
                >
                  <span>Live Notepad</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </Link>
              </li>
              <li>
                <Link
                  to="/board"
                  className="group inline-flex items-center gap-1 hover:text-brand-primary transition-colors"
                >
                  <span>Whiteboard</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </Link>
              </li>
              <li>
                <Link
                  to="/screen"
                  className="group inline-flex items-center gap-1 hover:text-brand-primary transition-colors"
                >
                  <span>Screen Share</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </Link>
              </li>
              <li>
                <a
                  href="/#faqs"
                  onClick={handleFaqLink}
                  className="group inline-flex items-center gap-1 hover:text-brand-primary transition-colors"
                >
                  <span>FAQs</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </a>
              </li>
            </ul>
          </motion.div>

          {/* Col 3: Capabilities */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.12 }}
            className="lg:col-span-3 space-y-4"
          >
            <h3
              className="text-xl italic text-ink-primary tracking-wide font-normal"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              Capabilities
            </h3>
            <ul className="space-y-2.5 text-sm text-ink-muted">
              <li>Multi-File ZIP Bundling</li>
              <li>Up to 1 GB Chunked Upload</li>
              <li>Live MB/s Speed &amp; ETA</li>
              <li>6-Digit Code &amp; QR Sharing</li>
            </ul>
          </motion.div>

          {/* Col 4: Quick Action & Back to Top */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.18 }}
            className="lg:col-span-2 flex flex-col justify-between gap-5"
          >
            <div className="space-y-3">
              <h3
                className="text-xl italic text-ink-primary tracking-wide font-normal"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                Status
              </h3>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-card border border-glass-border text-xs font-mono text-ink-secondary">
                <span className="w-2 h-2 rounded-full bg-emerald-500 pulse-green" />
                <span>All Systems Live</span>
              </div>
            </div>

            <button
              type="button"
              onClick={scrollToTop}
              className="self-start btn-secondary px-4 py-2 text-xs"
            >
              <span>Back to Top</span>
              <ArrowUp className="w-3.5 h-3.5 text-brand-primary" />
            </button>
          </motion.div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="mt-12 pt-5 border-t border-glass-border/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-muted">
          <p>
            &copy; {new Date().getFullYear()} DropNote. Developed by{' '}
            <a
              href="https://github.com/Devil-008"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-primary hover:underline"
            >
              Devil-008
            </a>
            .
          </p>
          <p className="font-mono text-[11px]">Zero Accounts • Ephemeral Workspaces</p>
        </div>
      </div>

      {/* Signature Oversized Carved/Engraved Serif Wordmark (Top half visible, bottom half cut cleanly at footer edge) */}
      <div className="w-full px-2 sm:px-6 pt-4 sm:pt-6 select-none overflow-hidden">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: false, amount: 0.05 }}
          className="flex items-end justify-center leading-none pt-3 sm:pt-4 tracking-[-0.02em] pointer-events-none"
          style={{
            fontFamily: '"Instrument Serif", Georgia, "Times New Roman", serif',
            fontSize: 'clamp(4.75rem, 22vw, 17.5rem)',
            marginBottom: '-0.38em',
          }}
          aria-label="DropNote"
        >
          {WORDMARK_LETTERS.map((char, idx) => (
            <motion.span
              key={`${char}-${idx}`}
              variants={{
                hidden: { y: '110%', opacity: 0 },
                visible: {
                  y: '0%',
                  opacity: 1,
                  transition: {
                    duration: 0.75,
                    delay: idx * 0.055,
                    ease: [0.16, 1, 0.3, 1],
                  },
                },
              }}
              className="relative inline-block font-normal"
            >
              {/* Top recessed shadow lip (sharp, zero blur) */}
              <span
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  transform: 'translateY(-1.5px)',
                  color: isDark
                    ? 'rgba(0, 0, 0, 0.72)'
                    : 'rgba(var(--brand-primary-rgb), 0.34)',
                }}
              >
                {char}
              </span>

              {/* Bottom lit bevel lip (sharp, zero blur) */}
              <span
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  transform: 'translateY(1.5px)',
                  color: isDark
                    ? 'rgba(255, 255, 255, 0.16)'
                    : 'rgba(255, 255, 255, 0.92)',
                }}
              >
                {char}
              </span>

              {/* Main carved surface face */}
              <span
                className="relative z-10"
                style={{
                  color: isDark
                    ? 'color-mix(in srgb, rgb(var(--bg-header-rgb)) 84%, rgb(var(--brand-primary-rgb)) 16%)'
                    : 'color-mix(in srgb, rgb(var(--bg-header-rgb)) 88%, rgb(var(--brand-primary-rgb)) 12%)',
                }}
              >
                {char}
              </span>
            </motion.span>
          ))}
        </motion.div>
      </div>
    </footer>
  );
};

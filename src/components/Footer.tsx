import { Link } from 'react-router-dom';
import { Zap, ShieldCheck, Clock, Lock } from 'lucide-react';

export const Footer = () => {
  const scrollToFaqs = () => {
    const el = document.getElementById('faqs');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <footer className="mt-20 border-t border-glass-border bg-surface-card/60 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand Summary */}
          <div className="md:col-span-2 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-brand-primary/15 border border-brand-primary/25 flex items-center justify-center text-brand-primary">
                <Zap className="w-5 h-5 fill-current" />
              </div>
              <span className="font-display font-bold text-xl text-ink-primary">
                Drop<span className="text-brand-primary">Note</span>
              </span>
            </Link>
            <p className="text-sm text-ink-muted max-w-md leading-relaxed">
              Instant, zero-account ephemeral file sharing and real-time collaborative workspaces. Built for speed, privacy, and automatic self-destruction.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <ShieldCheck className="w-3.5 h-3.5" /> Auto-Scanned
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                <Clock className="w-3.5 h-3.5" /> 10-Min Auto Wipe
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-brand-secondary/10 text-brand-secondary border border-brand-secondary/20">
                <Lock className="w-3.5 h-3.5" /> Optional Passcode
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-ink-primary mb-4">
              Workspace
            </h4>
            <ul className="space-y-2.5 text-sm text-ink-muted">
              <li>
                <Link to="/share" className="hover:text-brand-primary transition-colors">
                  Send &amp; Receive Files
                </Link>
              </li>
              <li>
                <Link to="/notes" className="hover:text-brand-primary transition-colors">
                  Create Live Notepad
                </Link>
              </li>
              <li>
                <Link to="/#faqs" onClick={scrollToFaqs} className="hover:text-brand-primary transition-colors">
                  Frequently Asked Questions
                </Link>
              </li>
            </ul>
          </div>

          {/* Platform Guarantees */}
          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-ink-primary mb-4">
              Architecture
            </h4>
            <ul className="space-y-2.5 text-sm text-ink-muted">
              <li>Up to 1 GB Chunked Transfers</li>
              <li>Real-Time Speed &amp; ETA Metrics</li>
              <li>6-Digit Ephemeral Share Codes</li>
              <li>Zero Account Registration</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-glass-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <p>&copy; {new Date().getFullYear()} DropNote. Ephemeral Workspace Platform.</p>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 pulse-green" />
            <span className="font-mono">Realtime Transfer &amp; Sync Engine Online</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

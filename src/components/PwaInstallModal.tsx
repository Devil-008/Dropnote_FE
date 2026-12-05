import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const SKIP_KEY = 'dropnote_pwa_skip_until';
const SKIP_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const PwaInstallModal = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosGuide, setIsIosGuide] = useState(false);
  const [visible, setVisible] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname.startsWith('/admin')) return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    if (isStandalone) return;

    const skipUntil = Number(localStorage.getItem(SKIP_KEY) || '0');
    if (skipUntil > Date.now()) return;

    const ua = window.navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua) && !(window as any).MSStream;
    const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|chrome/i.test(ua);

    if (isIos && isSafari) {
      const timer = window.setTimeout(() => {
        setIsIosGuide(true);
        setVisible(true);
      }, 2500);
      return () => window.clearTimeout(timer);
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      window.setTimeout(() => setVisible(true), 1200);
    };

    const onAppInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleSkip = () => {
    try {
      localStorage.setItem(SKIP_KEY, String(Date.now() + SKIP_DAYS_MS));
    } catch {
      // Ignore storage failures
    }
    setVisible(false);
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setVisible(false);
        setDeferredPrompt(null);
      } else {
        handleSkip();
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <AnimatePresence>
      {visible && (deferredPrompt || isIosGuide) && (
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ duration: 0.22 }}
          className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[370px] z-50"
        >
          <div className="rounded-3xl bg-surface-card border border-glass-border shadow-2xl p-4 sm:p-5 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/icon-192x192.png"
                  alt="DropNote"
                  className="w-11 h-11 rounded-full border border-glass-border shadow-sm flex-shrink-0"
                />
                <div>
                  <h3 className="font-display font-bold text-sm sm:text-base text-ink-primary flex items-center gap-1.5">
                    <span>Install DropNote App</span>
                    <Smartphone className="w-3.5 h-3.5 text-brand-primary" />
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5 leading-snug">
                    Quick launch for 5 GB transfers, Live Notes, Whiteboard &amp; Screen Share.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSkip}
                aria-label="Skip app install"
                className="p-1.5 rounded-xl text-ink-muted hover:text-ink-primary hover:bg-surface-muted/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIosGuide ? (
              <div className="mt-3.5 space-y-3">
                <div className="p-3 rounded-2xl bg-surface-muted/65 border border-glass-border text-xs text-ink-secondary leading-relaxed flex items-start gap-2">
                  <Share className="w-4 h-4 text-brand-primary flex-shrink-0 mt-0.5" />
                  <span>
                    Tap the <strong>Share</strong> button in Safari&apos;s toolbar, then tap{' '}
                    <strong>Add to Home Screen</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSkip}
                  className="w-full py-2.5 rounded-xl bg-surface-muted/80 border border-glass-border text-xs font-semibold text-ink-secondary hover:text-ink-primary cursor-pointer"
                >
                  Skip for Now
                </button>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSkip}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-surface-muted/80 border border-glass-border text-xs font-semibold text-ink-secondary hover:text-ink-primary cursor-pointer"
                >
                  Skip
                </button>
                <button
                  type="button"
                  disabled={installing}
                  onClick={handleInstall}
                  className="flex-[1.5] liquid-button py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{installing ? 'Installing...' : 'Install App'}</span>
                </button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

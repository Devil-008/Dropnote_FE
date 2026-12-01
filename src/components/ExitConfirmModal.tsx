import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, X } from 'lucide-react';
import { useExitModalStore } from '../store/useExitModalStore';

export const ExitConfirmModal = () => {
  const navigate = useNavigate();
  const { isOpen, workspaceName, closeExitPrompt } = useExitModalStore();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeExitPrompt();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeExitPrompt]);

  const handleConfirmExit = () => {
    closeExitPrompt();
    navigate('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-modal-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeExitPrompt}
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
          />

          {/* Modal Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-md glass-card p-6 sm:p-7 space-y-5"
            style={{ backgroundColor: 'rgb(var(--bg-card-rgb))' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-brand-primary/15 border border-brand-primary/25 text-brand-primary flex items-center justify-center flex-shrink-0">
                  <LogOut className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="exit-modal-title"
                    className="text-lg sm:text-xl font-display font-bold text-ink-primary"
                  >
                    Exit {workspaceName}?
                  </h2>
                  <p className="text-xs font-mono text-ink-muted mt-0.5">
                    Confirm navigation to Home
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeExitPrompt}
                aria-label="Close popup"
                className="p-1.5 rounded-xl text-ink-muted hover:text-ink-primary hover:bg-glass-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-ink-muted leading-relaxed">
              You are currently inside <strong className="text-ink-primary">{workspaceName}</strong>. Leaving now will close your active workspace view and return to the Home page.
            </p>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={closeExitPrompt}
                className="flex-1 btn-secondary py-3 text-sm"
              >
                Stay Here
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="flex-1 liquid-button py-3 text-sm"
              >
                Exit to Home
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

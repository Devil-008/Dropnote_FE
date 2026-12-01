import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Loader2, LogOut, Trash2, X } from 'lucide-react';
import { useConfirmModalStore } from '../store/useConfirmModalStore';

export const ConfirmModal = () => {
  const { isOpen, options, closeConfirm } = useConfirmModalStore();
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setIsConfirming(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isConfirming) {
        closeConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isConfirming, closeConfirm]);

  const handleConfirm = async () => {
    if (!options || isConfirming) return;
    setIsConfirming(true);
    try {
      await options.onConfirm();
    } finally {
      setIsConfirming(false);
      closeConfirm();
    }
  };

  const iconKind = options?.icon || (options?.variant === 'danger' ? 'delete' : 'exit');
  const isDanger = options?.variant === 'danger';

  const IconComponent =
    iconKind === 'delete' ? Trash2 : iconKind === 'warning' ? AlertTriangle : LogOut;

  return (
    <AnimatePresence>
      {isOpen && options && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="global-confirm-modal-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isConfirming && closeConfirm()}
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
                <div
                  className={`w-11 h-11 rounded-2xl border flex items-center justify-center flex-shrink-0 ${
                    isDanger
                      ? 'bg-rose-500/15 border-rose-500/25 text-rose-500'
                      : 'bg-brand-primary/15 border-brand-primary/25 text-brand-primary'
                  }`}
                >
                  <IconComponent className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="global-confirm-modal-title"
                    className="text-lg sm:text-xl font-display font-bold text-ink-primary"
                  >
                    {options.title}
                  </h2>
                  {options.subtitle && (
                    <p className="text-xs font-mono text-ink-muted mt-0.5">{options.subtitle}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={isConfirming}
                onClick={closeConfirm}
                aria-label="Close popup"
                className="p-1.5 rounded-xl text-ink-muted hover:text-ink-primary hover:bg-glass-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-ink-muted leading-relaxed">{options.message}</p>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                disabled={isConfirming}
                onClick={closeConfirm}
                className="flex-1 btn-secondary py-3 text-sm disabled:opacity-50"
              >
                {options.cancelLabel || 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isConfirming}
                onClick={handleConfirm}
                className="flex-1 liquid-button py-3 text-sm disabled:opacity-60"
              >
                {isConfirming ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  options.confirmLabel || 'Confirm'
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

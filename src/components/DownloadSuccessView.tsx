import React from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Volume2,
  Home,
  Share2,
  ArrowLeft,
  Gauge,
  HardDrive,
  CheckCircle2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatBytes, formatSpeed } from '../utils/format';
import { playSuccessChime } from '../utils/sound';

export interface DownloadSuccessDetails {
  fileName: string;
  fileSize: number;
  speedBps: number;
  token: string;
  completedAt: Date;
  isBundle: boolean;
  isBundleItem: boolean;
}

interface DownloadSuccessViewProps {
  details: DownloadSuccessDetails;
  onBackToBundle?: () => void;
}

export const DownloadSuccessView: React.FC<DownloadSuccessViewProps> = ({
  details,
  onBackToBundle,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94, y: 18 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="glass-card overflow-hidden"
    >
      {/* Top Emerald Celebration Header (Paytm-style confirmation hero) */}
      <div className="relative pt-10 pb-8 px-6 text-center bg-gradient-to-b from-emerald-500/18 via-emerald-500/6 to-transparent border-b border-glass-border">
        {/* Expanding Ripple Rings */}
        <div className="relative w-28 h-28 mx-auto mb-5 flex items-center justify-center">
          <motion.div
            initial={{ scale: 0.6, opacity: 0.7 }}
            animate={{ scale: 1.55, opacity: 0 }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut' }}
            className="absolute inset-0 rounded-full bg-emerald-500/25"
          />
          <motion.div
            initial={{ scale: 0.7, opacity: 0.6 }}
            animate={{ scale: 1.35, opacity: 0 }}
            transition={{ duration: 1.5, delay: 0.35, repeat: Infinity, ease: 'easeOut' }}
            className="absolute inset-0 rounded-full bg-emerald-500/25"
          />

          {/* Core Emerald Circle + Animated SVG Checkmark */}
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 20 }}
            className="relative w-22 h-22 w-[88px] h-[88px] rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/35 flex items-center justify-center"
          >
            <svg
              className="w-11 h-11 text-white"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <motion.path
                d="M5 13l4 4L19 7"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.45, delay: 0.2, ease: 'easeOut' }}
              />
            </svg>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="space-y-1.5"
        >
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-bold uppercase tracking-wider">
            <CheckCircle2 className="w-3.5 h-3.5" /> Transfer Verified
          </span>
          <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-ink-primary pt-1">
            Download Complete!
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted">
            Saved on {details.completedAt.toLocaleTimeString()} • Clean &amp; Verified
          </p>
        </motion.div>
      </div>

      {/* Receipt Details Card */}
      <div className="p-6 sm:p-8 space-y-6">
        <div className="rounded-3xl bg-surface-muted/55 border border-glass-border p-5 space-y-3.5 text-sm">
          <div className="flex items-start justify-between gap-4">
            <span className="text-ink-muted text-xs font-mono uppercase">File</span>
            <span className="font-display font-bold text-ink-primary text-right break-all">
              {details.fileName}
            </span>
          </div>

          <div className="border-t border-glass-border/60" />

          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-brand-primary/12 text-brand-primary flex items-center justify-center flex-shrink-0">
                <HardDrive className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase text-ink-muted">Size</div>
                <div className="font-mono font-bold text-xs sm:text-sm text-ink-primary">
                  {formatBytes(details.fileSize)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 justify-end text-right">
              <div>
                <div className="text-[10px] font-mono uppercase text-ink-muted">Speed</div>
                <div className="font-mono font-bold text-xs sm:text-sm text-ink-primary">
                  {details.speedBps > 0 ? formatSpeed(details.speedBps) : 'Instant'}
                </div>
              </div>
              <div className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center flex-shrink-0">
                <Gauge className="w-4 h-4" />
              </div>
            </div>
          </div>

          <div className="border-t border-glass-border/60" />

          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-muted font-mono uppercase">Share Code</span>
            <span className="font-mono font-bold text-brand-primary tracking-wider">
              #{details.token}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
          <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-500 flex-shrink-0" />
            <span>
              {details.isBundleItem
                ? 'File saved! Other files in this bundle remain available until expiry.'
                : 'File downloaded safely. Ephemeral server copy auto-wipes cleanly.'}
            </span>
          </div>
          <button
            type="button"
            onClick={playSuccessChime}
            className="p-2 rounded-xl bg-surface-card border border-glass-border text-ink-secondary hover:text-brand-primary transition-colors flex-shrink-0"
            title="Replay completion sound"
            aria-label="Replay completion sound"
          >
            <Volume2 className="w-4 h-4" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3">
          {details.isBundleItem && onBackToBundle ? (
            <button
              type="button"
              onClick={onBackToBundle}
              className="flex-1 liquid-button py-3.5 text-sm inline-flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Download More from Bundle</span>
            </button>
          ) : (
            <Link
              to="/"
              className="flex-1 liquid-button py-3.5 text-sm inline-flex items-center justify-center gap-2"
            >
              <Home className="w-4 h-4" />
              <span>Done</span>
            </Link>
          )}

          <Link
            to="/share"
            className="flex-1 py-3.5 px-5 rounded-2xl text-sm font-semibold bg-surface-muted border border-glass-border text-ink-primary hover:border-brand-primary/40 transition-colors inline-flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4 text-brand-primary" />
            <span>Share Your Files</span>
          </Link>
        </div>
      </div>
    </motion.div>
  );
};

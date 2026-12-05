import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield,
  Lock,
  Mail,
  LogOut,
  RefreshCw,
  Trash2,
  HardDrive,
  Activity,
  Download,
  FileText,
  Image as ImageIcon,
  Film,
  Archive,
  Search,
  Sparkles,
  AlertTriangle,
  Database,
  Radio,
  Server,
  Clock,
  CheckCircle2,
  Loader2,
  Share2,
  Users,
  Monitor,
  Cloud,
} from 'lucide-react';
import { adminApi, getAdminToken, setAdminToken } from '../utils/api';
import { formatBytes } from '../utils/format';
import { SegmentedRing } from '../components/SegmentedRing';
import { useToastStore } from '../components/Toast';
import { useConfirmModalStore } from '../store/useConfirmModalStore';

type AdminTab = 'overview' | 'shares' | 'notes' | 'screens' | 'cleanup';

const CATEGORY_META = [
  {
    key: 'documents',
    label: 'Documents',
    icon: FileText,
    color: 'rgb(var(--brand-primary-rgb))',
    badgeBg: 'rgb(var(--brand-primary-rgb))',
    shadowColor: 'rgb(var(--brand-primary-rgb) / 0.42)',
  },
  {
    key: 'images',
    label: 'Images',
    icon: ImageIcon,
    color: 'rgb(var(--brand-secondary-rgb))',
    badgeBg: 'rgb(var(--brand-secondary-rgb))',
    shadowColor: 'rgb(var(--brand-secondary-rgb) / 0.42)',
  },
  {
    key: 'video_audio',
    label: 'Video & Audio',
    icon: Film,
    color: 'rgb(var(--brand-accent-rgb))',
    badgeBg: 'rgb(var(--brand-accent-rgb))',
    shadowColor: 'rgb(var(--brand-accent-rgb) / 0.42)',
  },
  {
    key: 'others',
    label: 'Others',
    icon: Archive,
    color: 'rgb(var(--brand-primary-rgb) / 0.55)',
    badgeBg: 'linear-gradient(135deg, rgb(var(--brand-primary-rgb)), rgb(var(--brand-secondary-rgb)))',
    shadowColor: 'rgb(var(--brand-secondary-rgb) / 0.38)',
  },
] as const;

const NOTCH_MASK_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 88 72'%3E%3Cpath d='M 0 72 L 0 69.92 A 14 14 0 0 1 16.98 56.24 A 33 33 0 0 0 56.55 18.61 A 16 16 0 0 1 72.34 0 L 88 0 L 88 72 Z' fill='%23000'/%3E%3C/svg%3E")`;

const NOTCH_MASK_STYLE: React.CSSProperties = {
  maskImage: `${NOTCH_MASK_SVG}, linear-gradient(#000, #000), linear-gradient(#000, #000)`,
  WebkitMaskImage: `${NOTCH_MASK_SVG}, linear-gradient(#000, #000), linear-gradient(#000, #000)`,
  maskPosition: '0 0, 87px 0, 0 71px',
  WebkitMaskPosition: '0 0, 87px 0, 0 71px',
  maskSize: '88px 72px, calc(100% - 87px) 72px, 100% calc(100% - 71px)',
  WebkitMaskSize: '88px 72px, calc(100% - 87px) 72px, 100% calc(100% - 71px)',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
};

interface NotchedStatCardProps {
  icon: React.ComponentType<{ className?: string }>;
  accentBackground: string;
  shadowColor: string;
  topValue: React.ReactNode;
  title: string;
  subLabel: string;
  subValue: React.ReactNode;
}

const NotchedStatCard: React.FC<NotchedStatCardProps> = ({
  icon: Icon,
  accentBackground,
  shadowColor,
  topValue,
  title,
  subLabel,
  subValue,
}) => (
  <div
    className="relative group"
    style={{ filter: 'drop-shadow(0 14px 28px rgba(15, 23, 42, 0.08))' }}
  >
    <div
      className="absolute top-0 left-0 z-10 w-12 h-12 rounded-full flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
      style={{
        background: accentBackground,
        color: 'var(--cta-text)',
        boxShadow: `0 10px 22px -6px ${shadowColor}`,
      }}
    >
      <Icon className="w-5 h-5" />
    </div>

    <div
      className="rounded-[24px] bg-surface-card pt-4 px-5 pb-5 flex flex-col justify-between min-h-[172px]"
      style={NOTCH_MASK_STYLE}
    >
      <div className="pl-16 min-h-[34px] flex items-center justify-end">
        <span className="font-display font-bold text-base sm:text-lg text-ink-primary tracking-tight">
          {topValue}
        </span>
      </div>

      <div className="mt-4 text-center">
        <div className="font-display font-bold text-base text-ink-primary truncate">
          {title}
        </div>
        <div className="h-px w-full bg-glass-border my-3" />
        <div className="text-[11px] font-medium text-ink-muted">
          {subLabel}
        </div>
        <div className="text-xs sm:text-sm font-semibold text-ink-primary mt-0.5 truncate">
          {subValue}
        </div>
      </div>
    </div>
  </div>
);

const AdminPanel = () => {
  const showToast = useToastStore((s) => s.showToast);
  const openConfirm = useConfirmModalStore((s) => s.openConfirm);

  const [authed, setAuthed] = useState<boolean>(() => Boolean(getAdminToken()));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [dashboard, setDashboard] = useState<any>(null);
  const [shares, setShares] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [screens, setScreens] = useState<any[]>([]);
  const [logs, setLogs] = useState<any>(null);

  const [shareSearch, setShareSearch] = useState('');
  const [noteSearch, setNoteSearch] = useState('');
  const [screenSearch, setScreenSearch] = useState('');
  const [cleaningMode, setCleaningMode] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<'all' | 'uploads' | 'downloads' | 'notes'>('all');
  const [activeBarIndex, setActiveBarIndex] = useState<number | null>(null);

  const handleLogout = useCallback(() => {
    setAdminToken(null);
    setAuthed(false);
    setDashboard(null);
    setShares([]);
    setNotes([]);
    setScreens([]);
    setLogs(null);
  }, []);

  const fetchAllData = useCallback(async () => {
    if (!getAdminToken()) return;
    setLoading(true);
    try {
      const [dashRes, sharesRes, notesRes, screensRes, logsRes] = await Promise.all([
        adminApi.getDashboard(),
        adminApi.getShares(shareSearch),
        adminApi.getNotes(noteSearch),
        adminApi.getScreens(screenSearch),
        adminApi.getLogs(),
      ]);
      setDashboard(dashRes.data);
      setShares(sharesRes.data.shares || []);
      setNotes(notesRes.data.notes || []);
      setScreens(screensRes.data.screens || []);
      setLogs(logsRes.data);
    } catch (err: any) {
      if (err.response?.status === 401) {
        handleLogout();
        showToast('Admin session expired. Please sign in again.', 'error');
      } else {
        showToast('Failed to load admin telemetry.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [shareSearch, noteSearch, screenSearch, handleLogout, showToast]);

  useEffect(() => {
    if (authed) {
      fetchAllData();
    }
  }, [authed, fetchAllData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await adminApi.login(email, password);
      setAdminToken(res.data.token);
      setAuthed(true);
      setPassword('');
      showToast('Signed in to DropNote Admin.');
    } catch (err: any) {
      setAuthError(err.response?.data?.error || 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDeleteShare = (shareId: string, name: string) => {
    openConfirm({
      title: 'Delete Shared File?',
      subtitle: 'Admin Action',
      message: `Permanently delete "${name}" and its share link from disk? Recipients will no longer be able to download it.`,
      confirmLabel: 'Delete Share',
      cancelLabel: 'Cancel',
      variant: 'danger',
      icon: 'delete',
      onConfirm: async () => {
        try {
          await adminApi.deleteShare(shareId);
          showToast(`Deleted "${name}"`);
          fetchAllData();
        } catch {
          showToast('Failed to delete share.', 'error');
        }
      },
    });
  };

  const handleDeleteNote = (token: string) => {
    openConfirm({
      title: 'Close Note Room?',
      subtitle: `Room #${token}`,
      message: `Permanently delete live notepad room #${token}? Connected collaborators will be disconnected immediately.`,
      confirmLabel: 'Close Room',
      cancelLabel: 'Cancel',
      variant: 'danger',
      icon: 'delete',
      onConfirm: async () => {
        try {
          await adminApi.deleteNote(token);
          showToast(`Deleted note room ${token}`);
          fetchAllData();
        } catch {
          showToast('Failed to delete note.', 'error');
        }
      },
    });
  };

  const handleStopScreen = (token: string) => {
    openConfirm({
      title: 'Stop Screen Share Session?',
      subtitle: `Room #${token}`,
      message: `End active screen share room #${token}? The presenter and all joined viewers will be disconnected immediately.`,
      confirmLabel: 'Stop Session',
      cancelLabel: 'Cancel',
      variant: 'danger',
      icon: 'delete',
      onConfirm: async () => {
        try {
          await adminApi.stopScreen(token);
          showToast(`Stopped screen share ${token}`);
          fetchAllData();
        } catch {
          showToast('Failed to stop screen share.', 'error');
        }
      },
    });
  };

  const handleCleanStorage = async (
    mode: 'expired' | 'orphans' | 'all' | 'r2_orphans' | 'r2_all'
  ) => {
    setCleaningMode(mode);
    try {
      const res = await adminApi.cleanStorage(mode);
      showToast(res.data.message || 'Storage cleaned successfully.');
      fetchAllData();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Cleanup failed.', 'error');
    } finally {
      setCleaningMode(null);
    }
  };

  if (!authed) {
    return (
      <div className="pt-32 pb-20 px-4 sm:px-6 max-w-md mx-auto min-h-[82vh] flex flex-col justify-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card p-6 sm:p-8 space-y-6"
        >
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-brand-primary/15 border border-brand-primary/25 text-brand-primary flex items-center justify-center mx-auto">
              <Shield className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-display font-bold text-ink-primary">
              Admin Console
            </h1>
            <p className="text-xs sm:text-sm text-ink-muted">
              Sign in with your administrator credentials to manage traffic &amp; storage.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs sm:text-sm text-center font-medium">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full bg-glass-black border border-glass-border rounded-2xl px-4 py-3 text-sm text-ink-primary focus:outline-none focus:border-brand-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full bg-glass-black border border-glass-border rounded-2xl px-4 py-3 text-sm text-ink-primary focus:outline-none focus:border-brand-primary"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full liquid-button py-3.5 text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {authLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Authenticating...
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4" /> Unlock Console
                </>
              )}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  const traffic = dashboard?.traffic;
  const storage = dashboard?.storage;
  const health = dashboard?.health;
  const categories = storage?.categories || {};
  const hourlySeries: Array<{ label: string; uploads: number; downloads: number; notes: number }> =
    traffic?.hourly_series || [];
  const getBucketValue = (b: { uploads: number; downloads: number; notes: number }) =>
    chartMetric === 'all' ? b.uploads + b.downloads + b.notes : b[chartMetric];

  const bucketValues = hourlySeries.map(getBucketValue);
  const rawPeakVal = Math.max(0, ...bucketValues);
  const yStep = Math.max(1, Math.ceil(rawPeakVal / 4));
  const scaleMax = yStep * 4;
  const yTicks = [scaleMax, yStep * 3, yStep * 2, yStep, 0];

  let defaultPeakIndex = Math.max(0, hourlySeries.length - 1);
  if (rawPeakVal > 0) {
    let bestVal = -1;
    bucketValues.forEach((val, idx) => {
      if (val >= bestVal) {
        bestVal = val;
        defaultPeakIndex = idx;
      }
    });
  }
  const highlightedBarIndex =
    activeBarIndex !== null && activeBarIndex >= 0 && activeBarIndex < hourlySeries.length
      ? activeBarIndex
      : defaultPeakIndex;

  const partitionTotal = storage?.partition?.total || 0;
  const partitionFree = storage?.partition?.free || 0;
  const freePct = partitionTotal > 0 ? Math.round((partitionFree / partitionTotal) * 100) : 100;

  return (
    <div className="pt-28 sm:pt-32 px-4 sm:px-6 pb-16 max-w-7xl mx-auto space-y-6">
      {/* Top Admin Header Bar */}
      <div className="glass-card p-4 sm:p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-brand-primary font-bold">
            <Shield className="w-4 h-4" /> DropNote Control Center
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-ink-primary mt-0.5">
            Traffic, Storage &amp; Cleanup
          </h1>
        </div>

        {/* Pill Tabs + Refresh/Logout */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-between lg:justify-end">
          <div className="flex flex-wrap gap-1 p-1 rounded-2xl bg-surface-muted/70 border border-glass-border">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'shares', label: `Shares (${shares.length})` },
                { id: 'notes', label: `Notes (${notes.length})` },
                { id: 'screens', label: `Screens (${screens.length})` },
                { id: 'cleanup', label: 'Storage Clean & Logs' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-surface-pill text-[var(--pill-active-text)] shadow-sm'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchAllData}
              disabled={loading}
              className="p-2.5 rounded-xl bg-surface-card border border-glass-border text-ink-primary hover:border-brand-primary/40 transition-colors"
              title="Refresh Telemetry"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleLogout}
              className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'overview' && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="space-y-6"
          >
            {/* Reference-inspired Storage Ring + Category Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 glass-card p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
                <SegmentedRing
                  size={172}
                  dotCount={32}
                  centerLabel={`${freePct}%`}
                  centerSublabel="Free Disk Space"
                  segments={[
                    { value: categories.documents?.bytes || 0, color: CATEGORY_META[0].color },
                    { value: categories.images?.bytes || 0, color: CATEGORY_META[1].color },
                    { value: categories.video_audio?.bytes || 0, color: CATEGORY_META[2].color },
                    { value: categories.others?.bytes || 0, color: CATEGORY_META[3].color },
                    { value: Math.max(1, storage?.orphaned_bytes || 0), color: '#f59e0b' },
                  ]}
                />

                <div className="flex-1 w-full space-y-3">
                  <div>
                    <div className="text-xs font-mono uppercase text-ink-muted">Upload Vault</div>
                    <div className="text-xl font-display font-bold text-ink-primary">
                      {formatBytes(storage?.total_disk_bytes || 0)}
                    </div>
                    <div className="text-xs text-ink-muted">
                      {storage?.total_disk_files || 0} files on disk
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {CATEGORY_META.map((cat) => (
                      <div key={cat.key} className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-ink-secondary">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.label}
                        </span>
                        <span className="font-mono text-ink-muted">
                          {formatBytes(categories[cat.key]?.bytes || 0, 1)}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between pt-1 border-t border-glass-border">
                      <span className="flex items-center gap-2 text-amber-500 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        Orphans / Chunks
                      </span>
                      <span className="font-mono text-amber-500">
                        {formatBytes(storage?.orphaned_bytes || 0, 1)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Category Cards */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
                {CATEGORY_META.map((cat) => {
                  const stat = categories[cat.key] || { bytes: 0, count: 0 };
                  return (
                    <NotchedStatCard
                      key={cat.key}
                      icon={cat.icon}
                      accentBackground={cat.badgeBg}
                      shadowColor={cat.shadowColor}
                      topValue={formatBytes(stat.bytes, 1)}
                      title={cat.label}
                      subLabel="Stored files"
                      subValue={`${stat.count} item${stat.count === 1 ? '' : 's'}`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Cloudflare R2 $0.00 Free-Tier Guardrail Meter */}
            {storage?.r2 && (
              <div className="glass-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-primary/12 border border-brand-primary/25 text-brand-primary flex items-center justify-center flex-shrink-0">
                    <Cloud className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display font-bold text-sm text-ink-primary">
                        Cloudflare R2 Direct Storage ($0/mo Guard)
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                          storage.r2.enabled
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-surface-muted text-ink-muted'
                        }`}
                      >
                        {storage.r2.enabled ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Zero-egress direct multipart storage (&gt; 1 GB uploads) capped cleanly under Cloudflare&apos;s free tier.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:w-[430px]">
                  <div className="p-3 rounded-xl bg-surface-muted/60 border border-glass-border space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-ink-muted">Active R2 Ceiling</span>
                      <span className="text-ink-primary font-semibold">
                        {formatBytes(storage.r2.active_bytes || 0, 2)} /{' '}
                        {formatBytes(storage.r2.max_active_bytes || 0, 1)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-glass-black overflow-hidden">
                      <div
                        className="h-full bg-brand-primary transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            storage.r2.max_active_bytes
                              ? ((storage.r2.active_bytes || 0) / storage.r2.max_active_bytes) * 100
                              : 0
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-surface-muted/60 border border-glass-border space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-ink-muted">Monthly Class A Ops</span>
                      <span className="text-ink-primary font-semibold">
                        {(storage.r2.monthly_class_a_ops || 0).toLocaleString()} /{' '}
                        {(storage.r2.max_monthly_class_a_ops || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-glass-black overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            storage.r2.max_monthly_class_a_ops
                              ? ((storage.r2.monthly_class_a_ops || 0) /
                                  storage.r2.max_monthly_class_a_ops) *
                                100
                              : 0
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Traffic KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <NotchedStatCard
                icon={Users}
                accentBackground="rgb(var(--brand-primary-rgb))"
                shadowColor="rgb(var(--brand-primary-rgb) / 0.42)"
                topValue={traffic?.total_visits ?? 0}
                title="Total Visitors"
                subLabel="Unique • Last 24h"
                subValue={`${traffic?.unique_visitors ?? 0} unique • ${traffic?.visits_24h ?? 0} today`}
              />

              <NotchedStatCard
                icon={Share2}
                accentBackground="rgb(var(--brand-secondary-rgb))"
                shadowColor="rgb(var(--brand-secondary-rgb) / 0.42)"
                topValue={traffic?.active_shares ?? 0}
                title="Active Shares"
                subLabel="Cleanup queue"
                subValue={`${traffic?.expired_shares ?? 0} expired awaiting wipe`}
              />

              <NotchedStatCard
                icon={Download}
                accentBackground="rgb(var(--brand-accent-rgb))"
                shadowColor="rgb(var(--brand-accent-rgb) / 0.42)"
                topValue={traffic?.total_downloads ?? 0}
                title="Total Downloads"
                subLabel="Bandwidth served"
                subValue={`${formatBytes(traffic?.total_downloaded_bytes || 0, 1)} served`}
              />

              <NotchedStatCard
                icon={HardDrive}
                accentBackground="linear-gradient(135deg, rgb(var(--brand-primary-rgb)), rgb(var(--brand-secondary-rgb)))"
                shadowColor="rgb(var(--brand-primary-rgb) / 0.38)"
                topValue={formatBytes(traffic?.total_uploaded_bytes || 0, 1)}
                title="Uploaded Volume"
                subLabel="Total share records"
                subValue={`${traffic?.total_shares ?? 0} share records`}
              />

              <NotchedStatCard
                icon={Radio}
                accentBackground="linear-gradient(135deg, rgb(var(--brand-secondary-rgb)), rgb(var(--brand-accent-rgb)))"
                shadowColor="rgb(var(--brand-secondary-rgb) / 0.38)"
                topValue={traffic?.total_notes ?? 0}
                title="Live Note Rooms"
                subLabel="Connected clients"
                subValue={`${health?.active_socket_connections ?? 0} active socket clients`}
              />

              <NotchedStatCard
                icon={Monitor}
                accentBackground="linear-gradient(135deg, rgb(var(--brand-primary-rgb)), rgb(var(--brand-accent-rgb)))"
                shadowColor="rgb(var(--brand-accent-rgb) / 0.38)"
                topValue={traffic?.active_screen_rooms ?? 0}
                title="Live Screen Shares"
                subLabel="Participants joined"
                subValue={`${traffic?.active_screen_participants ?? 0} joined • ${traffic?.active_screen_viewers ?? 0} viewers`}
              />
            </div>

            {/* 24h Traffic Bar Chart + Health & Quick Clean */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 glass-card p-6 flex flex-col justify-between space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-display font-bold text-ink-primary flex items-center gap-2">
                      <Activity className="w-5 h-5 text-[#ff7043]" /> 24-Hour Traffic Activity
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Hover or tap any hour column to inspect uploads, downloads &amp; notes
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-muted/70 border border-glass-border self-start sm:self-auto">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'uploads', label: 'Uploads' },
                        { id: 'downloads', label: 'Downloads' },
                        { id: 'notes', label: 'Notes' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setChartMetric(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                          chartMetric === m.id
                            ? 'bg-surface-card text-ink-primary shadow-sm'
                            : 'text-ink-muted hover:text-ink-primary'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Vertical Gradient Pill Column Chart */}
                <div className="flex items-start gap-3 sm:gap-4 pt-1">
                  {/* Y-Axis Scale (aligned with the h-44 bar area below pt-14 headroom) */}
                  <div className="mt-14 h-44 flex flex-col justify-between text-[11px] font-mono text-ink-muted select-none shrink-0 text-right min-w-[26px]">
                    {yTicks.map((tick) => (
                      <span key={tick} className="leading-none">
                        {tick}
                      </span>
                    ))}
                  </div>

                  {/* Scrollable Columns Plot */}
                  <div
                    className="flex-1 overflow-x-auto pb-1"
                    onMouseLeave={() => setActiveBarIndex(null)}
                  >
                    <div className="flex items-end gap-1.5 sm:gap-2 min-w-[540px] sm:min-w-0 pt-14">
                      {hourlySeries.map((bucket, idx) => {
                        const val = bucketValues[idx] ?? 0;
                        const pct = rawPeakVal === 0 ? 12 : Math.max(8, Math.round((val / scaleMax) * 100));
                        const isActive = idx === highlightedBarIndex;
                        const tooltipAlign =
                          idx <= 1
                            ? 'left-0'
                            : idx >= hourlySeries.length - 2
                              ? 'right-0'
                              : 'left-1/2 -translate-x-1/2';

                        return (
                          <button
                            key={bucket.label}
                            type="button"
                            onMouseEnter={() => setActiveBarIndex(idx)}
                            onFocus={() => setActiveBarIndex(idx)}
                            onClick={() => setActiveBarIndex(idx)}
                            className="flex-1 min-w-[18px] flex flex-col items-center gap-2.5 group focus:outline-none cursor-pointer"
                            aria-label={`${bucket.label}: ${val} events (Uploads ${bucket.uploads}, Downloads ${bucket.downloads}, Notes ${bucket.notes})`}
                          >
                            <div className="relative w-full h-44 flex items-end justify-center">
                              {/* Floating Callout Pill + Coral Cap Indicator above Active Bar */}
                              {isActive && (
                                <>
                                  <div
                                    className={`absolute z-20 ${tooltipAlign} pointer-events-none transition-all duration-200`}
                                    style={{ bottom: `calc(${pct}% + 13px)` }}
                                  >
                                    <div className="px-2.5 py-1 rounded-xl bg-surface-card text-ink-primary shadow-lg border border-glass-border text-[11px] font-bold font-mono whitespace-nowrap flex items-center gap-1.5">
                                      <span>{val}</span>
                                      <span className="text-[10px] font-normal text-ink-muted">
                                        {bucket.label}
                                      </span>
                                      {chartMetric === 'all' && (
                                        <span className="text-[9px] font-normal text-ink-muted hidden sm:inline">
                                          ({bucket.uploads}u·{bucket.downloads}d·{bucket.notes}n)
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div
                                    className="absolute left-1/2 -translate-x-1/2 w-3.5 sm:w-4 h-[3px] rounded-full bg-[#e86b42] transition-all duration-200 pointer-events-none"
                                    style={{ bottom: `calc(${pct}% + 5px)` }}
                                  />
                                </>
                              )}

                              {/* Rounded-top Gradient Fade Column */}
                              <div
                                className="w-full max-w-[30px] rounded-t-lg sm:rounded-t-xl transition-all duration-300"
                                style={{
                                  height: `${pct}%`,
                                  background: isActive
                                    ? 'linear-gradient(180deg, #ff7043 0%, rgba(255, 112, 67, 0.52) 52%, rgba(255, 112, 67, 0.03) 100%)'
                                    : 'linear-gradient(180deg, rgba(148, 163, 184, 0.72) 0%, rgba(148, 163, 184, 0.28) 55%, rgba(148, 163, 184, 0.02) 100%)',
                                }}
                              />
                            </div>

                            <span
                              className={`text-[10px] font-mono transition-colors ${
                                isActive
                                  ? 'text-ink-primary font-bold'
                                  : 'text-ink-muted group-hover:text-ink-secondary'
                              }`}
                            >
                              {bucket.label.slice(0, 2)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* System Health + Quick Clean */}
              <div className="lg:col-span-4 glass-card p-6 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <h2 className="text-lg font-display font-bold text-ink-primary flex items-center gap-2">
                    <Server className="w-5 h-5 text-brand-secondary" /> System Health
                  </h2>
                  <div className="space-y-2.5 text-sm">
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-surface-muted/60 border border-glass-border">
                      <span className="flex items-center gap-2 text-ink-secondary">
                        <Database className="w-4 h-4 text-brand-primary" /> MySQL Database
                      </span>
                      <span
                        className={`text-xs font-mono font-bold uppercase px-2.5 py-0.5 rounded-full ${
                          health?.database === 'online'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-rose-500/15 text-rose-500'
                        }`}
                      >
                        {health?.database || 'unknown'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-2xl bg-surface-muted/60 border border-glass-border">
                      <span className="flex items-center gap-2 text-ink-secondary">
                        <Activity className="w-4 h-4 text-brand-secondary" /> Redis / Queue
                      </span>
                      <span
                        className={`text-xs font-mono font-bold uppercase px-2.5 py-0.5 rounded-full ${
                          health?.redis === 'online'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {health?.redis || 'offline'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-glass-border">
                  <button
                    onClick={() => handleCleanStorage('expired')}
                    disabled={cleaningMode !== null}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider pill-action-dark flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {cleaningMode === 'expired' ? 'Cleaning...' : 'Quick Clean Expired'}
                  </button>
                  <button
                    onClick={() => handleCleanStorage('orphans')}
                    disabled={cleaningMode !== null}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider bg-surface-muted border border-glass-border text-ink-primary hover:border-brand-primary/40 flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {cleaningMode === 'orphans'
                      ? 'Purging...'
                      : `Purge Orphans (${storage?.orphan_items ?? 0})`}
                  </button>
                </div>
              </div>
            </div>

            {/* Active Screen Share Sessions Live Overview */}
            <div className="glass-card p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-display font-bold text-ink-primary flex items-center gap-2">
                    <Monitor className="w-5 h-5 text-emerald-500" /> Active Screen Share Sessions
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Live P2P rooms currently sharing and total joined participants per room
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-500 font-bold">
                    {traffic?.active_screen_rooms ?? 0} active rooms
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-surface-muted border border-glass-border text-ink-secondary">
                    {traffic?.active_screen_participants ?? 0} total joined
                  </span>
                </div>
              </div>

              {screens.length === 0 ? (
                <div className="py-6 text-center text-xs sm:text-sm text-ink-muted rounded-2xl bg-surface-muted/40 border border-glass-border">
                  No active screen share sessions right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {screens.map((sc) => (
                    <div
                      key={sc.token}
                      className="p-4 rounded-2xl bg-surface-muted/60 border border-glass-border flex items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          <span className="font-mono font-bold text-brand-primary text-sm">
                            #{sc.token}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-ink-primary">
                          {sc.participant_count} joined{' '}
                          <span className="text-ink-muted font-normal">
                            (1 presenter + {sc.viewer_count} viewer{sc.viewer_count === 1 ? '' : 's'})
                          </span>
                        </div>
                        <div className="text-[11px] text-ink-muted font-mono">
                          {sc.started_at ? `Started ${new Date(sc.started_at).toLocaleTimeString()}` : 'Live'}
                        </div>
                      </div>
                      <button
                        onClick={() => handleStopScreen(sc.token)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold shrink-0"
                        title="End Screen Share"
                      >
                        Stop
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'shares' && (
          <motion.div
            key="shares"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="glass-card p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xl font-display font-bold text-ink-primary">
                File Shares Management
              </h2>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={shareSearch}
                  onChange={(e) => setShareSearch(e.target.value)}
                  placeholder="Search filename or code..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-glass-black border border-glass-border text-sm text-ink-primary focus:outline-none focus:border-brand-primary"
                />
              </div>
            </div>

            {shares.length === 0 ? (
              <div className="py-12 text-center text-sm text-ink-muted">
                No file shares found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-glass-border text-xs font-mono uppercase text-ink-muted">
                      <th className="py-3 pr-4">File</th>
                      <th className="py-3 px-3">Code</th>
                      <th className="py-3 px-3">Size</th>
                      <th className="py-3 px-3">Downloads</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 pl-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-glass-border/60">
                    {shares.map((s) => (
                      <tr key={s.id} className="hover:bg-glass-white transition-colors">
                        <td className="py-3.5 pr-4">
                          <div className="font-semibold text-ink-primary max-w-[220px] truncate">
                            {s.name}
                          </div>
                          <div className="text-[11px] text-ink-muted font-mono">
                            {s.category} {s.requires_password ? '• Protected' : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 font-mono font-bold text-brand-primary">
                          {s.share_token}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-ink-secondary">
                          {formatBytes(s.size_bytes, 1)}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-ink-secondary">
                          {s.download_count}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase ${
                              s.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : 'bg-rose-500/15 text-rose-500'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <button
                            onClick={() => handleDeleteShare(s.id, s.name)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}

        {activeTab === 'notes' && (
          <motion.div
            key="notes"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="glass-card p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xl font-display font-bold text-ink-primary">
                Collaborative Note Rooms
              </h2>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  placeholder="Search room code..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-glass-black border border-glass-border text-sm text-ink-primary focus:outline-none focus:border-brand-primary"
                />
              </div>
            </div>

            {notes.length === 0 ? (
              <div className="py-12 text-center text-sm text-ink-muted">
                No active note rooms found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-glass-border text-xs font-mono uppercase text-ink-muted">
                      <th className="py-3 pr-4">Room Code</th>
                      <th className="py-3 px-3">Online Users</th>
                      <th className="py-3 px-3">Content Size</th>
                      <th className="py-3 px-3">Last Updated</th>
                      <th className="py-3 pl-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-glass-border/60">
                    {notes.map((n) => (
                      <tr key={n.id} className="hover:bg-glass-white transition-colors">
                        <td className="py-3.5 pr-4 font-mono font-bold text-brand-primary">
                          {n.token}
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="inline-flex items-center gap-1.5 text-xs font-mono">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                n.online_users > 0 ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            {n.online_users} connected
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-ink-secondary">
                          {n.content_length} chars
                        </td>
                        <td className="py-3.5 px-3 text-xs text-ink-muted">
                          {n.updated_at ? new Date(n.updated_at + 'Z').toLocaleString() : '--'}
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <button
                            onClick={() => handleDeleteNote(n.token)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Close Room
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}

        {activeTab === 'screens' && (
          <motion.div
            key="screens"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="glass-card p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-display font-bold text-ink-primary flex items-center gap-2">
                  <Monitor className="w-5 h-5 text-emerald-500" /> Live Screen Share Rooms
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {traffic?.active_screen_rooms ?? screens.length} active session
                  {(traffic?.active_screen_rooms ?? screens.length) === 1 ? '' : 's'} •{' '}
                  {traffic?.active_screen_participants ?? 0} total participants joined
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={screenSearch}
                  onChange={(e) => setScreenSearch(e.target.value)}
                  placeholder="Search screen code..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-glass-black border border-glass-border text-sm text-ink-primary focus:outline-none focus:border-brand-primary"
                />
              </div>
            </div>

            {screens.length === 0 ? (
              <div className="py-12 text-center text-sm text-ink-muted">
                No active screen share sessions found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-glass-border text-xs font-mono uppercase text-ink-muted">
                      <th className="py-3 pr-4">Room Code</th>
                      <th className="py-3 px-3">Joined Total</th>
                      <th className="py-3 px-3">Viewers</th>
                      <th className="py-3 px-3">Activity</th>
                      <th className="py-3 px-3">Started At</th>
                      <th className="py-3 pl-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-glass-border/60">
                    {screens.map((sc) => (
                      <tr key={sc.token} className="hover:bg-glass-white transition-colors">
                        <td className="py-3.5 pr-4 font-mono font-bold text-brand-primary">
                          <span className="inline-flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            #{sc.token}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs font-semibold text-ink-primary">
                          {sc.participant_count} joined (1 + {sc.viewer_count})
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-ink-secondary">
                          {sc.viewer_count} viewer{sc.viewer_count === 1 ? '' : 's'}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-ink-muted">
                          {sc.chat_count} msgs • {sc.annotation_count} marks
                          {sc.allow_viewer_draw ? ' • Co-draw ON' : ''}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-ink-muted">
                          {sc.started_at ? new Date(sc.started_at).toLocaleString() : '--'}
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <button
                            onClick={() => handleStopScreen(sc.token)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Stop Session
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}

        {activeTab === 'cleanup' && (
          <motion.div
            key="cleanup"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="space-y-6"
          >
            {/* Storage Clean Operations */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="glass-card p-6 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="font-display font-bold text-lg text-ink-primary flex items-center gap-2">
                    <Clock className="w-5 h-5 text-brand-primary" /> Clean Expired Shares
                  </h3>
                  <p className="text-xs sm:text-sm text-ink-muted mt-1.5">
                    Removes all expired shares, physical directories, and QR PNGs from disk.
                  </p>
                </div>
                <button
                  onClick={() => handleCleanStorage('expired')}
                  disabled={cleaningMode !== null}
                  className="liquid-button py-2.5 text-xs uppercase tracking-wider"
                >
                  {cleaningMode === 'expired' ? 'Running...' : 'Clean Expired Now'}
                </button>
              </div>

              <div className="glass-card p-6 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="font-display font-bold text-lg text-ink-primary flex items-center gap-2">
                    <HardDrive className="w-5 h-5 text-amber-500" /> Purge Orphans &amp; Chunks
                  </h3>
                  <p className="text-xs sm:text-sm text-ink-muted mt-1.5">
                    Deletes stray upload folders, abandoned chunk_* files, and orphan QR images ({formatBytes(storage?.orphaned_bytes || 0, 1)}).
                  </p>
                </div>
                <button
                  onClick={() => handleCleanStorage('orphans')}
                  disabled={cleaningMode !== null}
                  className="pill-action-dark py-2.5 text-xs uppercase tracking-wider"
                >
                  {cleaningMode === 'orphans' ? 'Purging...' : 'Purge Orphans'}
                </button>
              </div>

              <div className="glass-card p-6 flex flex-col justify-between gap-4 border-rose-500/30">
                <div>
                  <h3 className="font-display font-bold text-lg text-rose-500 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5" /> Wipe All Storage
                  </h3>
                  <p className="text-xs sm:text-sm text-ink-muted mt-1.5">
                    Permanently deletes ALL files, shares, and QR codes on disk immediately.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={cleaningMode !== null}
                  onClick={() =>
                    openConfirm({
                      title: 'Wipe All Storage?',
                      subtitle: 'Irreversible Admin Action',
                      message:
                        'This will permanently delete ALL files, active shares, and QR codes on disk immediately. This cannot be undone.',
                      confirmLabel: 'Wipe All Storage',
                      cancelLabel: 'Cancel',
                      variant: 'danger',
                      icon: 'warning',
                      onConfirm: () => handleCleanStorage('all'),
                    })
                  }
                  className="py-2.5 px-4 rounded-xl bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 font-bold text-xs uppercase tracking-wider transition-colors disabled:opacity-50"
                >
                  {cleaningMode === 'all' ? 'Wiping...' : 'Wipe All Storage'}
                </button>
              </div>
            </div>

            {/* Cloudflare R2 Bucket Clean Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="glass-card p-6 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-lg text-ink-primary flex items-center gap-2">
                      <Cloud className="w-5 h-5 text-brand-primary" /> Clean R2 Orphans &amp; Multipart
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                        storage?.r2?.enabled
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-surface-muted text-ink-muted'
                      }`}
                    >
                      {storage?.r2?.enabled ? 'R2 Active' : 'R2 Off'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-ink-muted mt-1.5">
                    Deletes stray objects in Cloudflare R2 not linked to an active share and aborts stalled (&gt;30m) multipart uploads. Keeps active R2 shares intact.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCleanStorage('r2_orphans')}
                  disabled={cleaningMode !== null || !storage?.r2?.enabled}
                  className="liquid-button py-2.5 text-xs uppercase tracking-wider disabled:opacity-45"
                >
                  {cleaningMode === 'r2_orphans' ? 'Cleaning R2...' : 'Purge R2 Orphans'}
                </button>
              </div>

              <div className="glass-card p-6 flex flex-col justify-between gap-4 border-rose-500/30">
                <div>
                  <h3 className="font-display font-bold text-lg text-rose-500 flex items-center gap-2">
                    <Cloud className="w-5 h-5" /> Wipe Entire R2 Bucket
                  </h3>
                  <p className="text-xs sm:text-sm text-ink-muted mt-1.5">
                    Deletes ALL objects and aborts ALL incomplete multipart uploads inside{' '}
                    <span className="font-mono">{storage?.r2?.bucket_name || 'R2 bucket'}</span>{' '}
                    ({formatBytes(storage?.r2?.active_bytes || 0, 2)} tracked active) immediately.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={cleaningMode !== null || !storage?.r2?.enabled}
                  onClick={() =>
                    openConfirm({
                      title: 'Wipe Entire Cloudflare R2 Bucket?',
                      subtitle: 'Irreversible Cloud Action',
                      message:
                        'This will delete ALL objects and abort all incomplete multipart uploads inside your Cloudflare R2 bucket immediately, including active >1 GB shares.',
                      confirmLabel: 'Wipe R2 Bucket',
                      cancelLabel: 'Cancel',
                      variant: 'danger',
                      icon: 'warning',
                      onConfirm: () => handleCleanStorage('r2_all'),
                    })
                  }
                  className="py-2.5 px-4 rounded-xl bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 font-bold text-xs uppercase tracking-wider transition-colors disabled:opacity-45"
                >
                  {cleaningMode === 'r2_all' ? 'Wiping R2...' : 'Wipe R2 Bucket'}
                </button>
              </div>
            </div>

            {/* Recent Logs Split */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-card p-6 space-y-3">
                <h3 className="font-display font-bold text-lg text-ink-primary flex items-center gap-2">
                  <Download className="w-5 h-5 text-emerald-500" /> Recent Download Logs
                </h3>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {(logs?.downloads || []).length === 0 ? (
                    <p className="text-xs text-ink-muted py-4">No download logs recorded yet.</p>
                  ) : (
                    logs.downloads.map((d: any) => (
                      <div
                        key={d.id}
                        className="p-3 rounded-2xl bg-surface-muted/50 border border-glass-border flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-ink-primary truncate">{d.file_name}</div>
                          <div className="font-mono text-[11px] text-ink-muted">
                            IP: {d.ip_address || 'unknown'} • Code: {d.share_token || '--'}
                          </div>
                        </div>
                        <span className="font-mono text-[10px] text-ink-muted flex-shrink-0">
                          {d.downloaded_at ? new Date(d.downloaded_at + 'Z').toLocaleTimeString() : '--'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="glass-card p-6 space-y-3">
                <h3 className="font-display font-bold text-lg text-ink-primary flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-brand-primary" /> Cleanup &amp; Audit History
                </h3>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {(logs?.cleanup_jobs || []).length === 0 && (logs?.audits || []).length === 0 ? (
                    <p className="text-xs text-ink-muted py-4">No cleanup jobs or audits yet.</p>
                  ) : (
                    <>
                      {(logs?.cleanup_jobs || []).map((j: any) => (
                        <div
                          key={`job-${j.id}`}
                          className="p-3 rounded-2xl bg-surface-muted/50 border border-glass-border flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-ink-primary">{j.job_type}</div>
                            <div className="font-mono text-[11px] text-ink-muted">
                              Status: {j.status} • Items: {j.items_processed}
                            </div>
                          </div>
                          <span className="font-mono text-[10px] text-ink-muted">
                            {j.started_at ? new Date(j.started_at + 'Z').toLocaleTimeString() : '--'}
                          </span>
                        </div>
                      ))}
                      {(logs?.audits || []).map((a: any) => (
                        <div
                          key={`audit-${a.id}`}
                          className="p-3 rounded-2xl bg-surface-muted/50 border border-glass-border flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-brand-primary">{a.action}</div>
                            <div className="font-mono text-[11px] text-ink-muted">
                              {a.resource_type}: {a.resource_id}
                            </div>
                          </div>
                          <span className="font-mono text-[10px] text-ink-muted">
                            {a.created_at ? new Date(a.created_at + 'Z').toLocaleTimeString() : '--'}
                          </span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AdminPanel;

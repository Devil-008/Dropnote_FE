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
} from 'lucide-react';
import { adminApi, getAdminToken, setAdminToken } from '../utils/api';
import { formatBytes } from '../utils/format';
import { SegmentedRing } from '../components/SegmentedRing';
import { useToastStore } from '../components/Toast';
import { useConfirmModalStore } from '../store/useConfirmModalStore';

type AdminTab = 'overview' | 'shares' | 'notes' | 'cleanup';

const CATEGORY_META = [
  { key: 'documents', label: 'Documents', icon: FileText, color: '#f43f5e', badgeClass: 'bg-rose-500/15 text-rose-500' },
  { key: 'images', label: 'Images', icon: ImageIcon, color: '#38bdf8', badgeClass: 'bg-sky-500/15 text-sky-500' },
  { key: 'video_audio', label: 'Video & Audio', icon: Film, color: '#10b981', badgeClass: 'bg-emerald-500/15 text-emerald-500' },
  { key: 'others', label: 'Others', icon: Archive, color: '#8b5cf6', badgeClass: 'bg-violet-500/15 text-violet-500' },
] as const;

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
  const [logs, setLogs] = useState<any>(null);

  const [shareSearch, setShareSearch] = useState('');
  const [noteSearch, setNoteSearch] = useState('');
  const [cleaningMode, setCleaningMode] = useState<string | null>(null);

  const handleLogout = useCallback(() => {
    setAdminToken(null);
    setAuthed(false);
    setDashboard(null);
    setShares([]);
    setNotes([]);
    setLogs(null);
  }, []);

  const fetchAllData = useCallback(async () => {
    if (!getAdminToken()) return;
    setLoading(true);
    try {
      const [dashRes, sharesRes, notesRes, logsRes] = await Promise.all([
        adminApi.getDashboard(),
        adminApi.getShares(shareSearch),
        adminApi.getNotes(noteSearch),
        adminApi.getLogs(),
      ]);
      setDashboard(dashRes.data);
      setShares(sharesRes.data.shares || []);
      setNotes(notesRes.data.notes || []);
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
  }, [shareSearch, noteSearch, handleLogout, showToast]);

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

  const handleCleanStorage = async (mode: 'expired' | 'orphans' | 'all') => {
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
  const maxSeriesVal = Math.max(
    1,
    ...hourlySeries.map((h) => Math.max(h.uploads, h.downloads, h.notes))
  );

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
                    { value: categories.documents?.bytes || 0, color: '#f43f5e' },
                    { value: categories.images?.bytes || 0, color: '#38bdf8' },
                    { value: categories.video_audio?.bytes || 0, color: '#10b981' },
                    { value: categories.others?.bytes || 0, color: '#8b5cf6' },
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
              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4">
                {CATEGORY_META.map((cat) => {
                  const Icon = cat.icon;
                  const stat = categories[cat.key] || { bytes: 0, count: 0 };
                  return (
                    <div
                      key={cat.key}
                      className="glass-card p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-center justify-between">
                        <div
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center ${cat.badgeClass}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="font-mono text-xs font-bold text-ink-primary">
                          {formatBytes(stat.bytes, 1)}
                        </span>
                      </div>
                      <div>
                        <div className="font-display font-bold text-base text-ink-primary">
                          {cat.label}
                        </div>
                        <div className="text-xs text-ink-muted font-mono mt-0.5">
                          {stat.count} item(s)
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Traffic KPI Row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
              <div className="glass-card p-5">
                <div className="flex items-center justify-between text-ink-muted text-xs font-mono uppercase">
                  <span>Total Visitors</span>
                  <Users className="w-4 h-4 text-violet-500" />
                </div>
                <div className="text-2xl sm:text-3xl font-display font-bold text-ink-primary mt-2">
                  {traffic?.total_visits ?? 0}
                </div>
                <div className="text-xs text-ink-muted mt-1">
                  {traffic?.unique_visitors ?? 0} unique • {traffic?.visits_24h ?? 0} today (24h)
                </div>
              </div>

              <div className="glass-card p-5">
                <div className="flex items-center justify-between text-ink-muted text-xs font-mono uppercase">
                  <span>Active Shares</span>
                  <Share2 className="w-4 h-4 text-brand-primary" />
                </div>
                <div className="text-2xl sm:text-3xl font-display font-bold text-ink-primary mt-2">
                  {traffic?.active_shares ?? 0}
                </div>
                <div className="text-xs text-ink-muted mt-1">
                  {traffic?.expired_shares ?? 0} expired awaiting wipe
                </div>
              </div>

              <div className="glass-card p-5">
                <div className="flex items-center justify-between text-ink-muted text-xs font-mono uppercase">
                  <span>Total Downloads</span>
                  <Download className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-2xl sm:text-3xl font-display font-bold text-ink-primary mt-2">
                  {traffic?.total_downloads ?? 0}
                </div>
                <div className="text-xs text-ink-muted mt-1">
                  {formatBytes(traffic?.total_downloaded_bytes || 0, 1)} served
                </div>
              </div>

              <div className="glass-card p-5">
                <div className="flex items-center justify-between text-ink-muted text-xs font-mono uppercase">
                  <span>Uploaded Volume</span>
                  <HardDrive className="w-4 h-4 text-sky-500" />
                </div>
                <div className="text-2xl sm:text-3xl font-display font-bold text-ink-primary mt-2">
                  {formatBytes(traffic?.total_uploaded_bytes || 0, 1)}
                </div>
                <div className="text-xs text-ink-muted mt-1">
                  {traffic?.total_shares ?? 0} total share records
                </div>
              </div>

              <div className="glass-card p-5">
                <div className="flex items-center justify-between text-ink-muted text-xs font-mono uppercase">
                  <span>Live Note Rooms</span>
                  <Radio className="w-4 h-4 text-brand-secondary" />
                </div>
                <div className="text-2xl sm:text-3xl font-display font-bold text-ink-primary mt-2">
                  {traffic?.total_notes ?? 0}
                </div>
                <div className="text-xs text-ink-muted mt-1">
                  {health?.active_socket_connections ?? 0} active socket clients
                </div>
              </div>
            </div>

            {/* 24h Traffic Bar Chart + Health & Quick Clean */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 glass-card p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-display font-bold text-ink-primary flex items-center gap-2">
                      <Activity className="w-5 h-5 text-brand-primary" /> 24-Hour Traffic Activity
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Hourly uploads, downloads, and collaborative note creations
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono">
                    <span className="flex items-center gap-1.5 text-ink-secondary">
                      <span className="w-2.5 h-2.5 rounded-sm bg-brand-primary" /> Uploads
                    </span>
                    <span className="flex items-center gap-1.5 text-ink-secondary">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Downloads
                    </span>
                  </div>
                </div>

                <div className="h-48 flex items-end gap-1.5 pt-4 overflow-x-auto">
                  {hourlySeries.map((bucket) => {
                    const upH = Math.max(4, Math.round((bucket.uploads / maxSeriesVal) * 100));
                    const dlH = Math.max(4, Math.round((bucket.downloads / maxSeriesVal) * 100));
                    return (
                      <div
                        key={bucket.label}
                        className="flex-1 min-w-[14px] flex flex-col items-center gap-1.5 group"
                        title={`${bucket.label} — Uploads: ${bucket.uploads}, Downloads: ${bucket.downloads}, Notes: ${bucket.notes}`}
                      >
                        <div className="w-full h-36 flex items-end justify-center gap-0.5">
                          <div
                            className="w-1/2 rounded-t-md bg-brand-primary/85 group-hover:bg-brand-primary transition-all"
                            style={{ height: `${upH}%` }}
                          />
                          <div
                            className="w-1/2 rounded-t-md bg-emerald-500/85 group-hover:bg-emerald-500 transition-all"
                            style={{ height: `${dlH}%` }}
                          />
                        </div>
                        <span className="text-[9px] font-mono text-ink-muted hidden sm:block">
                          {bucket.label.slice(0, 2)}
                        </span>
                      </div>
                    );
                  })}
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

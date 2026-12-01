import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload,
  X,
  Check,
  Lock,
  Clock,
  ShieldCheck,
  Copy,
  Send,
  Download,
  Gauge,
  File as FileIcon,
  Timer,
  HardDrive,
  Eye,
  EyeOff,
  ClipboardPaste,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { fileApi, API_BASE_URL } from '../utils/api';
import { formatBytes, formatCountdown, formatEta, formatSpeed } from '../utils/format';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { SegmentedRing } from '../components/SegmentedRing';
import { useToastStore } from '../components/Toast';

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB

const FileUpload = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const showToast = useToastStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<'send' | 'receive'>('send');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');

  // Real-time transfer telemetry
  const [progress, setProgress] = useState(0);
  const [bytesTransferred, setBytesTransferred] = useState(0);
  const [transferSpeed, setTransferSpeed] = useState(0);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);

  const [shareResult, setShareResult] = useState<{ url: string; token: string; expiresAt: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  const speedRef = useRef({
    startTime: 0,
    lastTime: 0,
    lastBytes: 0,
    emaSpeed: 0,
  });

  const receiveCode = otpDigits.join('');

  useEffect(() => {
    const codeParam = searchParams.get('code');
    if (codeParam) {
      const cleaned = codeParam.replace(/\D/g, '').slice(0, 6);
      setActiveTab('receive');
      setOtpDigits(cleaned.padEnd(6, '').split('').slice(0, 6));
    }
  }, [searchParams]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (uploadStatus === 'success' && shareResult?.expiresAt) {
      const expiryTime = new Date(shareResult.expiresAt).getTime();

      const updateTimer = () => {
        const now = Date.now();
        const diff = Math.max(0, Math.floor((expiryTime - now) / 1000));
        setTimeLeft(diff);

        if (diff <= 0) {
          setUploadStatus('idle');
          setFile(null);
          setProgress(0);
          setBytesTransferred(0);
          setTransferSpeed(0);
          setEtaSeconds(null);
          setShareResult(null);
          setTimeLeft(null);
          setPassword('');
        }
      };

      updateTimer();
      interval = setInterval(updateTimer, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [uploadStatus, shareResult]);

  const handleSelectedFile = (selected: File) => {
    if (selected.size > 1024 * 1024 * 1024) {
      showToast('Maximum file size is 1 GB.', 'error');
      return;
    }
    setFile(selected);
    setErrorMessage('');
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectedFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const updateRealtimeTelemetry = (totalUploaded: number, totalSize: number) => {
    const now = performance.now();
    const state = speedRef.current;

    const clampedUploaded = Math.min(totalUploaded, totalSize);
    const pct = totalSize > 0 ? Math.min(99, Math.round((clampedUploaded / totalSize) * 100)) : 0;
    setBytesTransferred(clampedUploaded);
    setProgress(pct);

    const dtMs = now - state.lastTime;
    if (dtMs >= 200) {
      const deltaBytes = Math.max(0, clampedUploaded - state.lastBytes);
      const instantSpeed = (deltaBytes / dtMs) * 1000;
      const smoothed =
        state.emaSpeed > 0
          ? state.emaSpeed * 0.65 + instantSpeed * 0.35
          : instantSpeed;

      state.lastTime = now;
      state.lastBytes = clampedUploaded;
      state.emaSpeed = smoothed;

      const elapsedTotalSec = Math.max(0.1, (now - state.startTime) / 1000);
      const effectiveSpeed = smoothed > 0 ? smoothed : clampedUploaded / elapsedTotalSec;
      setTransferSpeed(effectiveSpeed);

      const remaining = Math.max(0, totalSize - clampedUploaded);
      setEtaSeconds(effectiveSpeed > 0 ? remaining / effectiveSpeed : null);
    }
  };

  const startUpload = async () => {
    if (!file) return;

    setUploadStatus('uploading');
    setProgress(0);
    setBytesTransferred(0);
    setTransferSpeed(0);
    setEtaSeconds(null);
    setErrorMessage('');

    const now = performance.now();
    speedRef.current = {
      startTime: now,
      lastTime: now,
      lastBytes: 0,
      emaSpeed: 0,
    };

    try {
      const initRes = await fileApi.initUpload({
        name: file.name,
        size: file.size,
        mime: file.type || 'application/octet-stream',
      });
      const { file_id } = initRes.data;

      const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      let completedBytes = 0;

      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, file.size);
        const chunk = file.slice(start, end);
        const chunkBytes = end - start;

        await fileApi.uploadChunk(file_id, i, chunk, (loadedInChunk) => {
          const cappedChunkLoaded = Math.min(loadedInChunk, chunkBytes);
          updateRealtimeTelemetry(completedBytes + cappedChunkLoaded, file.size);
        });

        completedBytes += chunkBytes;
        updateRealtimeTelemetry(completedBytes, file.size);
      }

      setProgress(100);
      setBytesTransferred(file.size);
      setEtaSeconds(0);

      const finalizeRes = await fileApi.finalizeUpload(file_id, {
        total_chunks: totalChunks,
        password: password || undefined,
        expires_in: 10,
      });

      const token = finalizeRes.data.share_token;
      const shareUrl = `${window.location.origin}/share?code=${token}`;
      const serverExpiresAt = finalizeRes.data.expires_at;
      const expiresAtUTC = serverExpiresAt.endsWith('Z') ? serverExpiresAt : `${serverExpiresAt}Z`;

      setShareResult({
        url: shareUrl,
        token,
        expiresAt: expiresAtUTC,
      });
      setUploadStatus('success');
      showToast('File uploaded and ready to share!');
    } catch (err: any) {
      const msg =
        err.response?.data?.error ||
        err.message ||
        'An unexpected error occurred during upload.';
      setErrorMessage(msg);
      setUploadStatus('error');
      showToast(msg, 'error');
    }
  };

  const copyToClipboard = async (textToCopy: string, label = 'Link') => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      showToast(`${label} copied to clipboard!`);
    } catch {
      showToast('Could not copy automatically.', 'error');
    }
  };

  const handleOtpChange = (index: number, rawValue: string) => {
    const digits = rawValue.replace(/\D/g, '');
    if (!digits) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (digits.length > 1) {
      const pasted = digits.slice(0, 6).split('');
      const next = Array.from({ length: 6 }, (_, i) => pasted[i] || '');
      setOtpDigits(next);
      const focusIdx = Math.min(5, pasted.length - 1);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = digits;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text');
    const match = text.match(/(\d{6})/);
    const digits = match ? match[1] : text.replace(/\D/g, '').slice(0, 6);
    if (digits) {
      const next = Array.from({ length: 6 }, (_, i) => digits[i] || '');
      setOtpDigits(next);
      const focusIdx = Math.min(5, digits.length - 1);
      otpRefs.current[focusIdx]?.focus();
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const match = text.match(/(\d{6})/);
      const digits = match ? match[1] : text.replace(/\D/g, '').slice(0, 6);
      if (digits.length > 0) {
        const next = Array.from({ length: 6 }, (_, i) => digits[i] || '');
        setOtpDigits(next);
        showToast('Code pasted!');
      } else {
        showToast('No 6-digit code found in clipboard.', 'info');
      }
    } catch {
      showToast('Clipboard access unavailable.', 'error');
    }
  };

  const handleReceive = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (receiveCode.length === 6) {
      navigate(`/s/${receiveCode}`);
    }
  };

  const fileExt = file?.name.includes('.')
    ? file.name.split('.').pop()?.toUpperCase().slice(0, 5)
    : 'FILE';

  return (
    <div className="pt-28 sm:pt-32 px-4 sm:px-6 pb-16 max-w-4xl mx-auto">
      {/* Page Title & Quick Capability Strip */}
      <div className="text-center mb-6 sm:mb-8">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-mono font-bold uppercase tracking-wider mb-3">
          <Sparkles className="w-3.5 h-3.5" /> Encrypted Ephemeral Transfer
        </div>
        <h1 className="text-3xl sm:text-4xl font-display font-bold text-ink-primary">
          Send &amp; Receive Files Instantly
        </h1>
        <div className="flex flex-wrap items-center justify-center gap-2 mt-3 text-xs font-mono text-ink-muted">
          <span className="px-3 py-1 rounded-full bg-surface-card border border-glass-border">
            Up to 1 GB
          </span>
          <span className="px-3 py-1 rounded-full bg-surface-card border border-glass-border">
            10-Min Auto Wipe
          </span>
          <span className="px-3 py-1 rounded-full bg-surface-card border border-glass-border">
            Realtime MB/s Telemetry
          </span>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card overflow-hidden"
      >
        {/* High-Contrast Segmented Send / Receive Switcher */}
        <div
          className="p-3 sm:p-4 border-b border-glass-border"
          style={{ backgroundColor: 'rgba(var(--bg-muted-rgb), 0.45)' }}
        >
          <div
            className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl border border-glass-border max-w-md mx-auto shadow-inner"
            style={{ backgroundColor: 'rgb(var(--bg-card-rgb))' }}
          >
            <button
              type="button"
              onClick={() => {
                setActiveTab('send');
                setSearchParams({});
              }}
              className="relative py-2.5 px-4 rounded-xl font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
              style={{
                color:
                  activeTab === 'send'
                    ? 'var(--pill-active-text)'
                    : 'rgb(var(--text-secondary-rgb))',
              }}
            >
              {activeTab === 'send' && (
                <motion.span
                  layoutId="share-tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl shadow-md"
                  style={{ backgroundColor: 'rgb(var(--bg-pill-rgb))' }}
                />
              )}
              <Send className="w-4 h-4 relative z-10" />
              <span className="relative z-10">Send File</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('receive')}
              className="relative py-2.5 px-4 rounded-xl font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
              style={{
                color:
                  activeTab === 'receive'
                    ? 'var(--pill-active-text)'
                    : 'rgb(var(--text-secondary-rgb))',
              }}
            >
              {activeTab === 'receive' && (
                <motion.span
                  layoutId="share-tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl shadow-md"
                  style={{ backgroundColor: 'rgb(var(--bg-pill-rgb))' }}
                />
              )}
              <Download className="w-4 h-4 relative z-10" />
              <span className="relative z-10">Receive File</span>
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-8">
          <AnimatePresence mode="wait">
            {activeTab === 'send' ? (
              <motion.div
                key="send"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.2 }}
              >
                {uploadStatus === 'idle' && (
                  <div className="space-y-6">
                    {/* Dropzone */}
                    <div
                      onClick={() => document.getElementById('file-input')?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`group relative border-2 border-dashed rounded-3xl p-7 sm:p-11 text-center transition-all cursor-pointer ${
                        isDragging
                          ? 'border-brand-primary bg-brand-primary/10 scale-[1.01]'
                          : 'border-glass-border hover:border-brand-primary/60'
                      }`}
                      style={
                        !isDragging
                          ? { backgroundColor: 'rgba(var(--bg-muted-rgb), 0.35)' }
                          : undefined
                      }
                    >
                      <input
                        id="file-input"
                        type="file"
                        className="hidden"
                        onChange={onFileChange}
                      />

                      {file ? (
                        <div className="max-w-md mx-auto rounded-2xl p-4 border border-glass-border shadow-sm flex items-center justify-between gap-3 text-left"
                             style={{ backgroundColor: 'rgb(var(--bg-card-rgb))' }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-xl bg-brand-primary/12 border border-brand-primary/25 text-brand-primary flex flex-col items-center justify-center flex-shrink-0">
                              <FileIcon className="w-4 h-4" />
                              <span className="text-[9px] font-mono font-bold mt-0.5">{fileExt}</span>
                            </div>
                            <div className="min-w-0">
                              <p className="font-display font-bold text-sm sm:text-base text-ink-primary truncate">
                                {file.name}
                              </p>
                              <p className="text-xs font-mono text-ink-muted">
                                {formatBytes(file.size)} • {Math.max(1, Math.ceil(file.size / CHUNK_SIZE))} chunk(s)
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFile(null);
                            }}
                            className="p-2 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-colors flex-shrink-0"
                            aria-label="Remove selected file"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <motion.div
                            animate={{ y: [0, -4, 0] }}
                            transition={{ repeat: Infinity, duration: 2.8, ease: 'easeInOut' }}
                            className="w-16 h-16 rounded-2xl bg-brand-primary/12 border border-brand-primary/25 text-brand-primary flex items-center justify-center mx-auto mb-4 group-hover:scale-105 transition-transform"
                          >
                            <Upload className="w-7 h-7" />
                          </motion.div>
                          <p className="text-lg sm:text-xl font-display font-bold text-ink-primary">
                            Click or Drag &amp; Drop a File Here
                          </p>
                          <p className="text-xs sm:text-sm text-ink-muted mt-1.5">
                            Supports documents, media, code &amp; archives up to 1 GB
                          </p>
                          <span className="inline-flex items-center gap-1.5 mt-4 px-4 py-1.5 rounded-full text-xs font-semibold bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                            Browse Device Files
                          </span>
                        </>
                      )}
                    </div>

                    {/* Options Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-xs sm:text-sm font-semibold text-ink-primary flex items-center gap-2">
                          <Lock className="w-4 h-4 text-brand-primary" /> Passcode Protection (Optional)
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter optional password"
                            className="w-full bg-glass-black border border-glass-border rounded-2xl pl-4 pr-11 py-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink-primary"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs sm:text-sm font-semibold text-ink-primary flex items-center gap-2">
                          <Clock className="w-4 h-4 text-brand-secondary" /> Ephemeral Auto-Wipe
                        </label>
                        <div className="w-full bg-glass-black border border-glass-border rounded-2xl px-4 py-3 text-sm text-ink-secondary flex items-center justify-between">
                          <span>Expires after download or 10 min</span>
                          <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-brand-primary/12 text-brand-primary">
                            10 MIN
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      disabled={!file}
                      onClick={startUpload}
                      className="w-full liquid-button py-4 text-base sm:text-lg disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      <Upload className="w-5 h-5" />
                      <span>{file ? 'Securely Upload File' : 'Select a File to Upload'}</span>
                    </button>
                  </div>
                )}

                {uploadStatus === 'uploading' && (
                  <div className="py-6 sm:py-10 text-center space-y-6">
                    <SegmentedRing
                      size={188}
                      dotCount={34}
                      percentage={progress}
                      centerLabel={`${progress}%`}
                      centerSublabel={formatSpeed(transferSpeed)}
                    />

                    <div>
                      <h3 className="text-lg sm:text-xl font-display font-bold text-ink-primary truncate max-w-md mx-auto">
                        Uploading {file?.name}
                      </h3>
                      <p className="text-xs sm:text-sm text-ink-muted mt-1">
                        Streaming 5 MB chunks &amp; verifying integrity...
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl mx-auto">
                      <div className="rounded-2xl bg-surface-muted/60 border border-glass-border p-3.5 flex items-center gap-3 text-left">
                        <div className="w-9 h-9 rounded-xl bg-brand-primary/15 text-brand-primary flex items-center justify-center flex-shrink-0">
                          <Gauge className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-[11px] font-mono uppercase text-ink-muted">Live Speed</div>
                          <div className="font-mono font-bold text-sm text-ink-primary">
                            {formatSpeed(transferSpeed)}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-surface-muted/60 border border-glass-border p-3.5 flex items-center gap-3 text-left">
                        <div className="w-9 h-9 rounded-xl bg-brand-secondary/15 text-brand-secondary flex items-center justify-center flex-shrink-0">
                          <HardDrive className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-[11px] font-mono uppercase text-ink-muted">Transferred</div>
                          <div className="font-mono font-bold text-sm text-ink-primary">
                            {formatBytes(bytesTransferred, 1)} / {formatBytes(file?.size || 0, 1)}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-surface-muted/60 border border-glass-border p-3.5 flex items-center gap-3 text-left">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center flex-shrink-0">
                          <Timer className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-[11px] font-mono uppercase text-ink-muted">ETA</div>
                          <div className="font-mono font-bold text-sm text-ink-primary">
                            {formatEta(etaSeconds)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {uploadStatus === 'success' && shareResult && (
                  <div className="space-y-6">
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-3 text-emerald-500">
                        <div className="w-11 h-11 bg-emerald-500/15 rounded-2xl flex items-center justify-center">
                          <Check className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-xl sm:text-2xl font-display font-bold text-ink-primary">
                            File Ready to Share
                          </h3>
                          <p className="text-xs text-ink-muted">
                            Avg speed: {formatSpeed(transferSpeed)}
                          </p>
                        </div>
                      </div>

                      {timeLeft !== null && (
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 font-mono font-bold text-sm">
                          <Clock className="w-4 h-4" />
                          <span>Expires in {formatCountdown(timeLeft)}</span>
                        </div>
                      )}
                    </div>

                    <div className="text-center p-6 rounded-3xl bg-surface-muted/55 border border-glass-border">
                      <p className="text-xs font-mono uppercase tracking-wider text-ink-muted mb-2">
                        Your 6-Digit Share Code (Tap to Copy)
                      </p>
                      <button
                        onClick={() => copyToClipboard(shareResult.token, 'Share code')}
                        className="text-4xl sm:text-6xl font-mono font-extrabold tracking-[0.25em] sm:tracking-[0.35em] text-brand-primary hover:opacity-85 transition-opacity pl-[0.25em]"
                      >
                        {shareResult.token}
                      </button>
                    </div>

                    <div className="space-y-4">
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          readOnly
                          value={shareResult.url}
                          className="flex-1 bg-glass-black border border-glass-border rounded-2xl px-4 py-3 text-brand-primary font-mono text-xs sm:text-sm focus:outline-none"
                        />
                        <button
                          onClick={() => copyToClipboard(shareResult.url, 'Share link')}
                          className="px-5 py-3 rounded-2xl pill-action-dark flex items-center justify-center gap-2 text-sm"
                        >
                          <Copy className="w-4 h-4" />
                          <span>Copy Link</span>
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 rounded-3xl bg-surface-muted/45 border border-glass-border">
                        <div className="text-center sm:text-left">
                          <h4 className="font-display font-bold text-ink-primary mb-1 flex items-center justify-center sm:justify-start gap-2">
                            <ShieldCheck className="w-5 h-5 text-emerald-500" />
                            Security Verified
                          </h4>
                          <p className="text-sm text-ink-muted">
                            Scan the QR code from another device to open the download immediately.
                          </p>
                        </div>
                        <div className="bg-white p-2.5 rounded-2xl flex-shrink-0 shadow-sm border border-slate-200">
                          <img
                            src={`${API_BASE_URL}/files/qrcodes/${shareResult.token}.png`}
                            alt="QR Code"
                            className="w-24 h-24 object-contain"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setUploadStatus('idle');
                        setFile(null);
                        setProgress(0);
                        setBytesTransferred(0);
                        setTransferSpeed(0);
                        setEtaSeconds(null);
                        setTimeLeft(null);
                        setPassword('');
                      }}
                      className="w-full py-3.5 rounded-2xl font-semibold text-sm bg-surface-muted hover:bg-glass-white border border-glass-border text-ink-primary transition-colors"
                    >
                      Upload Another File
                    </button>
                  </div>
                )}

                {uploadStatus === 'error' && (
                  <div className="text-center py-10 space-y-5">
                    <div className="w-16 h-16 bg-rose-500/15 rounded-full flex items-center justify-center mx-auto text-rose-500">
                      <X className="w-8 h-8" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-display font-bold text-rose-500">
                        Upload Failed
                      </h3>
                      <p className="text-sm text-ink-muted mt-2 max-w-md mx-auto">
                        {errorMessage}
                      </p>
                    </div>
                    <button
                      onClick={() => setUploadStatus('idle')}
                      className="liquid-button px-6 py-3 text-sm"
                    >
                      Try Again
                    </button>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="receive"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.2 }}
                className="py-6 sm:py-10"
              >
                <form onSubmit={handleReceive} className="max-w-md mx-auto text-center space-y-6">
                  <div className="w-16 h-16 bg-brand-secondary/12 border border-brand-secondary/25 rounded-2xl flex items-center justify-center mx-auto">
                    <Download className="w-8 h-8 text-brand-secondary" />
                  </div>
                  <div>
                    <h3 className="text-2xl sm:text-3xl font-display font-bold text-ink-primary mb-1.5">
                      Receive a Shared File
                    </h3>
                    <p className="text-sm text-ink-muted">
                      Enter or paste the 6-digit code shared by the sender.
                    </p>
                  </div>

                  {/* 6-Box Interactive OTP Input */}
                  <div className="grid grid-cols-6 gap-2 sm:gap-3">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={digit}
                        onChange={(e) => handleOtpChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        onPaste={handleOtpPaste}
                        aria-label={`Digit ${idx + 1}`}
                        placeholder="•"
                        className="w-full h-14 sm:h-16 text-center text-2xl sm:text-3xl font-mono font-bold bg-glass-black border-2 border-glass-border rounded-2xl focus:outline-none focus:border-brand-primary text-ink-primary placeholder:text-ink-muted/35 transition-all"
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handlePasteFromClipboard}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-surface-muted border border-glass-border text-ink-secondary hover:text-ink-primary transition-colors"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" /> Paste Code
                    </button>
                    {receiveCode.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOtpDigits(['', '', '', '', '', '']);
                          otpRefs.current[0]?.focus();
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold text-ink-muted hover:text-rose-500 transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={receiveCode.length !== 6}
                    className="w-full liquid-button py-4 text-base sm:text-lg disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <span>Retrieve File</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
};

export default FileUpload;

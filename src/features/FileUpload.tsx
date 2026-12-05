import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { io } from 'socket.io-client';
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
  ArrowRight,
  Plus,
  Layers,
  CheckCircle2,
  Volume2,
  Home,
  KeyRound,
  Shield,
} from 'lucide-react';
import axios from 'axios';
import QRCode from 'qrcode';
import { fileApi, API_BASE_URL } from '../utils/api';
import { formatBytes, formatCountdown, formatEta, formatSpeed } from '../utils/format';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { SegmentedRing } from '../components/SegmentedRing';
import { useToastStore } from '../components/Toast';
import { useConfirmModalStore } from '../store/useConfirmModalStore';
import { SplitFlapText } from '../components/SplitFlapText';
import { SixDigitCodeInput } from '../components/SixDigitCodeInput';
import { playSuccessChime, unlockAudio } from '../utils/sound';
import {
  createBaseIv,
  E2EE_HEADER_LEN,
  encryptFileChunk,
  generateE2EEKey,
  isWebCryptoAvailable,
} from '../utils/e2ee';

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB local chunk
const MAX_LOCAL_TOTAL_BYTES = 1024 * 1024 * 1024; // 1GB local limit

interface R2ConfigState {
  enabled: boolean;
  max_file_bytes: number;
  max_active_bytes: number;
  active_bytes: number;
  chunk_bytes: number;
}

const FileUpload = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const showToast = useToastStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<'send' | 'receive'>('send');
  const [receiveCode, setReceiveCode] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [files, setFiles] = useState<File[]>([]);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [e2eeEnabled, setE2eeEnabled] = useState(false);
  const [localQrDataUrl, setLocalQrDataUrl] = useState('');
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');

  // Real-time transfer telemetry across all queued files
  const [progress, setProgress] = useState(0);
  const [bytesTransferred, setBytesTransferred] = useState(0);
  const [totalBytesTarget, setTotalBytesTarget] = useState(0);
  const [transferSpeed, setTransferSpeed] = useState(0);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [currentFileLabel, setCurrentFileLabel] = useState('');
  const [isBundling, setIsBundling] = useState(false);

  const [shareResult, setShareResult] = useState<{
    url: string;
    token: string;
    expiresAt: string;
    fileCount: number;
    isE2ee?: boolean;
    e2eeKey?: string;
  } | null>(null);
  const [deliveredInfo, setDeliveredInfo] = useState<{
    fileName: string;
    downloadCount: number;
    downloadedAt: Date;
  } | null>(null);
  const [downloadStartedInfo, setDownloadStartedInfo] = useState<{
    fileName: string;
    startedAt: Date;
  } | null>(null);
  const [partialDownloads, setPartialDownloads] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [r2Config, setR2Config] = useState<R2ConfigState | null>(null);

  const speedRef = useRef({
    startTime: 0,
    lastTime: 0,
    lastBytes: 0,
    emaSpeed: 0,
  });

  const totalSelectedBytes = files.reduce((acc, f) => acc + f.size, 0);

  useEffect(() => {
    const { setActiveConnection, clearActiveConnection } = useConfirmModalStore.getState();
    if (uploadStatus === 'uploading') {
      setActiveConnection({
        featureName: 'File Transfer',
        routePrefix: '/share',
        details: 'A file upload is currently in progress.',
      });
    } else {
      clearActiveConnection('/share');
    }
    return () => clearActiveConnection('/share');
  }, [uploadStatus]);

  useEffect(() => {
    fileApi
      .getR2Config()
      .then((res) => setR2Config(res.data))
      .catch(() => setR2Config(null));
  }, []);

  useEffect(() => {
    const codeParam = searchParams.get('code');
    if (codeParam) {
      const cleaned = codeParam.replace(/\D/g, '').slice(0, 6);
      setActiveTab('receive');
      setReceiveCode(cleaned);
    }
  }, [searchParams]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (uploadStatus === 'success' && shareResult?.expiresAt && !deliveredInfo) {
      const expiryTime = new Date(shareResult.expiresAt).getTime();

      const updateTimer = () => {
        const now = Date.now();
        const diff = Math.max(0, Math.floor((expiryTime - now) / 1000));
        setTimeLeft(diff);

        if (diff <= 0) {
          setUploadStatus('idle');
          setFiles([]);
          setProgress(0);
          setBytesTransferred(0);
          setTotalBytesTarget(0);
          setTransferSpeed(0);
          setEtaSeconds(null);
          setShareResult(null);
          setDeliveredInfo(null);
          setPartialDownloads(0);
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
  }, [uploadStatus, shareResult, deliveredInfo]);

  // Listen in real time for when the recipient downloads the shared file/bundle
  useEffect(() => {
    if (uploadStatus !== 'success' || !shareResult?.token) return;

    const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
    const socket = io(socketUrl);
    const token = shareResult.token;

    socket.on('connect', () => {
      socket.emit('join_share', { token });
    });

    socket.on(
      'share_download_started',
      (data: { token: string; file_name: string; downloaded_at: string }) => {
        if (data.token !== token) return;
        setDownloadStartedInfo({
          fileName: data.file_name,
          startedAt: data.downloaded_at ? new Date(data.downloaded_at) : new Date(),
        });
        showToast(`Recipient started downloading "${data.file_name}"...`, 'info');
      }
    );

    socket.on(
      'share_downloaded',
      (data: {
        token: string;
        file_name: string;
        download_count: number;
        is_bundle_item: boolean;
        downloaded_at: string;
      }) => {
        if (data.token !== token) return;
        playSuccessChime();
        if (data.is_bundle_item) {
          setPartialDownloads((prev) => prev + 1);
          showToast(`Recipient downloaded "${data.file_name}"!`);
        } else {
          setDownloadStartedInfo(null);
          setDeliveredInfo({
            fileName: data.file_name,
            downloadCount: data.download_count || 1,
            downloadedAt: data.downloaded_at ? new Date(data.downloaded_at) : new Date(),
          });
          showToast('File received by recipient!');
        }
      }
    );

    return () => {
      if (socket.connected) {
        socket.emit('leave_share', { token });
      }
      socket.disconnect();
    };
  }, [uploadStatus, shareResult?.token, showToast]);

  const maxAllowedBytes =
    r2Config?.enabled && files.length <= 1
      ? Math.max(MAX_LOCAL_TOTAL_BYTES, r2Config.max_file_bytes)
      : MAX_LOCAL_TOTAL_BYTES;

  const isR2DirectTransfer =
    Boolean(r2Config?.enabled) && files.length === 1 && files[0].size > MAX_LOCAL_TOTAL_BYTES;

  const addSelectedFiles = (incoming: FileList | File[]) => {
    const incomingArr = Array.from(incoming);
    if (incomingArr.length === 0) return;

    const existingKeys = new Set(files.map((f) => `${f.name}-${f.size}-${f.lastModified}`));
    const merged = [...files];
    let runningBytes = totalSelectedBytes;

    for (const candidate of incomingArr) {
      const key = `${candidate.name}-${candidate.size}-${candidate.lastModified}`;
      if (existingKeys.has(key)) continue;

      const projectedCount = merged.length + 1;
      const effectiveCap =
        r2Config?.enabled && projectedCount === 1
          ? Math.max(MAX_LOCAL_TOTAL_BYTES, r2Config.max_file_bytes)
          : MAX_LOCAL_TOTAL_BYTES;

      if (runningBytes + candidate.size > effectiveCap) {
        const capLabel =
          projectedCount > 1
            ? 'Multi-file ZIP bundles are limited to 1 GB (single files up to 5 GB supported via R2 Cloud).'
            : `Single file size cannot exceed ${formatBytes(effectiveCap, 1)}.`;
        showToast(capLabel, 'error');
        break;
      }
      existingKeys.add(key);
      merged.push(candidate);
      runningBytes += candidate.size;
    }

    setFiles(merged);
    setErrorMessage('');
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addSelectedFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addSelectedFiles(e.dataTransfer.files);
    }
  };

  const removeFileAt = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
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
    if (files.length === 0) return;
    unlockAudio();

    const batchTotalBytes = files.reduce((acc, f) => acc + f.size, 0);
    setUploadStatus('uploading');
    setDeliveredInfo(null);
    setDownloadStartedInfo(null);
    setPartialDownloads(0);
    setProgress(0);
    setBytesTransferred(0);
    setTotalBytesTarget(batchTotalBytes);
    setTransferSpeed(0);
    setEtaSeconds(null);
    setIsBundling(false);
    setLocalQrDataUrl('');
    setErrorMessage('');

    const now = performance.now();
    speedRef.current = {
      startTime: now,
      lastTime: now,
      lastBytes: 0,
      emaSpeed: 0,
    };

    let activeR2Session: { object_key: string; upload_id: string } | null = null;

    try {
      let cryptoBundle: { key: CryptoKey; keyString: string } | null = null;
      if (e2eeEnabled) {
        cryptoBundle = await generateE2EEKey();
      }

      let finalizeData: any;

      if (isR2DirectTransfer) {
        const singleFile = files[0];
        setCurrentFileLabel(`${singleFile.name} (R2 Direct Cloud)`);

        const r2Init = await fileApi.initR2Upload({
          name: singleFile.name,
          size: singleFile.size,
          mime: singleFile.type || 'application/octet-stream',
          is_e2ee: Boolean(cryptoBundle),
        });
        const { object_key, upload_id, chunk_bytes } = r2Init.data;
        activeR2Session = { object_key, upload_id };
        const partSize = chunk_bytes || 16 * 1024 * 1024;
        const headerOffset = cryptoBundle ? E2EE_HEADER_LEN : 0;
        const totalParts = Math.max(1, Math.ceil((singleFile.size + headerOffset) / partSize));
        const baseIv = cryptoBundle ? createBaseIv() : null;

        const completedParts: { part_number: number; etag: string }[] = [];
        let uploadedBytes = 0;

        const BATCH_SIZE = 20;
        for (let batchStart = 1; batchStart <= totalParts; batchStart += BATCH_SIZE) {
          const partNumbers: number[] = [];
          for (let pn = batchStart; pn < Math.min(batchStart + BATCH_SIZE, totalParts + 1); pn++) {
            partNumbers.push(pn);
          }

          const signRes = await fileApi.signR2Parts({
            object_key,
            upload_id,
            part_numbers: partNumbers,
          });
          const signedList: { part_number: number; url: string }[] = signRes.data.parts || [];

          for (const signed of signedList) {
            const idx = signed.part_number - 1;
            const start =
              cryptoBundle && idx > 0 ? idx * partSize - E2EE_HEADER_LEN : idx * partSize;
            const end = Math.min(
              cryptoBundle && idx === 0 ? partSize - E2EE_HEADER_LEN : start + partSize,
              singleFile.size
            );
            const slice = singleFile.slice(start, end);
            const sliceBytes = Math.max(0, end - start);

            let payloadBlob: Blob = slice;
            if (cryptoBundle && baseIv) {
              const plainBuf = await slice.arrayBuffer();
              const encBytes = await encryptFileChunk(
                new Uint8Array(plainBuf),
                idx,
                cryptoBundle.key,
                baseIv,
                partSize,
                true
              );
              payloadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
            }

            const putRes = await axios.put(signed.url, payloadBlob, {
              headers: { 'Content-Type': 'application/octet-stream' },
              onUploadProgress: (evt) => {
                const loadedPart = Math.min(evt.loaded, sliceBytes);
                updateRealtimeTelemetry(uploadedBytes + loadedPart, singleFile.size);
              },
            });

            const etagHeader = putRes.headers?.etag || putRes.headers?.ETag;
            if (!etagHeader) {
              throw new Error(
                'R2 CORS must expose the ETag header (ExposeHeaders: ["ETag"]) to finalize multipart upload.'
              );
            }
            completedParts.push({ part_number: signed.part_number, etag: String(etagHeader) });
            uploadedBytes += sliceBytes;
            updateRealtimeTelemetry(uploadedBytes, singleFile.size);
          }
        }

        setBytesTransferred(singleFile.size);
        setEtaSeconds(0);

        const completeRes = await fileApi.completeR2Upload({
          object_key,
          upload_id,
          parts: completedParts,
          name: singleFile.name,
          size: singleFile.size,
          mime: singleFile.type || 'application/octet-stream',
          password: password || undefined,
          expires_in: 10,
          is_e2ee: Boolean(cryptoBundle),
        });
        activeR2Session = null;
        finalizeData = completeRes.data;
      } else {
        let completedBytesAcrossFiles = 0;
        const uploadedItems: { file_id: string; total_chunks: number }[] = [];

        for (let fIdx = 0; fIdx < files.length; fIdx++) {
          const currentFile = files[fIdx];
          setCurrentFileLabel(
            files.length > 1
              ? `File ${fIdx + 1} of ${files.length}: ${currentFile.name}`
              : currentFile.name
          );

          const initRes = await fileApi.initUpload({
            name: currentFile.name,
            size: currentFile.size,
            mime: currentFile.type || 'application/octet-stream',
          });
          const { file_id } = initRes.data;

          const baseIv = cryptoBundle ? createBaseIv() : null;
          const totalChunks = Math.max(1, Math.ceil(currentFile.size / CHUNK_SIZE));
          let completedBytesInFile = 0;

          for (let i = 0; i < totalChunks; i++) {
            const start = i * CHUNK_SIZE;
            const end = Math.min(start + CHUNK_SIZE, currentFile.size);
            const plainSlice = currentFile.slice(start, end);
            const chunkBytes = end - start;

            let payloadBlob: Blob = plainSlice;
            if (cryptoBundle && baseIv) {
              const plainBuf = await plainSlice.arrayBuffer();
              const encBytes = await encryptFileChunk(
                new Uint8Array(plainBuf),
                i,
                cryptoBundle.key,
                baseIv,
                CHUNK_SIZE
              );
              payloadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
            }

            await fileApi.uploadChunk(file_id, i, payloadBlob, (loadedInChunk) => {
              const cappedChunkLoaded = Math.min(loadedInChunk, chunkBytes);
              updateRealtimeTelemetry(
                completedBytesAcrossFiles + completedBytesInFile + cappedChunkLoaded,
                batchTotalBytes
              );
            });

            completedBytesInFile += chunkBytes;
            updateRealtimeTelemetry(
              completedBytesAcrossFiles + completedBytesInFile,
              batchTotalBytes
            );
          }

          completedBytesAcrossFiles += currentFile.size;
          uploadedItems.push({ file_id, total_chunks: totalChunks });
        }

        setBytesTransferred(batchTotalBytes);
        setEtaSeconds(0);

        if (uploadedItems.length === 1) {
          const res = await fileApi.finalizeUpload(uploadedItems[0].file_id, {
            total_chunks: uploadedItems[0].total_chunks,
            password: password || undefined,
            expires_in: 10,
            is_e2ee: Boolean(cryptoBundle),
          });
          finalizeData = res.data;
        } else {
          setIsBundling(true);
          const res = await fileApi.finalizeBundle({
            items: uploadedItems,
            password: password || undefined,
            expires_in: 10,
            is_e2ee: Boolean(cryptoBundle),
          });
          finalizeData = res.data;
          setIsBundling(false);
        }
      }

      setProgress(100);
      const token = finalizeData.share_token;
      const shareUrl = cryptoBundle
        ? `${window.location.origin}/s/${token}#key=${cryptoBundle.keyString}`
        : `${window.location.origin}/share?code=${token}`;

      if (cryptoBundle) {
        try {
          const qrUrl = await QRCode.toDataURL(shareUrl, {
            width: 240,
            margin: 2,
          });
          setLocalQrDataUrl(qrUrl);
        } catch {
          setLocalQrDataUrl('');
        }
      }

      const serverExpiresAt = finalizeData.expires_at;
      const expiresAtUTC = serverExpiresAt.endsWith('Z') ? serverExpiresAt : `${serverExpiresAt}Z`;

      setShareResult({
        url: shareUrl,
        token,
        expiresAt: expiresAtUTC,
        fileCount: files.length,
        isE2ee: Boolean(cryptoBundle),
        e2eeKey: cryptoBundle?.keyString,
      });
      setUploadStatus('success');
      showToast(
        files.length > 1
          ? `${files.length} files bundled and ready to share!`
          : 'File uploaded and ready to share!'
      );
    } catch (err: any) {
      if (activeR2Session) {
        fileApi.abortR2Upload(activeR2Session).catch(() => {});
      }
      setIsBundling(false);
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

  const handleReceive = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (receiveCode.length === 6) {
      navigate(`/s/${receiveCode}`);
    }
  };

  return (
    <div className="pt-28 sm:pt-32 px-4 sm:px-6 pb-16 max-w-4xl mx-auto">
      <div className="text-center mb-6 sm:mb-8">
        <div className="mb-3 flex justify-center">
          <SplitFlapText
            text="Single or Multi-File Transfer"
            // icon={<Sparkles className="w-3.5 h-3.5" />}
          />
        </div>
        <h1 className="text-3xl sm:text-4xl font-display font-bold text-ink-primary">
          Send &amp; Receive Files Instantly
        </h1>
        <div className="flex flex-wrap items-center justify-center gap-2 mt-3 text-xs font-mono text-ink-muted">
          <span className="px-3 py-1 rounded-full bg-surface-card border border-glass-border">
            Multiple Files Supported
          </span>
          <span className="px-3 py-1 rounded-full bg-surface-card border border-glass-border">
            {r2Config?.enabled
              ? `Up to ${formatBytes(r2Config.max_file_bytes, 0)} (R2 Direct)`
              : 'Up to 1 GB Total'}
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
              <span className="relative z-10">Send Files</span>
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
                    {/* Multi-File Dropzone */}
                    <div
                      onClick={() => document.getElementById('file-input')?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`group relative border-2 border-dashed rounded-3xl p-6 sm:p-10 text-center transition-all cursor-pointer ${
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
                        multiple
                        className="hidden"
                        onChange={onFileChange}
                      />

                      {files.length > 0 ? (
                        <div className="space-y-4 text-left" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-glass-border">
                            <div className="flex items-center gap-2">
                              <span className="w-8 h-8 rounded-xl bg-brand-primary/15 text-brand-primary flex items-center justify-center">
                                <Layers className="w-4 h-4" />
                              </span>
                              <div>
                                <p className="font-display font-bold text-sm text-ink-primary">
                                  {files.length} {files.length === 1 ? 'File' : 'Files'} Queued
                                </p>
                                <p className="text-[11px] font-mono text-ink-muted flex flex-wrap items-center gap-2">
                                  <span>
                                    Total: {formatBytes(totalSelectedBytes)} / {formatBytes(maxAllowedBytes, 0)}
                                  </span>
                                  {isR2DirectTransfer && (
                                    <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-500 font-bold">
                                      Cloudflare R2 Direct • Zero VPS Load
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => document.getElementById('file-input')?.click()}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand-primary/12 text-brand-primary hover:bg-brand-primary/20 transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add More
                              </button>
                              <button
                                type="button"
                                onClick={() => setFiles([])}
                                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-500 bg-rose-500/10 hover:bg-rose-500/20 transition-colors"
                              >
                                Clear All
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                            {files.map((item, idx) => {
                              const ext = item.name.includes('.')
                                ? item.name.split('.').pop()?.toUpperCase().slice(0, 5)
                                : 'FILE';
                              return (
                                <div
                                  key={`${item.name}-${item.size}-${idx}`}
                                  className="rounded-2xl p-3 border border-glass-border shadow-xs flex items-center justify-between gap-3"
                                  style={{ backgroundColor: 'rgb(var(--bg-card-rgb))' }}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-10 h-10 rounded-xl bg-brand-primary/12 border border-brand-primary/20 text-brand-primary flex flex-col items-center justify-center flex-shrink-0">
                                      <FileIcon className="w-3.5 h-3.5" />
                                      <span className="text-[8px] font-mono font-bold mt-0.5">
                                        {ext}
                                      </span>
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-display font-semibold text-sm text-ink-primary truncate">
                                        {item.name}
                                      </p>
                                      <p className="text-[11px] font-mono text-ink-muted">
                                        {formatBytes(item.size)}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeFileAt(idx)}
                                    className="p-1.5 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors flex-shrink-0"
                                    aria-label={`Remove ${item.name}`}
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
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
                            Click or Drag &amp; Drop One or Multiple Files
                          </p>
                          <p className="text-xs sm:text-sm text-ink-muted mt-1.5">
                            {r2Config?.enabled
                              ? `Multi-file bundles up to 1 GB, or single huge files up to ${formatBytes(r2Config.max_file_bytes, 0)} directly via Cloudflare R2`
                              : 'Select as many files as you need (up to 1 GB combined) into one share code'}
                          </p>
                          <span className="inline-flex items-center gap-1.5 mt-4 px-4 py-1.5 rounded-full text-xs font-semibold bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                            Browse Files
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

                    {/* End-to-End Client Encryption Toggle */}
                    <button
                      type="button"
                      onClick={() => {
                        if (!e2eeEnabled && !isWebCryptoAvailable()) {
                          showToast('E2EE requires HTTPS or localhost.', 'error');
                          return;
                        }
                        setE2eeEnabled((prev) => !prev);
                      }}
                      className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between gap-4 cursor-pointer ${
                        e2eeEnabled
                          ? 'bg-emerald-500/10 border-emerald-500/35'
                          : 'bg-glass-black border-glass-border hover:border-brand-primary/40'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                            e2eeEnabled
                              ? 'bg-emerald-500/20 text-emerald-500'
                              : 'bg-brand-primary/12 text-brand-primary'
                          }`}
                        >
                          <Shield className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-ink-primary">
                              End-to-End Client Encryption
                            </span>
                            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              AES-256-GCM • Zero-Knowledge
                            </span>
                          </div>
                          <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                            Encrypts file chunks inside your browser before upload. The decryption key stays in the share link (<span className="font-mono">#key=...</span>) and never reaches the server.
                          </p>
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex-shrink-0 ${
                          e2eeEnabled ? 'bg-emerald-500' : 'bg-surface-muted border border-glass-border'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            e2eeEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>

                    <button
                      disabled={files.length === 0}
                      onClick={startUpload}
                      className="w-full liquid-button py-4 text-base sm:text-lg disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      <Upload className="w-5 h-5" />
                      <span>
                        {files.length === 0
                          ? 'Select File(s) to Upload'
                          : files.length === 1
                          ? 'Securely Upload File'
                          : `Upload & Bundle ${files.length} Files`}
                      </span>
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
                      centerSublabel={isBundling ? 'Bundling ZIP...' : formatSpeed(transferSpeed)}
                    />

                    <div>
                      <h3 className="text-lg sm:text-xl font-display font-bold text-ink-primary truncate max-w-md mx-auto">
                        {isBundling
                          ? `Packing ${files.length} files into secure bundle...`
                          : currentFileLabel}
                      </h3>
                      <p className="text-xs sm:text-sm text-ink-muted mt-1">
                        {isR2DirectTransfer
                          ? 'Uploading 16 MB parts directly to Cloudflare R2 (Zero VPS bandwidth)...'
                          : 'Streaming 5 MB chunks & verifying integrity...'}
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
                            {formatBytes(bytesTransferred, 1)} / {formatBytes(totalBytesTarget, 1)}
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

                {uploadStatus === 'success' && shareResult && deliveredInfo && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94, y: 14 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    className="space-y-6"
                  >
                    <div className="relative pt-6 pb-6 px-4 text-center rounded-3xl bg-gradient-to-b from-emerald-500/18 via-emerald-500/6 to-transparent border border-emerald-500/20">
                      <div className="relative w-24 h-24 mx-auto mb-4 flex items-center justify-center">
                        <motion.div
                          initial={{ scale: 0.6, opacity: 0.7 }}
                          animate={{ scale: 1.5, opacity: 0 }}
                          transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut' }}
                          className="absolute inset-0 rounded-full bg-emerald-500/25"
                        />
                        <motion.div
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                          className="relative w-20 h-20 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/35 flex items-center justify-center"
                        >
                          <svg
                            className="w-10 h-10 text-white"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <motion.path
                              d="M5 13l4 4L19 7"
                              pathLength={100}
                              strokeDasharray={100}
                              initial={{ strokeDashoffset: 100 }}
                              animate={{ strokeDashoffset: 0 }}
                              transition={{ duration: 0.45, delay: 0.18, ease: 'easeOut' }}
                            />
                          </svg>
                        </motion.div>
                      </div>

                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-bold uppercase tracking-wider">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Received by Recipient
                      </span>
                      <h3 className="text-2xl sm:text-3xl font-display font-extrabold text-ink-primary mt-2">
                        Send Successful!
                      </h3>
                      <p className="text-xs sm:text-sm text-ink-muted mt-1">
                        Delivered at {deliveredInfo.downloadedAt.toLocaleTimeString()}
                      </p>
                    </div>

                    <div className="rounded-3xl bg-surface-muted/55 border border-glass-border p-5 space-y-3 text-sm">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-ink-muted text-xs font-mono uppercase">Payload</span>
                        <span className="font-display font-bold text-ink-primary text-right break-all">
                          {deliveredInfo.fileName}
                        </span>
                      </div>
                      <div className="border-t border-glass-border/60" />
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink-muted font-mono uppercase">Total Size</span>
                        <span className="font-mono font-bold text-ink-primary">
                          {formatBytes(totalBytesTarget)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink-muted font-mono uppercase">Share Code</span>
                        <span className="font-mono font-bold text-brand-primary">
                          #{shareResult.token}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
                      <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium">
                        <ShieldCheck className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                        <span>Recipient downloaded successfully. Server copy will auto-wipe.</span>
                      </div>
                      <button
                        type="button"
                        onClick={playSuccessChime}
                        className="p-2 rounded-xl bg-surface-card border border-glass-border text-ink-secondary hover:text-brand-primary transition-colors flex-shrink-0 cursor-pointer"
                        title="Replay sound"
                        aria-label="Replay sound"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setUploadStatus('idle');
                          setFiles([]);
                          setProgress(0);
                          setBytesTransferred(0);
                          setTotalBytesTarget(0);
                          setTransferSpeed(0);
                          setEtaSeconds(null);
                          setShareResult(null);
                          setLocalQrDataUrl('');
                          setDeliveredInfo(null);
                          setPartialDownloads(0);
                          setTimeLeft(null);
                          setPassword('');
                        }}
                        className="flex-1 liquid-button py-3.5 text-sm"
                      >
                        Send More Files
                      </button>
                      <Link to="/" className="flex-1 btn-secondary py-3.5 text-sm">
                        <Home className="w-4 h-4" />
                        <span>Back to Home</span>
                      </Link>
                    </div>
                  </motion.div>
                )}

                {uploadStatus === 'success' && shareResult && !deliveredInfo && (
                  <div className="space-y-6">
                    {downloadStartedInfo && (
                      <div className="p-3.5 rounded-2xl bg-brand-primary/12 border border-brand-primary/25 flex items-center justify-between gap-2 text-xs sm:text-sm text-brand-primary font-semibold">
                        <span className="flex items-center gap-2">
                          <Download className="w-4 h-4 animate-bounce flex-shrink-0" />
                          Recipient started downloading &ldquo;{downloadStartedInfo.fileName}&rdquo;...
                        </span>
                        <span className="text-[11px] font-mono opacity-80">
                          {downloadStartedInfo.startedAt.toLocaleTimeString()}
                        </span>
                      </div>
                    )}
                    {partialDownloads > 0 && (
                      <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-between gap-2 text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 font-semibold">
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                          Recipient downloaded {partialDownloads} file{partialDownloads > 1 ? 's' : ''} from this bundle!
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-3 text-emerald-500">
                        <div className="w-11 h-11 bg-emerald-500/15 rounded-2xl flex items-center justify-center">
                          <Check className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-xl sm:text-2xl font-display font-bold text-ink-primary">
                            {shareResult.fileCount > 1
                              ? `${shareResult.fileCount} Files Ready to Share`
                              : 'File Ready to Share'}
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
                            {shareResult.isE2ee ? 'Zero-Knowledge E2EE Active' : 'Security Verified'}
                          </h4>
                          <p className="text-sm text-ink-muted">
                            {shareResult.isE2ee
                              ? 'This QR code includes the client decryption key locally—the server never saw it.'
                              : 'Scan the QR code from another device to download all shared files.'}
                          </p>
                        </div>
                        <div className="bg-white p-2.5 rounded-2xl flex-shrink-0 shadow-sm border border-slate-200">
                          <img
                            src={
                              shareResult.isE2ee && localQrDataUrl
                                ? localQrDataUrl
                                : `${API_BASE_URL}/files/qrcodes/${shareResult.token}.png`
                            }
                            alt="QR Code"
                            className="w-24 h-24 object-contain"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        </div>
                      </div>

                      {shareResult.isE2ee && shareResult.e2eeKey && (
                        <div className="p-4 rounded-2xl bg-emerald-500/8 border border-emerald-500/25 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                              <KeyRound className="w-3.5 h-3.5" /> Client Decryption Key
                            </span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(shareResult.e2eeKey!, 'Decryption key')}
                              className="text-xs font-semibold text-brand-primary hover:underline inline-flex items-center gap-1"
                            >
                              <Copy className="w-3 h-3" /> Copy Key
                            </button>
                          </div>
                          <p className="font-mono text-xs text-ink-primary break-all bg-glass-black px-3 py-2 rounded-xl border border-glass-border">
                            {shareResult.e2eeKey}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            Share the full link or QR code above for 1-click unlock. If sending only the 6-digit code, also share this key.
                          </p>
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => {
                        setUploadStatus('idle');
                        setFiles([]);
                        setProgress(0);
                        setBytesTransferred(0);
                        setTotalBytesTarget(0);
                        setTransferSpeed(0);
                        setEtaSeconds(null);
                        setShareResult(null);
                        setLocalQrDataUrl('');
                        setDeliveredInfo(null);
                        setPartialDownloads(0);
                        setTimeLeft(null);
                        setPassword('');
                      }}
                      className="w-full py-3.5 text-sm btn-secondary"
                    >
                      Share More Files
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
                      Receive Shared Files
                    </h3>
                    <p className="text-sm text-ink-muted">
                      Enter or paste the 6-digit code shared by the sender.
                    </p>
                  </div>

                  {/* 6-Box Interactive OTP Input */}
                  <SixDigitCodeInput
                    value={receiveCode}
                    onChange={setReceiveCode}
                  />

                  <button
                    type="submit"
                    disabled={receiveCode.length !== 6}
                    className="w-full liquid-button py-4 text-base sm:text-lg disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <span>Retrieve Files</span>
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

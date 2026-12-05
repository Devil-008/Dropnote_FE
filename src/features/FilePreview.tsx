import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Download,
  Lock,
  File as FileIcon,
  Clock,
  HardDrive,
  ShieldCheck,
  Gauge,
  Timer,
  Loader2,
  ArrowLeft,
  Layers,
  Archive,
  KeyRound,
} from 'lucide-react';
import { fileApi } from '../utils/api';
import { formatBytes, formatEta, formatSpeed } from '../utils/format';
import { SegmentedRing } from '../components/SegmentedRing';
import { useToastStore } from '../components/Toast';
import { playSuccessChime, unlockAudio } from '../utils/sound';
import {
  DownloadSuccessDetails,
  DownloadSuccessView,
} from '../components/DownloadSuccessView';
import {
  decryptBundleZipBuffer,
  decryptFileBuffer,
  extractKeyFromHash,
  importE2EEKey,
  streamDecryptResponse,
} from '../utils/e2ee';

interface BundleFileItem {
  index: number;
  name: string;
  size: number;
  mime: string;
}

const FilePreview = () => {
  const { token } = useParams<{ token: string }>();
  const showToast = useToastStore((s) => s.showToast);

  const [info, setInfo] = useState<any>(null);
  const [password, setPassword] = useState('');
  const [e2eeKey, setE2eeKey] = useState(() => extractKeyFromHash(window.location.hash));
  const [decrypting, setDecrypting] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [downloading, setDownloading] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [dlProgress, setDlProgress] = useState(0);
  const [dlBytes, setDlBytes] = useState(0);
  const [dlSpeed, setDlSpeed] = useState(0);
  const [dlEta, setDlEta] = useState<number | null>(null);
  const [r2BrowserStarted, setR2BrowserStarted] = useState(false);
  const [successDetails, setSuccessDetails] = useState<DownloadSuccessDetails | null>(null);

  const autoTriggeredRef = useRef(false);
  const dlSpeedRef = useRef({
    startTime: 0,
    lastTime: 0,
    lastBytes: 0,
    emaSpeed: 0,
  });

  useEffect(() => {
    if (token) {
      fileApi
        .getShareInfo(token)
        .then((res) => setInfo(res.data))
        .catch(() => setError('File not found or has already expired.'))
        .finally(() => setLoading(false));
    }
  }, [token]);

  const triggerDownload = useCallback(
    async (fileIndex?: number, overrideName?: string, overrideSize?: number) => {
      if (!token || !info || downloading) return;
      unlockAudio();

      let importedKey: CryptoKey | null = null;
      if (info.is_e2ee) {
        if (!e2eeKey.trim()) {
          const msg = 'Decryption key is required to unlock this encrypted file.';
          setError(msg);
          showToast(msg, 'error');
          return;
        }
        try {
          importedKey = await importE2EEKey(e2eeKey);
        } catch {
          const msg = 'Invalid decryption key format.';
          setError(msg);
          showToast(msg, 'error');
          return;
        }
      }

      setDownloading(true);
      setDecrypting(false);
      setR2BrowserStarted(false);
      setActiveIndex(fileIndex ?? null);
      setDlProgress(0);
      setDlBytes(0);
      setDlSpeed(0);
      setDlEta(null);
      setError('');

      const now = performance.now();
      dlSpeedRef.current = {
        startTime: now,
        lastTime: now,
        lastBytes: 0,
        emaSpeed: 0,
      };

      try {
        if (info.storage_provider === 'r2') {
          const r2Res = await fileApi.requestR2DownloadUrl(token, password);
          const { download_url, file_name, size } = r2Res.data || {};
          if (!download_url) {
            throw new Error('Could not generate cloud download link.');
          }

          if (info.is_e2ee && importedKey) {
            let diskWritable: FileSystemWritableFileStream | null = null;
            if (typeof window !== 'undefined' && typeof (window as any).showSaveFilePicker === 'function') {
              try {
                const handle = await (window as any).showSaveFilePicker({
                  suggestedName: file_name || info.name || 'download',
                });
                diskWritable = await handle.createWritable();
              } catch (pickerErr: any) {
                if (pickerErr?.name === 'AbortError') {
                  setDownloading(false);
                  setActiveIndex(null);
                  return;
                }
                diskWritable = null;
              }
            }

            const resp = await fetch(download_url);
            if (!resp.ok) {
              if (diskWritable) await diskWritable.abort().catch(() => {});
              throw new Error(`Cloud download failed (${resp.status}).`);
            }

            const expectedTotal = Number(resp.headers.get('Content-Length') || 0) || size || info.size || 0;
            const memoryChunks: BlobPart[] = [];
            setDecrypting(true);

            try {
              await streamDecryptResponse(resp, importedKey, async (plainChunk, totalLoaded) => {
                if (diskWritable) {
                  const writeBuf = new Uint8Array(plainChunk.length);
                  writeBuf.set(plainChunk);
                  await diskWritable.write(writeBuf);
                } else {
                  const copy = new Uint8Array(plainChunk.length);
                  copy.set(plainChunk);
                  memoryChunks.push(copy);
                }

                const pct =
                  expectedTotal > 0 ? Math.min(99, Math.round((totalLoaded / expectedTotal) * 100)) : 0;
                setDlBytes(totalLoaded);
                setDlProgress(pct);
                const tNow = performance.now();
                const st = dlSpeedRef.current;
                const dtMs = tNow - st.lastTime;
                if (dtMs >= 150) {
                  const dBytes = Math.max(0, totalLoaded - st.lastBytes);
                  const instant = (dBytes / dtMs) * 1000;
                  const smoothed = st.emaSpeed > 0 ? st.emaSpeed * 0.65 + instant * 0.35 : instant;
                  st.lastTime = tNow;
                  st.lastBytes = totalLoaded;
                  st.emaSpeed = smoothed;
                  const elapsedSec = Math.max(0.1, (tNow - st.startTime) / 1000);
                  const eff = smoothed > 0 ? smoothed : totalLoaded / elapsedSec;
                  setDlSpeed(eff);
                  if (expectedTotal > 0 && eff > 0) {
                    setDlEta(Math.max(0, expectedTotal - totalLoaded) / eff);
                  }
                }
              });

              if (diskWritable) {
                await diskWritable.close();
              } else {
                const outBlob = new Blob(memoryChunks);
                const blobUrl = window.URL.createObjectURL(outBlob);
                const link = document.createElement('a');
                link.href = blobUrl;
                link.setAttribute('download', file_name || info.name);
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.URL.revokeObjectURL(blobUrl);
              }
            } catch (streamErr) {
              if (diskWritable) await diskWritable.abort().catch(() => {});
              throw streamErr;
            } finally {
              setDecrypting(false);
            }

            setDlProgress(100);
            setDlEta(0);
            fileApi.confirmR2Downloaded(token).catch(() => {});
          } else {
            let diskWritable: FileSystemWritableFileStream | null = null;
            if (typeof window !== 'undefined' && typeof (window as any).showSaveFilePicker === 'function') {
              try {
                const handle = await (window as any).showSaveFilePicker({
                  suggestedName: file_name || info.name || 'download',
                });
                diskWritable = await handle.createWritable();
              } catch (pickerErr: any) {
                if (pickerErr?.name === 'AbortError') {
                  setDownloading(false);
                  setActiveIndex(null);
                  return;
                }
                diskWritable = null;
              }
            }

            if (diskWritable) {
              const resp = await fetch(download_url);
              if (!resp.ok || !resp.body) {
                await diskWritable.abort().catch(() => {});
                throw new Error(`Cloud download failed (${resp.status}).`);
              }

              const expectedTotal = Number(resp.headers.get('Content-Length') || 0) || size || info.size || 0;
              const reader = resp.body.getReader();
              let totalLoaded = 0;

              try {
                while (true) {
                  const { value, done } = await reader.read();
                  if (done) break;
                  if (value && value.length > 0) {
                    const writeBuf = new Uint8Array(value.length);
                    writeBuf.set(value);
                    await diskWritable.write(writeBuf);
                    totalLoaded += value.length;

                    const pct =
                      expectedTotal > 0 ? Math.min(99, Math.round((totalLoaded / expectedTotal) * 100)) : 0;
                    setDlBytes(totalLoaded);
                    setDlProgress(pct);
                    const tNow = performance.now();
                    const st = dlSpeedRef.current;
                    const dtMs = tNow - st.lastTime;
                    if (dtMs >= 150) {
                      const dBytes = Math.max(0, totalLoaded - st.lastBytes);
                      const instant = (dBytes / dtMs) * 1000;
                      const smoothed = st.emaSpeed > 0 ? st.emaSpeed * 0.65 + instant * 0.35 : instant;
                      st.lastTime = tNow;
                      st.lastBytes = totalLoaded;
                      st.emaSpeed = smoothed;
                      const elapsedSec = Math.max(0.1, (tNow - st.startTime) / 1000);
                      const eff = smoothed > 0 ? smoothed : totalLoaded / elapsedSec;
                      setDlSpeed(eff);
                      if (expectedTotal > 0 && eff > 0) {
                        setDlEta(Math.max(0, expectedTotal - totalLoaded) / eff);
                      }
                    }
                  }
                }
                await diskWritable.close();
              } catch (streamErr) {
                await diskWritable.abort().catch(() => {});
                throw streamErr;
              }

              setDlProgress(100);
              setDlEta(0);
              fileApi.confirmR2Downloaded(token).catch(() => {});
            } else {
              // Fallback for browsers without File System Access API: hand off to native download manager
              // without falsely marking 100% complete on page.
              const link = document.createElement('a');
              link.href = download_url;
              link.setAttribute('download', file_name || info.name);
              document.body.appendChild(link);
              link.click();
              link.remove();
              setR2BrowserStarted(true);
              showToast(`Download started in your browser for ${file_name || info.name}!`, 'info');
              return;
            }
          }

          playSuccessChime();
          const targetName = file_name || info.name;
          setSuccessDetails({
            fileName: targetName,
            fileSize: size || info.size || 0,
            speedBps: dlSpeedRef.current.emaSpeed || 0,
            token,
            completedAt: new Date(),
            isBundle: false,
            isBundleItem: false,
          });
          showToast(`Downloaded ${targetName} directly from Cloudflare R2!`);
          return;
        }

        const res = await fileApi.downloadFile(
          token,
          password,
          (loaded, total) => {
            const expectedTotal = total || overrideSize || info.size || 0;
            const pct =
              expectedTotal > 0 ? Math.min(99, Math.round((loaded / expectedTotal) * 100)) : 0;
            setDlBytes(loaded);
            setDlProgress(pct);

            const tNow = performance.now();
            const st = dlSpeedRef.current;
            const dtMs = tNow - st.lastTime;
            if (dtMs >= 150) {
              const dBytes = Math.max(0, loaded - st.lastBytes);
              const instant = (dBytes / dtMs) * 1000;
              const smoothed = st.emaSpeed > 0 ? st.emaSpeed * 0.65 + instant * 0.35 : instant;
              st.lastTime = tNow;
              st.lastBytes = loaded;
              st.emaSpeed = smoothed;

              const elapsedSec = Math.max(0.1, (tNow - st.startTime) / 1000);
              const eff = smoothed > 0 ? smoothed : loaded / elapsedSec;
              setDlSpeed(eff);
              if (expectedTotal > 0 && eff > 0) {
                setDlEta(Math.max(0, expectedTotal - loaded) / eff);
              }
            }
          },
          fileIndex
        );

        setDlProgress(100);
        setDlEta(0);

        let outputBlob: Blob;
        if (info.is_e2ee && importedKey) {
          setDecrypting(true);
          const encryptedBuf =
            res.data instanceof Blob ? await res.data.arrayBuffer() : res.data;
          const plainBytes =
            info.is_bundle && fileIndex === undefined
              ? await decryptBundleZipBuffer(encryptedBuf, importedKey)
              : await decryptFileBuffer(encryptedBuf, importedKey);
          const safeCopy = new Uint8Array(plainBytes.length);
          safeCopy.set(plainBytes);
          outputBlob = new Blob([safeCopy]);
          setDecrypting(false);
        } else {
          outputBlob = new Blob([res.data]);
        }

        const targetName = overrideName || info.name;
        const targetSize = overrideSize || outputBlob.size || info.size || 0;
        const elapsedTotalSec = Math.max(0.05, (performance.now() - dlSpeedRef.current.startTime) / 1000);
        const finalSpeed =
          dlSpeedRef.current.emaSpeed > 0
            ? dlSpeedRef.current.emaSpeed
            : targetSize / elapsedTotalSec;

        const url = window.URL.createObjectURL(outputBlob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', targetName);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);

        playSuccessChime();
        setSuccessDetails({
          fileName: targetName,
          fileSize: targetSize,
          speedBps: finalSpeed,
          token,
          completedAt: new Date(),
          isBundle: Boolean(info.is_bundle),
          isBundleItem: Boolean(info.is_bundle && fileIndex !== undefined),
        });
        showToast(
          info.is_e2ee ? `Decrypted & downloaded ${targetName}!` : `Downloaded ${targetName}!`
        );
      } catch (err: any) {
        const isDecryptErr =
          err?.name === 'OperationError' ||
          String(err?.message || '').toLowerCase().includes('e2ee') ||
          String(err?.message || '').toLowerCase().includes('decryption');
        const msg = isDecryptErr
          ? 'Decryption failed. Please check the decryption key.'
          : info.requires_password
          ? 'Invalid password or download failed.'
          : 'Download failed or file expired.';
        setError(msg);
        showToast(msg, 'error');
      } finally {
        setDecrypting(false);
        setDownloading(false);
        setActiveIndex(null);
      }
    },
    [token, info, password, e2eeKey, downloading, showToast]
  );

  useEffect(() => {
    if (
      info &&
      info.storage_provider !== 'r2' &&
      !info.requires_password &&
      !info.is_bundle &&
      (!info.is_e2ee || Boolean(e2eeKey.trim())) &&
      !loading &&
      !autoTriggeredRef.current
    ) {
      autoTriggeredRef.current = true;
      triggerDownload();
    }
  }, [info, loading, e2eeKey, triggerDownload]);

  if (loading) {
    return (
      <div className="pt-36 px-6 flex flex-col items-center justify-center gap-3 text-ink-muted min-h-[60vh]">
        <Loader2 className="w-9 h-9 animate-spin text-brand-primary" />
        <p className="text-sm font-medium">Loading shared file details...</p>
      </div>
    );
  }

  if (error && !info) {
    return (
      <div className="pt-36 px-6 max-w-md mx-auto text-center space-y-5 min-h-[60vh]">
        <div className="glass-card p-8 space-y-4">
          <p className="text-rose-500 font-semibold">{error}</p>
          <Link to="/share" className="liquid-button inline-flex items-center gap-2 text-sm">
            <ArrowLeft className="w-4 h-4" /> Back to File Share
          </Link>
        </div>
      </div>
    );
  }

  if (successDetails) {
    return (
      <div className="pt-28 sm:pt-32 px-4 sm:px-6 pb-16 max-w-xl mx-auto">
        <DownloadSuccessView
          details={successDetails}
          onBackToBundle={() => setSuccessDetails(null)}
        />
      </div>
    );
  }

  const bundleFiles: BundleFileItem[] = info.files || [];

  return (
    <div className="pt-28 sm:pt-32 px-4 sm:px-6 pb-16 max-w-2xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-col items-center text-center">
          {downloading ? (
            <div className="mb-4">
              <SegmentedRing
                size={168}
                dotCount={30}
                percentage={dlProgress}
                centerLabel={`${dlProgress}%`}
                centerSublabel={formatSpeed(dlSpeed)}
              />
            </div>
          ) : (
            <div className="w-20 h-20 bg-brand-primary/12 border border-brand-primary/25 rounded-3xl flex items-center justify-center mb-4 text-brand-primary">
              {info.is_bundle ? <Layers className="w-10 h-10" /> : <FileIcon className="w-10 h-10" />}
            </div>
          )}

          <h2 className="text-xl sm:text-2xl font-display font-bold text-ink-primary break-all mb-2">
            {info.is_bundle
              ? `${info.file_count} Shared Files Bundle`
              : info.name}
          </h2>
          <div className="flex flex-wrap justify-center gap-3 text-xs sm:text-sm text-ink-muted font-mono">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-muted border border-glass-border">
              <HardDrive className="w-3.5 h-3.5 text-brand-primary" /> {formatBytes(info.size)}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-muted border border-glass-border">
              <Clock className="w-3.5 h-3.5 text-brand-secondary" />
              Expires{' '}
              {new Date(
                info.expires_at.endsWith('Z') ? info.expires_at : `${info.expires_at}Z`
              ).toLocaleTimeString()}
            </span>
          </div>
        </div>

        {downloading && (
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-surface-muted/60 border border-glass-border p-3">
              <div className="text-[10px] font-mono uppercase text-ink-muted flex items-center justify-center gap-1">
                <Gauge className="w-3 h-3 text-brand-primary" /> Speed
              </div>
              <div className="font-mono font-bold text-xs sm:text-sm text-ink-primary mt-0.5">
                {formatSpeed(dlSpeed)}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-muted/60 border border-glass-border p-3">
              <div className="text-[10px] font-mono uppercase text-ink-muted">Received</div>
              <div className="font-mono font-bold text-xs sm:text-sm text-ink-primary mt-0.5">
                {formatBytes(dlBytes, 1)}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-muted/60 border border-glass-border p-3">
              <div className="text-[10px] font-mono uppercase text-ink-muted flex items-center justify-center gap-1">
                <Timer className="w-3 h-3 text-emerald-500" /> ETA
              </div>
              <div className="font-mono font-bold text-xs sm:text-sm text-ink-primary mt-0.5">
                {formatEta(dlEta)}
              </div>
            </div>
          </div>
        )}

        {/* Bundle Individual Files List */}
        {info.is_bundle && bundleFiles.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-ink-muted px-1">
              <span>Included Files ({bundleFiles.length})</span>
              <span>ZIP Archive</span>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {bundleFiles.map((item) => {
                const isItemDownloading = downloading && activeIndex === item.index;
                return (
                  <div
                    key={item.index}
                    className="p-3 rounded-2xl bg-surface-muted/55 border border-glass-border flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-brand-primary/12 text-brand-primary flex items-center justify-center flex-shrink-0">
                        <FileIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink-primary truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-mono text-ink-muted">
                          {formatBytes(item.size, 1)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloading}
                      onClick={() => triggerDownload(item.index, item.name, item.size)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold pill-action-dark inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-50"
                    >
                      {isItemDownloading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Get</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="p-4 rounded-2xl flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20">
          <ShieldCheck className="text-emerald-500 w-5 h-5 flex-shrink-0" />
          <div>
            <p className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
              {info.is_e2ee ? 'End-to-End Encrypted (AES-256-GCM)' : 'Security Verified'}
            </p>
            <p className="text-xs text-ink-muted">
              {info.is_e2ee
                ? 'Server holds encrypted ciphertext only. File decrypts locally in your browser.'
                : 'Integrity checked & scanned for clean ephemeral transfer.'}
            </p>
          </div>
        </div>

        {r2BrowserStarted && (
          <div className="p-4 rounded-2xl bg-brand-primary/10 border border-brand-primary/25 text-xs sm:text-sm text-ink-primary">
            <p className="font-semibold text-brand-primary">Download started in your browser!</p>
            <p className="text-xs text-ink-muted mt-1">
              Check your browser&apos;s downloads bar for live progress. Keep your browser open until the transfer finishes (link expires in 5 minutes).
            </p>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-sm text-center">
            {error}
          </div>
        )}

        {info.is_e2ee && (
          <div className="space-y-2">
            <label className="text-sm font-semibold text-ink-primary flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-500" /> Decryption Key
            </label>
            <input
              type="text"
              value={e2eeKey}
              onChange={(e) => setE2eeKey(e.target.value)}
              placeholder="Paste #key from the sender's share link"
              className="w-full bg-glass-black border border-glass-border rounded-2xl px-4 py-3 font-mono text-xs sm:text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-emerald-500"
            />
          </div>
        )}

        {info.requires_password && (
          <div className="space-y-2">
            <label className="text-sm font-semibold text-ink-primary flex items-center gap-2">
              <Lock className="w-4 h-4 text-brand-primary" /> Passcode Required
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password to unlock download"
              className="w-full bg-glass-black border border-glass-border rounded-2xl px-4 py-3 text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary"
            />
          </div>
        )}

        <button
          onClick={() => triggerDownload()}
          disabled={downloading}
          className="w-full liquid-button py-4 text-base sm:text-lg flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {decrypting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" /> Decrypting locally...
            </>
          ) : downloading && activeIndex === null ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" /> Downloading ({dlProgress}%)...
            </>
          ) : info.is_bundle ? (
            <>
              <Archive className="w-5 h-5" />{' '}
              {info.is_e2ee
                ? `Decrypt & Download All (${info.file_count} Files .zip)`
                : `Download All (${info.file_count} Files .zip)`}
            </>
          ) : (
            <>
              <Download className="w-5 h-5" />{' '}
              {info.is_e2ee ? 'Decrypt & Download File' : 'Download File'}
            </>
          )}
        </button>
      </motion.div>
    </div>
  );
};

export default FilePreview;

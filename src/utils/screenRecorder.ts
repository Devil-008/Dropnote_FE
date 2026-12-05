export const MAX_RECORDING_SECONDS = 60 * 60; // 60 minutes cap

export interface ScreenRecorderOptions {
  videoEl: HTMLVideoElement;
  baseStream: MediaStream;
  includeMic?: boolean;
  burnAnnotations?: boolean;
  renderAnnotationsOverlay?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  extraAudioStreams?: MediaStream[];
  suggestedName?: string;
  onTick?: (elapsedSeconds: number) => void;
  onAutoStop?: (reason: 'limit' | 'track_ended') => void;
}

export interface ActiveScreenRecorder {
  pause: () => void;
  resume: () => void;
  stop: () => Promise<{ savedToPicker: boolean; sizeBytes: number; filename: string }>;
  getState: () => 'recording' | 'paused' | 'inactive';
  storageMode: 'disk-stream' | 'indexeddb';
}

const DB_NAME = 'dropnote_recorder_db';
const STORE_NAME = 'chunks';

function openChunkDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'idx' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function clearChunkDb(db: IDBDatabase): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function putChunkDb(db: IDBDatabase, idx: number, blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ idx, blob });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function readAllChunksDb(db: IDBDatabase): Promise<Blob[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const rows = (req.result || []) as { idx: number; blob: Blob }[];
      rows.sort((a, b) => a.idx - b.idx);
      resolve(rows.map((r) => r.blob));
    };
    req.onerror = () => reject(req.error);
  });
}

function pickSupportedMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export async function startClientScreenRecording(
  opts: ScreenRecorderOptions
): Promise<ActiveScreenRecorder> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Screen recording is not supported in this browser.');
  }

  const mimeType = pickSupportedMimeType();
  const isMp4 = mimeType.includes('mp4');
  const ext = isMp4 ? 'mp4' : 'webm';
  const filename = `${opts.suggestedName || 'dropnote-screen-recording'}.${ext}`;

  // Try direct-to-disk streaming via File System Access API (Chrome/Edge desktop)
  let writableStream: any = null;
  let chunkDb: IDBDatabase | null = null;
  let storageMode: 'disk-stream' | 'indexeddb' = 'indexeddb';

  if (typeof (window as any).showSaveFilePicker === 'function') {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: isMp4 ? 'MP4 Video' : 'WebM Video',
            accept: { [isMp4 ? 'video/mp4' : 'video/webm']: [`.${ext}`] },
          },
        ],
      });
      writableStream = await handle.createWritable();
      storageMode = 'disk-stream';
    } catch (pickerErr: any) {
      if (pickerErr?.name === 'AbortError') {
        throw new Error('Recording cancelled.');
      }
      writableStream = null;
    }
  }

  if (!writableStream) {
    chunkDb = await openChunkDb();
    await clearChunkDb(chunkDb);
    storageMode = 'indexeddb';
  }

  // Optional Microphone capture
  let micStream: MediaStream | null = null;
  if (opts.includeMic && navigator.mediaDevices?.getUserMedia) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      micStream = null;
    }
  }

  // Build composite video track (with optional annotations burned in) or pass raw video track
  let compositeCanvas: HTMLCanvasElement | null = null;
  let rafId: number | null = null;
  let canvasStream: MediaStream | null = null;
  let videoTrack: MediaStreamTrack | undefined;

  if (opts.burnAnnotations && opts.renderAnnotationsOverlay) {
    compositeCanvas = document.createElement('canvas');
    const vw = opts.videoEl.videoWidth || 1280;
    const vh = opts.videoEl.videoHeight || 720;
    const scaleDown = vw > 1920 ? 1920 / vw : 1;
    compositeCanvas.width = Math.round(vw * scaleDown);
    compositeCanvas.height = Math.round(vh * scaleDown);
    const ctx = compositeCanvas.getContext('2d');

    const drawLoop = () => {
      if (ctx && compositeCanvas) {
        if (opts.videoEl.readyState >= 2) {
          ctx.drawImage(opts.videoEl, 0, 0, compositeCanvas.width, compositeCanvas.height);
        }
        opts.renderAnnotationsOverlay?.(ctx, compositeCanvas.width, compositeCanvas.height);
      }
      rafId = requestAnimationFrame(drawLoop);
    };
    drawLoop();
    canvasStream = compositeCanvas.captureStream(30);
    videoTrack = canvasStream.getVideoTracks()[0];
  } else {
    videoTrack = opts.baseStream.getVideoTracks()[0];
  }

  if (!videoTrack) {
    if (rafId !== null) cancelAnimationFrame(rafId);
    micStream?.getTracks().forEach((t) => t.stop());
    if (writableStream) await writableStream.close().catch(() => {});
    throw new Error('No video track available to record.');
  }

  // Mix available audio tracks via Web Audio API
  const audioInputs: MediaStream[] = [];
  if (opts.baseStream.getAudioTracks().length > 0) {
    audioInputs.push(opts.baseStream);
  }
  if (micStream && micStream.getAudioTracks().length > 0) {
    audioInputs.push(micStream);
  }
  if (opts.extraAudioStreams) {
    for (const s of opts.extraAudioStreams) {
      if (s.getAudioTracks().length > 0) {
        audioInputs.push(s);
      }
    }
  }

  let audioCtx: AudioContext | null = null;
  const outputTracks: MediaStreamTrack[] = [videoTrack];

  if (audioInputs.length > 0) {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      audioCtx = new AudioCtx();
      const dest = audioCtx.createMediaStreamDestination();
      for (const s of audioInputs) {
        const src = audioCtx.createMediaStreamSource(s);
        src.connect(dest);
      }
      const mixedTrack = dest.stream.getAudioTracks()[0];
      if (mixedTrack) {
        outputTracks.push(mixedTrack);
      }
    } catch {
      const fallbackAudio = audioInputs[0].getAudioTracks()[0];
      if (fallbackAudio) outputTracks.push(fallbackAudio);
    }
  }

  const recordStream = new MediaStream(outputTracks);
  const recorder = new MediaRecorder(recordStream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 1_500_000,
    audioBitsPerSecond: 96_000,
  });

  let chunkIdx = 0;
  let totalWrittenBytes = 0;
  let writeQueue: Promise<void> = Promise.resolve();
  let stopped = false;

  recorder.ondataavailable = (event: BlobEvent) => {
    if (!event.data || event.data.size === 0) return;
    const blob = event.data;
    const currentIdx = chunkIdx++;
    totalWrittenBytes += blob.size;

    writeQueue = writeQueue.then(async () => {
      if (writableStream) {
        await writableStream.write(blob);
      } else if (chunkDb) {
        await putChunkDb(chunkDb, currentIdx, blob);
      }
    });
  };

  let elapsedSeconds = 0;
  let timerId: ReturnType<typeof setInterval> | null = setInterval(() => {
    if (recorder.state === 'recording') {
      elapsedSeconds += 1;
      opts.onTick?.(elapsedSeconds);
      if (elapsedSeconds >= MAX_RECORDING_SECONDS) {
        opts.onAutoStop?.('limit');
      }
    }
  }, 1000);

  const onTrackEnded = () => {
    if (!stopped) {
      opts.onAutoStop?.('track_ended');
    }
  };
  videoTrack.addEventListener('ended', onTrackEnded);

  recorder.start(3000);

  const stop = async (): Promise<{ savedToPicker: boolean; sizeBytes: number; filename: string }> => {
    if (stopped) {
      return {
        savedToPicker: storageMode === 'disk-stream',
        sizeBytes: totalWrittenBytes,
        filename,
      };
    }
    stopped = true;
    videoTrack?.removeEventListener('ended', onTrackEnded);
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }

    if (recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.addEventListener('stop', () => resolve(), { once: true });
        try {
          recorder.stop();
        } catch {
          resolve();
        }
      });
    }

    await writeQueue.catch(() => {});

    if (rafId !== null) cancelAnimationFrame(rafId);
    canvasStream?.getTracks().forEach((t) => t.stop());
    micStream?.getTracks().forEach((t) => t.stop());
    await audioCtx?.close().catch(() => {});

    if (writableStream) {
      await writableStream.close().catch(() => {});
      return {
        savedToPicker: true,
        sizeBytes: totalWrittenBytes,
        filename,
      };
    }

    if (chunkDb) {
      const chunks = await readAllChunksDb(chunkDb);
      const finalBlob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const dlUrl = URL.createObjectURL(finalBlob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      await clearChunkDb(chunkDb);
      chunkDb.close();
      return {
        savedToPicker: false,
        sizeBytes: finalBlob.size,
        filename,
      };
    }

    return {
      savedToPicker: false,
      sizeBytes: totalWrittenBytes,
      filename,
    };
  };

  return {
    pause: () => {
      if (recorder.state === 'recording') recorder.pause();
    },
    resume: () => {
      if (recorder.state === 'paused') recorder.resume();
    },
    stop,
    getState: () => recorder.state,
    storageMode,
  };
}

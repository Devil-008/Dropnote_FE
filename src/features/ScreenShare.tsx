import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { motion } from 'framer-motion';
import {
  MonitorUp,
  Monitor,
  Users,
  Copy,
  Check,
  Square,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Pencil,
  ArrowRight,
  PictureInPicture2,
  Loader2,
  ShieldCheck,
  AlertCircle,
  Link2,
  MessageSquare,
  Send,
  Camera,
  X,
} from 'lucide-react';
import { API_BASE_URL, screenApi } from '../utils/api';
import { useToastStore } from '../components/Toast';
import { useConfirmModalStore } from '../store/useConfirmModalStore';
import {
  ANNOTATION_COLORS,
  AnnotationItem,
  AnnotationTool,
  LaserDot,
  renderAnnotationsToCanvas,
  ScreenAnnotationOverlay,
  ScreenAnnotationToolbar,
} from '../components/ScreenAnnotationCanvas';
import { SplitFlapText } from '../components/SplitFlapText';
import { SixDigitCodeInput } from '../components/SixDigitCodeInput';

export interface ScreenChatMessage {
  id: string;
  sender_sid: string;
  sender_name: string;
  role: 'presenter' | 'viewer';
  text: string;
  timestamp: string;
}

const DEFAULT_ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const ScreenShare = () => {
  const { token: paramToken } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const showToast = useToastStore((s) => s.showToast);

  const [mode, setMode] = useState<'lobby' | 'presenting' | 'viewing'>(
    paramToken ? 'viewing' : 'lobby'
  );
  const [roomToken, setRoomToken] = useState<string>(paramToken || '');
  const [joinCode, setJoinCode] = useState<string>('');

  const [viewerCount, setViewerCount] = useState<number>(0);
  const [allowViewerDraw, setAllowViewerDraw] = useState<boolean>(false);
  const [annotations, setAnnotations] = useState<AnnotationItem[]>([]);
  const [remoteLaser, setRemoteLaser] = useState<LaserDot | null>(null);
  const [tool, setTool] = useState<AnnotationTool>('pencil');
  const [brushColor, setBrushColor] = useState<string>(ANNOTATION_COLORS[0].hex);
  const [brushSize, setBrushSize] = useState<number>(4);

  const [copied, setCopied] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [connecting, setConnecting] = useState<boolean>(false);
  const [streamError, setStreamError] = useState<string>('');
  const [videoResolution, setVideoResolution] = useState<string>('');
  const [videoAspect, setVideoAspect] = useState<number>(16 / 9);
  const [muted, setMuted] = useState<boolean>(true);
  const [hasAudio, setHasAudio] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<ScreenChatMessage[]>([]);
  const [chatInput, setChatInput] = useState<string>('');
  const [unreadChat, setUnreadChat] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const chatListRef = useRef<HTMLDivElement | null>(null);
  const iceConfigRef = useRef<RTCConfiguration>(DEFAULT_ICE_SERVERS);
  const chatOpenRef = useRef<boolean>(chatOpen);
  chatOpenRef.current = chatOpen;
  const socketRef = useRef<Socket | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const presenterPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPeerRef = useRef<RTCPeerConnection | null>(null);
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const roomTokenRef = useRef<string>(roomToken);
  const modeRef = useRef<'lobby' | 'presenting' | 'viewing'>(mode);
  roomTokenRef.current = roomToken;
  modeRef.current = mode;

  const cleanupMediaAndConnections = useCallback(() => {
    if (modeRef.current === 'presenting' && socketRef.current && roomTokenRef.current) {
      socketRef.current.emit('screen_stop', { token: roomTokenRef.current });
    }
    presenterPeersRef.current.forEach((pc) => pc.close());
    presenterPeersRef.current.clear();

    if (viewerPeerRef.current) {
      viewerPeerRef.current.close();
      viewerPeerRef.current = null;
    }

    pendingIceRef.current.clear();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!paramToken && mode === 'viewing') {
      cleanupMediaAndConnections();
      setMode('lobby');
      setRoomToken('');
      setStreamError('');
    }
  }, [paramToken, mode, cleanupMediaAndConnections]);

  useEffect(() => {
    return () => {
      cleanupMediaAndConnections();
    };
  }, [cleanupMediaAndConnections]);

  const attachCommonSocketListeners = useCallback(
    (socket: Socket) => {
      socket.on('screen_viewer_count', (data: { count: number }) => {
        setViewerCount(data.count || 0);
      });

      socket.on(
        'screen_room_state',
        (data: {
          viewer_count: number;
          allow_viewer_draw: boolean;
          annotations: AnnotationItem[];
          messages?: ScreenChatMessage[];
        }) => {
          setViewerCount(data.viewer_count || 0);
          setAllowViewerDraw(Boolean(data.allow_viewer_draw));
          setAnnotations(data.annotations || []);
          if (Array.isArray(data.messages)) {
            setChatMessages(data.messages);
          }
        }
      );

      socket.on('screen_chat_message', (msg: ScreenChatMessage) => {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) {
            return prev;
          }
          return [...prev.slice(-99), msg];
        });
        if (!chatOpenRef.current && msg.sender_sid !== socket.id) {
          setUnreadChat((n) => n + 1);
        }
      });

      socket.on('screen_annotation_broadcast', (data: any) => {
        if (data.op === 'add' && data.item) {
          setAnnotations((prev) => [...prev, data.item]);
        } else if (data.op === 'undo') {
          setAnnotations((prev) =>
            data.id ? prev.filter((a) => a.id !== data.id) : prev.slice(0, -1)
          );
        } else if (data.op === 'clear') {
          setAnnotations([]);
        } else if (data.op === 'toggle_viewer_draw') {
          setAllowViewerDraw(Boolean(data.allow));
        } else if (data.op === 'laser' && data.laser) {
          setRemoteLaser({
            x: data.laser.x,
            y: data.laser.y,
            color: data.laser.color || '#f43f5e',
            expiresAt: Date.now() + 900,
          });
        }
      });
    },
    []
  );

  const loadIceServers = useCallback(async (): Promise<RTCConfiguration> => {
    try {
      const res = await screenApi.getIceServers();
      if (Array.isArray(res.data?.iceServers) && res.data.iceServers.length > 0) {
        const cfg: RTCConfiguration = { iceServers: res.data.iceServers };
        iceConfigRef.current = cfg;
        return cfg;
      }
    } catch {
      // Fall back to default public STUN servers
    }
    return iceConfigRef.current;
  }, []);

  useEffect(() => {
    const { setActiveConnection, clearActiveConnection } = useConfirmModalStore.getState();
    if (mode === 'presenting' && roomToken) {
      setActiveConnection({
        featureName: 'Screen Share',
        routePrefix: '/screen',
        roomCode: roomToken,
        details: `You are currently sharing your screen in room #${roomToken}.`,
      });
    } else if (mode === 'viewing' && roomToken && !streamError) {
      setActiveConnection({
        featureName: 'Screen Share',
        routePrefix: '/screen',
        roomCode: roomToken,
        details: `You are currently connected to Screen Share room #${roomToken}.`,
      });
    } else {
      clearActiveConnection('/screen');
    }
    return () => clearActiveConnection('/screen');
  }, [mode, roomToken, streamError]);

  useEffect(() => {
    if (chatOpen) {
      setUnreadChat(0);
      if (chatListRef.current) {
        chatListRef.current.scrollTo({
          top: chatListRef.current.scrollHeight,
          behavior: 'smooth',
        });
      }
    }
  }, [chatOpen, chatMessages]);

  const canBroadcastScreen =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getDisplayMedia);

  // Start Presenting Flow
  const startPresenting = async () => {
    if (!window.isSecureContext) {
      showToast('Screen sharing requires HTTPS (https://dropnote.tech) or localhost.', 'error');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      showToast(
        'Mobile browsers (Android & iOS) do not support broadcasting your screen from a website. Use Desktop Chrome/Edge/Firefox/Safari to share, or join a 6-digit code here to watch!',
        'error'
      );
      return;
    }

    setStreamError('');
    try {
      await loadIceServers();
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: 30, max: 60 },
          },
          audio: true,
        });
      } catch (constraintErr: any) {
        if (constraintErr?.name === 'AbortError' || constraintErr?.name === 'NotAllowedError') {
          throw constraintErr;
        }
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
      }

      const generatedToken = String(Math.floor(100000 + Math.random() * 900000));
      localStreamRef.current = stream;
      setRoomToken(generatedToken);
      roomTokenRef.current = generatedToken;
      setAnnotations([]);
      setChatMessages([]);
      setUnreadChat(0);
      setViewerCount(0);
      setAllowViewerDraw(false);
      setMode('presenting');

      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        const settings = vTrack.getSettings();
        if (settings.width && settings.height) {
          setVideoResolution(
            `${settings.width}×${settings.height}${
              settings.frameRate ? ` • ${Math.round(settings.frameRate)}fps` : ''
            }`
          );
          setVideoAspect(settings.width / settings.height);
        }
        vTrack.onended = () => {
          stopPresenting();
        };
      }
      setHasAudio(stream.getAudioTracks().length > 0);

      const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
      const socket = io(socketUrl);
      socketRef.current = socket;
      attachCommonSocketListeners(socket);

      socket.on('connect', () => {
        socket.emit('screen_join', { token: generatedToken, role: 'presenter' });
      });

      socket.on('screen_viewer_joined', async ({ viewer_sid }: { viewer_sid: string }) => {
        if (!localStreamRef.current) return;
        const existing = presenterPeersRef.current.get(viewer_sid);
        if (existing) existing.close();

        const pc = new RTCPeerConnection(iceConfigRef.current);
        presenterPeersRef.current.set(viewer_sid, pc);

        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            socket.emit('screen_signal', {
              token: generatedToken,
              target_sid: viewer_sid,
              signal: { type: 'candidate', candidate: event.candidate.toJSON() },
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('screen_signal', {
          token: generatedToken,
          target_sid: viewer_sid,
          signal: { type: 'offer', sdp: pc.localDescription },
        });
      });

      socket.on('screen_viewer_left', ({ viewer_sid }: { viewer_sid: string }) => {
        const pc = presenterPeersRef.current.get(viewer_sid);
        if (pc) {
          pc.close();
          presenterPeersRef.current.delete(viewer_sid);
        }
        pendingIceRef.current.delete(viewer_sid);
      });

      socket.on('screen_signal', async ({ from_sid, signal }: any) => {
        const pc = presenterPeersRef.current.get(from_sid);
        if (!pc) return;
        if (signal.type === 'answer' && signal.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          const queued = pendingIceRef.current.get(from_sid) || [];
          for (const c of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(c));
          }
          pendingIceRef.current.delete(from_sid);
        } else if (signal.type === 'candidate' && signal.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            const list = pendingIceRef.current.get(from_sid) || [];
            list.push(signal.candidate);
            pendingIceRef.current.set(from_sid, list);
          }
        }
      });

      showToast(`Screen sharing live! Room #${generatedToken}`);
    } catch (err: any) {
      if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
        showToast('Could not start screen sharing.', 'error');
      } else {
        showToast('Screen share cancelled.', 'info');
      }
      cleanupMediaAndConnections();
      setMode('lobby');
    }
  };

  // Bind local stream to video tag when presenting starts
  useEffect(() => {
    if (mode === 'presenting' && videoRef.current && localStreamRef.current) {
      videoRef.current.srcObject = localStreamRef.current;
    }
  }, [mode]);

  const stopPresenting = useCallback(() => {
    if (socketRef.current && roomTokenRef.current) {
      socketRef.current.emit('screen_stop', { token: roomTokenRef.current });
    }
    cleanupMediaAndConnections();
    setMode('lobby');
    setRoomToken('');
    setAnnotations([]);
    setChatMessages([]);
    setUnreadChat(0);
    setChatOpen(false);
    setViewerCount(0);
    setVideoResolution('');
    showToast('Screen sharing ended.', 'info');
  }, [cleanupMediaAndConnections, showToast]);

  // Viewer Join Flow (runs automatically if /screen/:token is opened)
  useEffect(() => {
    if (!paramToken) return;

    cleanupMediaAndConnections();
    setMode('viewing');
    setRoomToken(paramToken);
    setConnecting(true);
    setStreamError('');
    setMuted(true);
    setChatMessages([]);
    setUnreadChat(0);
    loadIceServers();

    const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
    const socket = io(socketUrl);
    socketRef.current = socket;
    attachCommonSocketListeners(socket);

    socket.on('connect', () => {
      socket.emit('screen_join', { token: paramToken, role: 'viewer' });
    });

    socket.on('screen_error', ({ error }: { error: string }) => {
      setConnecting(false);
      setStreamError(error || 'Screen share room not found.');
    });

    socket.on('screen_ended', () => {
      setConnecting(false);
      setStreamError('The presenter stopped sharing their screen.');
      if (viewerPeerRef.current) {
        viewerPeerRef.current.close();
        viewerPeerRef.current = null;
      }
    });

    socket.on('screen_signal', async ({ from_sid, signal }: any) => {
      if (signal.type === 'offer' && signal.sdp) {
        if (viewerPeerRef.current) {
          viewerPeerRef.current.close();
        }
        const pc = new RTCPeerConnection(iceConfigRef.current);
        viewerPeerRef.current = pc;

        pc.ontrack = (event) => {
          const remoteStream = event.streams[0];
          if (videoRef.current && remoteStream) {
            videoRef.current.srcObject = remoteStream;
            setHasAudio(remoteStream.getAudioTracks().length > 0);
            setConnecting(false);
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            socket.emit('screen_signal', {
              token: paramToken,
              target_sid: from_sid,
              signal: { type: 'candidate', candidate: event.candidate.toJSON() },
            });
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        const queued = pendingIceRef.current.get(from_sid) || [];
        for (const c of queued) {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        }
        pendingIceRef.current.delete(from_sid);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('screen_signal', {
          token: paramToken,
          target_sid: from_sid,
          signal: { type: 'answer', sdp: pc.localDescription },
        });
      } else if (signal.type === 'candidate' && signal.candidate) {
        const pc = viewerPeerRef.current;
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } else {
          const list = pendingIceRef.current.get(from_sid) || [];
          list.push(signal.candidate);
          pendingIceRef.current.set(from_sid, list);
        }
      }
    });

    return () => {
      cleanupMediaAndConnections();
    };
  }, [paramToken, attachCommonSocketListeners, cleanupMediaAndConnections]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length === 6) {
      navigate(`/screen/${cleaned}`);
    }
  };

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(roomToken);
      setCopied(true);
      showToast('Room code copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy automatically.', 'error');
    }
  };

  const copyShareUrl = async () => {
    const url = `${window.location.origin}/screen/${roomToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      showToast('Direct screen share URL copied!');
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      showToast('Could not copy URL automatically.', 'error');
    }
  };

  // Annotation Emitters
  const handleAddAnnotation = (item: AnnotationItem) => {
    setAnnotations((prev) => [...prev, item]);
    socketRef.current?.emit('screen_annotation', {
      token: roomToken,
      op: 'add',
      item,
    });
  };

  const handleUndoAnnotation = () => {
    const last = annotations[annotations.length - 1];
    if (!last) return;
    setAnnotations((prev) => prev.slice(0, -1));
    socketRef.current?.emit('screen_annotation', {
      token: roomToken,
      op: 'undo',
      id: last.id,
    });
  };

  const handleClearAnnotations = () => {
    setAnnotations([]);
    socketRef.current?.emit('screen_annotation', {
      token: roomToken,
      op: 'clear',
    });
  };

  const handleLaserMove = (dot: { x: number; y: number; color: string }) => {
    socketRef.current?.emit('screen_annotation', {
      token: roomToken,
      op: 'laser',
      laser: dot,
    });
  };

  const handleToggleViewerDraw = () => {
    const next = !allowViewerDraw;
    setAllowViewerDraw(next);
    socketRef.current?.emit('screen_annotation', {
      token: roomToken,
      op: 'toggle_viewer_draw',
      allow: next,
    });
    showToast(next ? 'Viewers can now draw on screen.' : 'Viewer drawing disabled.');
  };

  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      stageRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const togglePip = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (videoRef.current.requestPictureInPicture) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch {
      showToast('Picture-in-Picture unavailable.', 'info');
    }
  };

  const handleCaptureScreenshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      showToast('Video stream is not ready yet.', 'error');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    renderAnnotationsToCanvas(ctx, annotations, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      if (!blob) {
        showToast('Could not capture screenshot.', 'error');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `DropNote-Screen-${roomToken || 'live'}-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('Annotated screenshot saved (.png)!');
    }, 'image/png');
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = chatInput.trim();
    if (!cleaned || !roomToken) return;
    if (!socketRef.current || !socketRef.current.connected) {
      showToast('Not connected to live room yet. Check backend connection.', 'error');
      return;
    }

    const clientId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const optimisticMsg: ScreenChatMessage = {
      id: clientId,
      sender_sid: socketRef.current.id || 'local',
      sender_name: mode === 'presenting' ? 'Presenter' : 'Viewer',
      role: mode === 'presenting' ? 'presenter' : 'viewer',
      text: cleaned,
      timestamp: new Date().toISOString(),
    };

    setChatMessages((prev) => [...prev.slice(-99), optimisticMsg]);
    setChatInput('');

    let acked = false;
    const timeout = window.setTimeout(() => {
      if (!acked) {
        showToast('Chat server did not respond—restart backend if newly updated.', 'error');
      }
    }, 2500);

    socketRef.current.emit(
      'screen_chat',
      {
        token: roomToken,
        text: cleaned,
        sender_name: optimisticMsg.sender_name,
        client_id: clientId,
      },
      (ack?: { ok?: boolean; error?: string }) => {
        acked = true;
        window.clearTimeout(timeout);
        if (ack && ack.ok === false) {
          setChatMessages((prev) => prev.filter((m) => m.id !== clientId));
          showToast(ack.error || 'Could not deliver chat message.', 'error');
        }
      }
    );
  };

  // Lobby View
  if (mode === 'lobby') {
    return (
      <div className="pt-28 sm:pt-32 px-4 sm:px-6 pb-16 max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <div className="mb-3 flex justify-center">
            <SplitFlapText
              text="P2P WebRTC • Zero Server Video Load"
              // icon={<Radio className="w-3.5 h-3.5" />}
            />
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-ink-primary">
            Live Screen Share &amp; Paint Annotations
          </h1>
          <p className="text-sm sm:text-base text-ink-muted max-w-2xl mx-auto mt-2">
            Share your screen like Google Meet using a 6-digit code, draw with colored pencils, highlight, and write text directly over your shared screen in real time.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Start Presenting Card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card p-6 sm:p-8 flex flex-col justify-between gap-6"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-brand-primary/12 border border-brand-primary/25 text-brand-primary flex items-center justify-center">
                <MonitorUp className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-ink-primary">
                  Share Your Screen
                </h2>
                <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                  Broadcast a window, tab, or full display directly peer-to-peer with built-in pencil, highlighter, arrow, and text tools.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-mono text-ink-muted">
                <span className="px-2.5 py-1 rounded-full bg-surface-muted border border-glass-border">
                  Color Pencils
                </span>
                <span className="px-2.5 py-1 rounded-full bg-surface-muted border border-glass-border">
                  Highlighter
                </span>
                <span className="px-2.5 py-1 rounded-full bg-surface-muted border border-glass-border">
                  Text &amp; Laser
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {!canBroadcastScreen && (
                <p className="text-[11px] font-mono text-amber-600 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2 leading-relaxed">
                  Mobile browsers (Android &amp; iOS) don&apos;t support web screen broadcasting. Share from a Desktop/Laptop browser — or enter a 6-digit code on the right to watch &amp; annotate on mobile.
                </p>
              )}
              <button
                type="button"
                onClick={startPresenting}
                className="w-full liquid-button py-3.5 text-sm sm:text-base flex items-center justify-center gap-2"
              >
                <MonitorUp className="w-4 h-4" />
                <span>Start Screen Share</span>
              </button>
            </div>
          </motion.div>

          {/* Join Viewer Card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="glass-card p-6 sm:p-8 flex flex-col justify-between gap-6"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-brand-secondary/12 border border-brand-secondary/25 text-brand-secondary flex items-center justify-center">
                <Monitor className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-ink-primary">
                  Watch a Screen
                </h2>
                <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                  Enter the 6-digit code shared by the presenter to watch live in HD with synced annotations.
                </p>
              </div>
            </div>

            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <SixDigitCodeInput
                value={joinCode}
                onChange={setJoinCode}
                size="md"
              />
              <button
                type="submit"
                disabled={joinCode.length !== 6}
                className="w-full pill-action-dark py-3.5 text-sm sm:text-base flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <span>Join Stream</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>Encrypted direct peer-to-peer WebRTC — zero video stored on server.</span>
        </div>
      </div>
    );
  }

  // Active Presenter or Viewer Stage
  const canDraw = mode === 'presenting' || allowViewerDraw;

  return (
    <div className="pt-24 sm:pt-28 px-3 sm:px-6 pb-10 max-w-7xl mx-auto space-y-4">
      {/* Top Control Header */}
      <div className="glass-card p-3.5 sm:p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/25 text-rose-500 text-xs font-mono font-bold uppercase">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
            {mode === 'presenting' ? 'Presenting Live' : 'Watching Live'}
          </span>

          <button
            type="button"
            onClick={copyRoomCode}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-glass-black border border-glass-border text-xs sm:text-sm font-mono font-bold text-brand-primary hover:border-brand-primary transition-colors cursor-pointer"
            title="Copy 6-digit Room Code"
          >
            <span>#{roomToken}</span>
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-ink-muted" />
            )}
          </button>

          <button
            type="button"
            onClick={copyShareUrl}
            className="liquid-button px-3.5 py-1.5 text-xs"
            title="Copy direct shareable URL"
          >
            {copiedUrl ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </>
            )}
          </button>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-muted/70 border border-glass-border text-xs font-mono text-ink-secondary">
            <Users className="w-3.5 h-3.5 text-brand-primary" />
            {viewerCount} {viewerCount === 1 ? 'Viewer' : 'Viewers'}
          </span>

          {videoResolution && (
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-xl bg-surface-muted/70 border border-glass-border text-[11px] font-mono text-ink-muted">
              {videoResolution}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
          {mode === 'presenting' && (
            <button
              type="button"
              onClick={handleToggleViewerDraw}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                allowViewerDraw
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  : 'bg-surface-muted/70 border-glass-border text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{allowViewerDraw ? 'Viewers Can Draw' : 'Allow Viewers to Draw'}</span>
            </button>
          )}

          {mode === 'viewing' && hasAudio && (
            <button
              type="button"
              onClick={() => {
                if (videoRef.current) {
                  videoRef.current.muted = !muted;
                  setMuted(!muted);
                }
              }}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-surface-muted/70 border border-glass-border text-ink-primary inline-flex items-center gap-1.5 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
              <span>{muted ? 'Unmute' : 'Audio On'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCaptureScreenshot}
            className="px-3 py-2 rounded-xl bg-surface-muted/70 border border-glass-border text-ink-primary hover:border-brand-primary/40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            title="Save Annotated Screenshot (.png)"
          >
            <Camera className="w-4 h-4 text-brand-primary" />
            <span className="hidden sm:inline">Capture PNG</span>
          </button>

          <button
            type="button"
            onClick={() => setChatOpen((prev) => !prev)}
            className={`relative px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              chatOpen
                ? 'bg-brand-primary/15 border-brand-primary/35 text-brand-primary'
                : 'bg-surface-muted/70 border-glass-border text-ink-primary hover:border-brand-primary/40'
            }`}
            title="Toggle Live Room Chat"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">Chat</span>
            {unreadChat > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none">
                {unreadChat}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={togglePip}
            className="p-2 rounded-xl bg-surface-muted/70 border border-glass-border text-ink-secondary hover:text-ink-primary cursor-pointer"
            title="Picture-in-Picture"
          >
            <PictureInPicture2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-surface-muted/70 border border-glass-border text-ink-secondary hover:text-ink-primary cursor-pointer"
            title="Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {mode === 'presenting' ? (
            <button
              type="button"
              onClick={stopPresenting}
              className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Sharing</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                cleanupMediaAndConnections();
                navigate('/screen');
              }}
              className="px-4 py-2 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-500 hover:bg-rose-500/20 text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Leave
            </button>
          )}
        </div>
      </div>

      {/* Video + Paint Canvas Stage + Optional Live Chat Panel */}
      <div className={`grid gap-4 items-stretch ${chatOpen ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
        <div
          ref={stageRef}
          className={`glass-card p-3 sm:p-4 flex flex-col items-center justify-center ${
            chatOpen ? 'lg:col-span-8 xl:col-span-9' : ''
          }`}
        >
          {streamError ? (
            <div className="py-16 text-center space-y-4 max-w-md mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto">
                <AlertCircle className="w-7 h-7" />
              </div>
              <p className="font-display font-bold text-lg text-ink-primary">{streamError}</p>
              <button
                type="button"
                onClick={() => navigate('/screen')}
                className="liquid-button px-6 py-2.5 text-sm"
              >
                Back to Screen Share Lobby
              </button>
            </div>
          ) : (
            <>
              <div
                className="relative w-full max-h-[70vh] bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center border border-glass-border"
                style={{ aspectRatio: String(videoAspect) }}
              >
                {mode === 'viewing' && connecting && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-950/85 text-white">
                    <Loader2 className="w-8 h-8 animate-spin text-brand-primary" />
                    <p className="text-sm font-medium">Connecting peer-to-peer stream...</p>
                  </div>
                )}

                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted={mode === 'presenting' || muted}
                  onLoadedMetadata={() => {
                    const v = videoRef.current;
                    if (v && v.videoWidth && v.videoHeight) {
                      setVideoAspect(v.videoWidth / v.videoHeight);
                      setVideoResolution(`${v.videoWidth}×${v.videoHeight}`);
                    }
                  }}
                  onResize={() => {
                    const v = videoRef.current;
                    if (v && v.videoWidth && v.videoHeight) {
                      setVideoAspect(v.videoWidth / v.videoHeight);
                    }
                  }}
                  className="w-full h-full object-contain"
                />

                {/* Overlaid Paint & Text Annotation Canvas */}
                <ScreenAnnotationOverlay
                  canDraw={canDraw}
                  tool={tool}
                  color={brushColor}
                  brushSize={brushSize}
                  annotations={annotations}
                  remoteLaser={remoteLaser}
                  onAddAnnotation={handleAddAnnotation}
                  onLaserMove={handleLaserMove}
                />
              </div>

              {canDraw && (
                <ScreenAnnotationToolbar
                  tool={tool}
                  setTool={setTool}
                  color={brushColor}
                  setColor={setBrushColor}
                  brushSize={brushSize}
                  setBrushSize={setBrushSize}
                  canUndo={annotations.length > 0}
                  onUndo={handleUndoAnnotation}
                  onClear={handleClearAnnotations}
                />
              )}
            </>
          )}
        </div>

        {chatOpen && (
          <div className="glass-card p-4 lg:col-span-4 xl:col-span-3 flex flex-col h-[440px] lg:h-[70vh] min-h-[360px]">
            <div className="flex items-center justify-between pb-3 border-b border-glass-border flex-shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-brand-primary" />
                <h3 className="font-display font-bold text-sm text-ink-primary">
                  Ephemeral Room Chat
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="Close chat"
                className="p-1 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-glass-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              ref={chatListRef}
              className="flex-1 min-h-0 overflow-y-auto py-3 space-y-2.5 pr-1"
            >
              {chatMessages.length === 0 ? (
                <p className="text-xs text-ink-muted text-center py-8 font-mono">
                  Zero-DB live chat. Messages vanish automatically when the stream ends.
                </p>
              ) : (
                chatMessages.map((msg) => {
                  const isMine =
                    msg.sender_sid === socketRef.current?.id || msg.sender_sid === 'local';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[10px] font-mono text-ink-muted mb-0.5 px-1">
                        {isMine ? 'You' : msg.sender_name}
                      </span>
                      <div
                        className={`max-w-[88%] px-3 py-2 rounded-2xl text-xs break-words shadow-xs ${
                          isMine
                            ? 'bg-brand-primary text-white rounded-br-sm'
                            : 'bg-surface-card border border-glass-border text-ink-primary rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSendChat} className="pt-2.5 border-t border-glass-border flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={500}
                placeholder="Type a message..."
                className="flex-1 bg-glass-black border border-glass-border rounded-xl px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary"
              />
              <button
                type="submit"
                disabled={!chatInput.trim()}
                aria-label="Send message"
                className="liquid-button px-3 py-2 disabled:opacity-45"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default ScreenShare;

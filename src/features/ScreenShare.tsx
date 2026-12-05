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
  Mic,
  MicOff,
  Video,
  Pause,
  Play,
  ShieldAlert,
} from 'lucide-react';
import { API_BASE_URL, screenApi } from '../utils/api';
import {
  ActiveScreenRecorder,
  MAX_RECORDING_SECONDS,
  startClientScreenRecording,
} from '../utils/screenRecorder';
import { formatCountdown } from '../utils/format';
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

export interface RoomParticipant {
  sid: string;
  role: 'presenter' | 'viewer';
  name: string;
  mic_enabled: boolean;
  muted: boolean;
  host_muted: boolean;
}

const RemoteAudioPlayer: React.FC<{
  stream: MediaStream;
  unlockTick: number;
  onAutoplayBlocked: () => void;
}> = ({ stream, unlockTick, onAutoplayBlocked }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.srcObject = stream;
    el.muted = false;
    el.volume = 1;
    el.play().catch(() => {
      onAutoplayBlocked();
    });
  }, [stream, unlockTick, onAutoplayBlocked]);
  return <audio ref={audioRef} autoPlay playsInline className="sr-only" />;
};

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

  // Room participants & interactive voice mesh state
  const [maxParticipants, setMaxParticipants] = useState<number>(12);
  const [selfSid, setSelfSid] = useState<string>('');
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [participantsOpen, setParticipantsOpen] = useState<boolean>(false);
  const [micEnabled, setMicEnabled] = useState<boolean>(false);
  const [micMuted, setMicMuted] = useState<boolean>(true);
  const [hostMuted, setHostMuted] = useState<boolean>(false);
  const [remoteAudioStreams, setRemoteAudioStreams] = useState<Record<string, MediaStream>>({});
  const [voiceAutoplayBlocked, setVoiceAutoplayBlocked] = useState<boolean>(false);
  const [voiceUnlockTick, setVoiceUnlockTick] = useState<number>(0);
  const [micPromptOpen, setMicPromptOpen] = useState<boolean>(false);
  const [micPermissionState, setMicPermissionState] = useState<'prompt' | 'granted' | 'denied'>(
    'prompt'
  );
  const [micRequesting, setMicRequesting] = useState<boolean>(false);

  // Client-side screen recording (45-60 min)
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [recIncludeMic, setRecIncludeMic] = useState<boolean>(true);
  const [recBurnAnnotations, setRecBurnAnnotations] = useState<boolean>(true);
  const [recOptionsOpen, setRecOptionsOpen] = useState<boolean>(false);
  const [recSaving, setRecSaving] = useState<boolean>(false);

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
  const micStreamRef = useRef<MediaStream | null>(null);
  const voicePeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const voiceSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const voicePendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const remoteAudioStreamsRef = useRef<Record<string, MediaStream>>({});
  const selfSidRef = useRef<string>('');
  const micEnabledRef = useRef<boolean>(false);
  const micMutedRef = useRef<boolean>(true);
  const hostMutedRef = useRef<boolean>(false);
  const recorderRef = useRef<ActiveScreenRecorder | null>(null);
  const annotationsRef = useRef<AnnotationItem[]>(annotations);
  annotationsRef.current = annotations;
  micEnabledRef.current = micEnabled;
  micMutedRef.current = micMuted;
  hostMutedRef.current = hostMuted;
  const roomTokenRef = useRef<string>(roomToken);
  const modeRef = useRef<'lobby' | 'presenting' | 'viewing'>(mode);
  roomTokenRef.current = roomToken;
  modeRef.current = mode;

  const applyAdaptiveVideoBitrate = useCallback(async (peerCountOverride?: number) => {
    const count = peerCountOverride ?? presenterPeersRef.current.size;
    let maxBitrate = 1_800_000;
    let scaleDown = 1;
    if (count >= 10) {
      maxBitrate = 500_000;
      scaleDown = 1.25;
    } else if (count >= 5) {
      maxBitrate = 850_000;
      scaleDown = 1;
    }

    const updates: Promise<void>[] = [];
    presenterPeersRef.current.forEach((pc) => {
      pc.getSenders().forEach((sender) => {
        if (sender.track?.kind !== 'video') return;
        try {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = maxBitrate;
          params.encodings[0].scaleResolutionDownBy = scaleDown;
          updates.push(sender.setParameters(params).catch(() => {}));
        } catch {
          // Ignore browsers without dynamic sender parameters
        }
      });
    });
    await Promise.all(updates);
  }, []);

  const closeVoicePeer = useCallback((sid: string) => {
    const pc = voicePeersRef.current.get(sid);
    if (pc) {
      pc.close();
      voicePeersRef.current.delete(sid);
    }
    voiceSendersRef.current.delete(sid);
    voicePendingIceRef.current.delete(sid);
    if (remoteAudioStreamsRef.current[sid]) {
      const next = { ...remoteAudioStreamsRef.current };
      delete next[sid];
      remoteAudioStreamsRef.current = next;
      setRemoteAudioStreams(next);
    }
  }, []);

  const ensureVoicePeer = useCallback(
    (peerSid: string, initSendRecvTransceiver = true): RTCPeerConnection => {
      const existing = voicePeersRef.current.get(peerSid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(iceConfigRef.current);
      voicePeersRef.current.set(peerSid, pc);

      if (initSendRecvTransceiver) {
        const transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
        voiceSendersRef.current.set(peerSid, transceiver.sender);
        const audioTrack = micStreamRef.current?.getAudioTracks()[0] || null;
        if (audioTrack) {
          transceiver.sender.replaceTrack(audioTrack).catch(() => {});
        }
      }

      pc.ontrack = (event) => {
        if (event.track.kind !== 'audio') return;
        const stream = event.streams?.[0] || new MediaStream([event.track]);
        const next = { ...remoteAudioStreamsRef.current, [peerSid]: stream };
        remoteAudioStreamsRef.current = next;
        setRemoteAudioStreams(next);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current && roomTokenRef.current) {
          socketRef.current.emit('screen_voice_signal', {
            token: roomTokenRef.current,
            target_sid: peerSid,
            signal: { type: 'candidate', candidate: event.candidate.toJSON() },
          });
        }
      };

      return pc;
    },
    []
  );

  const syncVoicePeers = useCallback(
    async (list: RoomParticipant[]) => {
      const mySid = selfSidRef.current || socketRef.current?.id || '';
      if (!mySid) return;
      const myMicActive = micEnabledRef.current;

      const activeSids = new Set(list.map((p) => p.sid));
      Array.from(voicePeersRef.current.keys()).forEach((sid) => {
        if (!activeSids.has(sid)) {
          closeVoicePeer(sid);
        }
      });

      for (const peer of list) {
        if (peer.sid === mySid) continue;
        const needsVoice = myMicActive || peer.mic_enabled;
        if (!needsVoice) {
          closeVoicePeer(peer.sid);
          continue;
        }

        const isInitiator = mySid < peer.sid;
        const alreadyExists = voicePeersRef.current.has(peer.sid);
        const pc = ensureVoicePeer(peer.sid, isInitiator);
        const audioTrack = micStreamRef.current?.getAudioTracks()[0] || null;
        const existingSender = voiceSendersRef.current.get(peer.sid);

        if (audioTrack && existingSender && existingSender.track !== audioTrack) {
          try {
            await existingSender.replaceTrack(audioTrack);
          } catch {
            // Ignore replaceTrack failure if peer closed
          }
        }

        if (!alreadyExists && isInitiator && socketRef.current && roomTokenRef.current) {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socketRef.current.emit('screen_voice_signal', {
              token: roomTokenRef.current,
              target_sid: peer.sid,
              signal: { type: 'offer', sdp: pc.localDescription },
            });
          } catch {
            // Ignore transient negotiation race
          }
        }
      }
    },
    [closeVoicePeer, ensureVoicePeer]
  );

  const cleanupMediaAndConnections = useCallback(() => {
    if (recorderRef.current) {
      const rec = recorderRef.current;
      recorderRef.current = null;
      rec.stop().catch(() => {});
    }
    setRecordingState('idle');
    setRecordingSeconds(0);
    setRecOptionsOpen(false);

    if (modeRef.current === 'presenting' && socketRef.current && roomTokenRef.current) {
      socketRef.current.emit('screen_stop', { token: roomTokenRef.current });
    }
    presenterPeersRef.current.forEach((pc) => pc.close());
    presenterPeersRef.current.clear();

    if (viewerPeerRef.current) {
      viewerPeerRef.current.close();
      viewerPeerRef.current = null;
    }

    voicePeersRef.current.forEach((pc) => pc.close());
    voicePeersRef.current.clear();
    voiceSendersRef.current.clear();
    voicePendingIceRef.current.clear();
    remoteAudioStreamsRef.current = {};
    setRemoteAudioStreams({});

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setMicEnabled(false);
    setMicMuted(true);
    setHostMuted(false);
    setVoiceAutoplayBlocked(false);
    setMicPromptOpen(false);
    setParticipants([]);
    setSelfSid('');
    selfSidRef.current = '';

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
          max_participants?: number;
          self_sid?: string;
          participants?: RoomParticipant[];
        }) => {
          setViewerCount(data.viewer_count || 0);
          setAllowViewerDraw(Boolean(data.allow_viewer_draw));
          setAnnotations(data.annotations || []);
          if (typeof data.max_participants === 'number') {
            setMaxParticipants(data.max_participants);
          }
          if (data.self_sid) {
            selfSidRef.current = data.self_sid;
            setSelfSid(data.self_sid);
          }
          if (Array.isArray(data.participants)) {
            setParticipants(data.participants);
            syncVoicePeers(data.participants);
          }
          if (Array.isArray(data.messages)) {
            setChatMessages(data.messages);
          }
        }
      );

      socket.on(
        'screen_voice_participants',
        (data: { participants: RoomParticipant[]; max_participants?: number }) => {
          if (typeof data.max_participants === 'number') {
            setMaxParticipants(data.max_participants);
          }
          const list = Array.isArray(data.participants) ? data.participants : [];
          setParticipants(list);
          syncVoicePeers(list);
        }
      );

      socket.on(
        'screen_voice_host_action',
        (data: { action: 'mute' | 'allow_unmute'; host_muted: boolean }) => {
          if (data.action === 'mute') {
            setHostMuted(true);
            hostMutedRef.current = true;
            setMicMuted(true);
            micMutedRef.current = true;
            if (micStreamRef.current) {
              micStreamRef.current.getAudioTracks().forEach((t) => {
                t.enabled = false;
              });
            }
            showToast('Host muted your microphone.', 'info');
          } else if (data.action === 'allow_unmute') {
            setHostMuted(false);
            hostMutedRef.current = false;
            showToast('Host unlocked your microphone. Click Unmute to speak.', 'info');
            if (socketRef.current && roomTokenRef.current) {
              socketRef.current.emit('screen_voice_state', {
                token: roomTokenRef.current,
                mic_enabled: micEnabledRef.current,
                muted: micMutedRef.current,
              });
            }
          }
        }
      );

      socket.on('screen_voice_signal', async ({ from_sid, signal }: any) => {
        if (!from_sid || !signal) return;
        const pc = ensureVoicePeer(from_sid, signal.type !== 'offer');
        try {
          if (signal.type === 'request_offer') {
            const mySid = selfSidRef.current || socket.id || '';
            if (mySid && mySid < from_sid) {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              socket.emit('screen_voice_signal', {
                token: roomTokenRef.current,
                target_sid: from_sid,
                signal: { type: 'offer', sdp: pc.localDescription },
              });
            }
          } else if (signal.type === 'offer' && signal.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            const audioTransceiver =
              pc.getTransceivers().find((t) => t.receiver.track?.kind === 'audio') ||
              pc.getTransceivers()[0];
            if (audioTransceiver) {
              try {
                audioTransceiver.direction = 'sendrecv';
              } catch {
                // Ignore if browser rejects direction update
              }
              voiceSendersRef.current.set(from_sid, audioTransceiver.sender);
              const localTrack = micStreamRef.current?.getAudioTracks()[0] || null;
              if (localTrack) {
                await audioTransceiver.sender.replaceTrack(localTrack).catch(() => {});
              }
            }
            const queued = voicePendingIceRef.current.get(from_sid) || [];
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c));
            }
            voicePendingIceRef.current.delete(from_sid);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit('screen_voice_signal', {
              token: roomTokenRef.current,
              target_sid: from_sid,
              signal: { type: 'answer', sdp: pc.localDescription },
            });
          } else if (signal.type === 'answer' && signal.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            const queued = voicePendingIceRef.current.get(from_sid) || [];
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c));
            }
            voicePendingIceRef.current.delete(from_sid);
          } else if (signal.type === 'candidate' && signal.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } else {
              const list = voicePendingIceRef.current.get(from_sid) || [];
              list.push(signal.candidate);
              voicePendingIceRef.current.set(from_sid, list);
            }
          }
        } catch {
          // Ignore stale ICE/SDP race
        }
      });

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
    [ensureVoicePeer, showToast, syncVoicePeers]
  );

  const loadIceServers = useCallback(async (): Promise<RTCConfiguration> => {
    try {
      const res = await screenApi.getIceServers();
      if (typeof res.data?.maxParticipants === 'number' && res.data.maxParticipants > 0) {
        setMaxParticipants(res.data.maxParticipants);
      }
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
    loadIceServers();
  }, [loadIceServers]);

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
        closeVoicePeer(viewer_sid);
        applyAdaptiveVideoBitrate(presenterPeersRef.current.size);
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
          applyAdaptiveVideoBitrate(presenterPeersRef.current.size);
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

  const requestAndEnableMic = useCallback(async () => {
    if (!socketRef.current || !roomTokenRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone is not supported in this browser.', 'error');
      return;
    }
    setMicRequesting(true);
    setVoiceAutoplayBlocked(false);
    setVoiceUnlockTick((t) => t + 1);
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = micStream;
      setMicPermissionState('granted');
      setMicEnabled(true);
      micEnabledRef.current = true;
      setMicMuted(false);
      micMutedRef.current = false;
      setMicPromptOpen(false);

      socketRef.current.emit('screen_voice_state', {
        token: roomTokenRef.current,
        mic_enabled: true,
        muted: false,
      });
      showToast('Microphone live in room!');
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setMicPermissionState('denied');
        setMicPromptOpen(true);
      } else {
        showToast('Microphone unavailable on this device.', 'error');
      }
    } finally {
      setMicRequesting(false);
    }
  }, [showToast]);

  const handleToggleMic = useCallback(async () => {
    if (!socketRef.current || !roomTokenRef.current) return;
    setVoiceAutoplayBlocked(false);
    setVoiceUnlockTick((t) => t + 1);

    if (hostMutedRef.current && modeRef.current === 'viewing') {
      showToast('Host muted your microphone. Wait for host to allow unmute.', 'error');
      return;
    }

    if (!micStreamRef.current) {
      if (micPermissionState === 'denied') {
        setMicPromptOpen(true);
        return;
      }
      await requestAndEnableMic();
      return;
    }

    const nextMuted = !micMutedRef.current;
    micStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
    micMutedRef.current = nextMuted;

    socketRef.current.emit('screen_voice_state', {
      token: roomTokenRef.current,
      mic_enabled: true,
      muted: nextMuted,
    });
    showToast(nextMuted ? 'Microphone muted.' : 'Microphone unmuted.', 'info');
  }, [micPermissionState, requestAndEnableMic, showToast]);

  // Ask for Microphone permission via clean popup when entering an active Screen Share room
  useEffect(() => {
    if (mode !== 'presenting' && mode !== 'viewing') return;
    if (!roomToken || streamError || micStreamRef.current) return;
    if (sessionStorage.getItem(`dropnote_mic_skip_${roomToken}`) === '1') return;

    let active = true;
    const checkAndPrompt = async () => {
      try {
        if (navigator.permissions?.query) {
          const status = await navigator.permissions.query({
            name: 'microphone' as PermissionName,
          });
          if (!active) return;
          if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
            setMicPermissionState(status.state);
          }
        }
      } catch {
        // Browsers without permissions.query still prompt cleanly on click
      }
      if (active) {
        setMicPromptOpen(true);
      }
    };

    const timer = window.setTimeout(checkAndPrompt, 600);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mode, roomToken, streamError]);

  const handleHostVoiceControl = useCallback(
    (action: 'mute' | 'allow_unmute' | 'mute_all', targetSid?: string) => {
      if (modeRef.current !== 'presenting' || !socketRef.current || !roomTokenRef.current) {
        return;
      }
      socketRef.current.emit(
        'screen_voice_host_control',
        { token: roomTokenRef.current, action, target_sid: targetSid },
        (ack?: { ok?: boolean; error?: string }) => {
          if (ack && ack.ok === false) {
            showToast(ack.error || 'Could not update participant mic.', 'error');
            return;
          }
          if (action === 'mute_all') {
            showToast('Muted all participants.', 'info');
          } else if (action === 'mute') {
            showToast('Participant muted.', 'info');
          } else {
            showToast('Participant can unmute now.', 'info');
          }
        }
      );
    },
    [showToast]
  );

  const handleStopRecording = useCallback(async () => {
    const rec = recorderRef.current;
    if (!rec) return;
    recorderRef.current = null;
    setRecSaving(true);
    try {
      const result = await rec.stop();
      setRecordingState('idle');
      setRecordingSeconds(0);
      showToast(
        result.savedToPicker
          ? `Saved recording directly to disk (${result.filename})!`
          : `Downloaded recording (${result.filename})!`,
        'success'
      );
    } catch {
      setRecordingState('idle');
      setRecordingSeconds(0);
      showToast('Recording stopped with save fallback.', 'info');
    } finally {
      setRecSaving(false);
    }
  }, [showToast]);

  const handleStartRecording = useCallback(async () => {
    if (recorderRef.current) return;
    const video = videoRef.current;
    const baseStream =
      modeRef.current === 'presenting'
        ? localStreamRef.current
        : (video?.srcObject as MediaStream | null);

    if (!video || !baseStream) {
      showToast('Wait for video stream to connect before recording.', 'error');
      return;
    }

    try {
      setRecOptionsOpen(false);
      setRecordingSeconds(0);
      const extraAudioStreams: MediaStream[] = Object.values(remoteAudioStreamsRef.current);
      if (recIncludeMic && micStreamRef.current && !micMutedRef.current) {
        extraAudioStreams.push(micStreamRef.current);
      }

      const active = await startClientScreenRecording({
        videoEl: video,
        baseStream,
        includeMic: recIncludeMic && !micStreamRef.current,
        burnAnnotations: recBurnAnnotations,
        renderAnnotationsOverlay: (ctx, w, h) => {
          renderAnnotationsToCanvas(ctx, annotationsRef.current, w, h);
        },
        extraAudioStreams,
        suggestedName: `DropNote-Screen-${roomTokenRef.current || 'live'}`,
        onTick: (sec) => setRecordingSeconds(sec),
        onAutoStop: async (reason) => {
          if (recorderRef.current === active) {
            await handleStopRecording();
            showToast(
              reason === 'limit'
                ? '60-minute max client recording limit reached — file saved.'
                : 'Stream ended — recording saved.',
              'info'
            );
          }
        },
      });
      recorderRef.current = active;
      setRecordingState('recording');
      showToast(
        active.storageMode === 'disk-stream'
          ? 'Recording to disk file (up to 60 min free, zero VPS load)!'
          : 'Recording in browser buffer (up to 60 min free, zero VPS load)!'
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not start recording.', 'error');
    }
  }, [handleStopRecording, recBurnAnnotations, recIncludeMic, showToast]);

  const handlePauseResumeRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.getState() === 'recording') {
      rec.pause();
      setRecordingState('paused');
    } else if (rec.getState() === 'paused') {
      rec.resume();
      setRecordingState('recording');
    }
  }, []);

  const stopPresenting = useCallback(async () => {
    if (recorderRef.current) {
      await handleStopRecording();
    }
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
    setParticipantsOpen(false);
    setViewerCount(0);
    setVideoResolution('');
    showToast('Screen sharing ended.', 'info');
  }, [cleanupMediaAndConnections, handleStopRecording, showToast]);

  // Viewer Join Flow (runs automatically if /screen/:token is opened)
  useEffect(() => {
    if (!paramToken) return;
    let cancelled = false;

    cleanupMediaAndConnections();
    setMode('viewing');
    setRoomToken(paramToken);
    setConnecting(true);
    setStreamError('');
    setMuted(true);
    setChatMessages([]);
    setUnreadChat(0);

    (async () => {
      await loadIceServers();
      if (cancelled) return;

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

          const outboundStream = new MediaStream();
          pc.ontrack = (event) => {
            const incomingStream = event.streams?.[0];
            const track = event.track;
            const streamToAttach =
              incomingStream ||
              (() => {
                outboundStream.addTrack(track);
                return outboundStream;
              })();

            if (videoRef.current) {
              if (videoRef.current.srcObject !== streamToAttach) {
                videoRef.current.srcObject = streamToAttach;
              }
              videoRef.current.play().catch(() => {});
            }
            setHasAudio(streamToAttach.getAudioTracks().length > 0);
          };

          pc.oniceconnectionstatechange = () => {
            const state = pc.iceConnectionState;
            if (state === 'connected' || state === 'completed') {
              setConnecting(false);
              if (videoRef.current) {
                videoRef.current.play().catch(() => {});
              }
            } else if (state === 'failed') {
              setConnecting(false);
              setStreamError(
                'Peer-to-peer stream failed across networks. Ask the host to reshare or ensure TURN relay is configured for remote networks.'
              );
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
    })();

    return () => {
      cancelled = true;
      cleanupMediaAndConnections();
    };
  }, [paramToken, attachCommonSocketListeners, cleanupMediaAndConnections, loadIceServers]);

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
                  Text &amp; Laser
                </span>
                <span className="px-2.5 py-1 rounded-full bg-brand-primary/10 border border-brand-primary/25 text-brand-primary">
                  60m Client Recording
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400">
                  Voice &amp; Host Mute (Up to {maxParticipants})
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
  const activeParticipantCount = participants.length > 0 ? participants.length : viewerCount + 1;
  const drawerOpen = chatOpen || participantsOpen;
  const adaptiveTierLabel =
    viewerCount >= 9 ? '500 kbps' : viewerCount >= 4 ? '850 kbps' : '1.8 Mbps';

  return (
    <div className="pt-24 sm:pt-28 px-3 sm:px-6 pb-10 max-w-7xl mx-auto space-y-4">
      {Object.entries(remoteAudioStreams).map(([sid, stream]) => (
        <RemoteAudioPlayer
          key={sid}
          stream={stream}
          unlockTick={voiceUnlockTick}
          onAutoplayBlocked={() => setVoiceAutoplayBlocked(true)}
        />
      ))}

      {/* Microphone Permission Popup */}
      {micPromptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-surface-card border border-glass-border shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-500 flex items-center justify-center flex-shrink-0">
                  <Mic className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base sm:text-lg text-ink-primary">
                    Enable Microphone Access?
                  </h3>
                  <p className="text-xs font-mono text-ink-muted">Room #{roomToken}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (roomToken) {
                    sessionStorage.setItem(`dropnote_mic_skip_${roomToken}`, '1');
                  }
                  setMicPromptOpen(false);
                }}
                className="p-1.5 rounded-xl text-ink-muted hover:text-ink-primary hover:bg-surface-muted/70 cursor-pointer"
                aria-label="Close microphone prompt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
              Allow microphone permission to speak live with participants in this screen share room. You can mute anytime, and the presenter can moderate mics.
            </p>

            {micPermissionState === 'denied' && (
              <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-600 dark:text-amber-400 leading-relaxed">
                Browser microphone access is currently blocked. Click the lock/site-settings icon in your browser&apos;s address bar, set <strong>Microphone</strong> to <strong>Allow</strong>, then click <strong>Allow Microphone</strong> below.
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (roomToken) {
                    sessionStorage.setItem(`dropnote_mic_skip_${roomToken}`, '1');
                  }
                  setVoiceAutoplayBlocked(false);
                  setVoiceUnlockTick((t) => t + 1);
                  setMicPromptOpen(false);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-surface-muted/80 border border-glass-border text-xs font-semibold text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                Skip (Listen Only)
              </button>
              <button
                type="button"
                disabled={micRequesting}
                onClick={requestAndEnableMic}
                className="flex-[1.3] liquid-button py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{micRequesting ? 'Requesting...' : 'Allow Microphone'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Control Header */}
      <div className="glass-card p-3.5 sm:p-4 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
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

            <button
              type="button"
              onClick={() => {
                setParticipantsOpen((prev) => !prev);
                setChatOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-muted/70 border border-glass-border text-xs font-mono text-ink-secondary hover:border-brand-primary/40 cursor-pointer"
              title="Room participants & voice controls"
            >
              <Users className="w-3.5 h-3.5 text-brand-primary" />
              <span>
                {activeParticipantCount}/{maxParticipants}
              </span>
            </button>

            {videoResolution && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-xl bg-surface-muted/70 border border-glass-border text-[11px] font-mono text-ink-muted">
                {videoResolution}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
            {/* Interactive Room Microphone */}
            <button
              type="button"
              onClick={handleToggleMic}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                hostMuted && mode === 'viewing'
                  ? 'bg-rose-500/12 border-rose-500/30 text-rose-500'
                  : micEnabled && !micMuted
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                    : 'bg-surface-muted/70 border-glass-border text-ink-primary hover:border-brand-primary/40'
              }`}
              title={
                hostMuted && mode === 'viewing'
                  ? 'Muted by host'
                  : micEnabled && !micMuted
                    ? 'Mute your microphone'
                    : 'Turn microphone on'
              }
            >
              {hostMuted && mode === 'viewing' ? (
                <ShieldAlert className="w-4 h-4 text-rose-500" />
              ) : micEnabled && !micMuted ? (
                <Mic className="w-4 h-4 text-emerald-500" />
              ) : (
                <MicOff className="w-4 h-4 text-ink-muted" />
              )}
              <span>
                {hostMuted && mode === 'viewing'
                  ? 'Host Muted'
                  : micEnabled && !micMuted
                    ? 'Mic Live'
                    : 'Mic Off'}
              </span>
            </button>

            {/* Client-Side Recording Controls (45-60 min, Zero VPS) */}
            {recordingState === 'idle' ? (
              <button
                type="button"
                disabled={recSaving}
                onClick={() => setRecOptionsOpen((v) => !v)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  recOptionsOpen
                    ? 'bg-rose-500/15 border-rose-500/35 text-rose-500'
                    : 'bg-surface-muted/70 border-glass-border text-ink-primary hover:border-brand-primary/40'
                }`}
                title="Record up to 60 minutes locally in browser"
              >
                <Video className="w-4 h-4 text-rose-500" />
                <span>{recSaving ? 'Saving...' : 'Record (60m)'}</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/12 border border-rose-500/30">
                <span
                  className={`w-2 h-2 rounded-full bg-rose-500 ${
                    recordingState === 'recording' ? 'animate-pulse' : ''
                  }`}
                />
                <span className="text-[11px] font-mono font-bold text-rose-500">
                  {formatCountdown(recordingSeconds)} / {formatCountdown(MAX_RECORDING_SECONDS)}
                </span>
                <button
                  type="button"
                  onClick={handlePauseResumeRecording}
                  className="p-1 rounded-lg hover:bg-rose-500/20 text-ink-primary cursor-pointer"
                  title={recordingState === 'recording' ? 'Pause recording' : 'Resume recording'}
                >
                  {recordingState === 'recording' ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleStopRecording}
                  disabled={recSaving}
                  className="px-2 py-1 rounded-lg bg-rose-500 text-white text-[10px] font-bold uppercase cursor-pointer"
                  title="Stop & save recording"
                >
                  Save
                </button>
              </div>
            )}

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
                {muted ? (
                  <VolumeX className="w-4 h-4 text-rose-500" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-500" />
                )}
                <span>{muted ? 'Unmute Tab' : 'Tab Audio'}</span>
              </button>
            )}

            {voiceAutoplayBlocked && Object.keys(remoteAudioStreams).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setVoiceAutoplayBlocked(false);
                  setVoiceUnlockTick((t) => t + 1);
                }}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5 cursor-pointer animate-pulse"
                title="Browser blocked audio autoplay — click to hear room voice"
              >
                <Volume2 className="w-4 h-4" />
                <span>Enable Voice</span>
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
              onClick={() => {
                setParticipantsOpen((prev) => !prev);
                setChatOpen(false);
              }}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                participantsOpen
                  ? 'bg-brand-primary/15 border-brand-primary/35 text-brand-primary'
                  : 'bg-surface-muted/70 border-glass-border text-ink-primary hover:border-brand-primary/40'
              }`}
              title="Participants & Host Voice Moderation"
            >
              <Users className="w-4 h-4" />
              <span className="hidden sm:inline">People</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setChatOpen((prev) => !prev);
                setParticipantsOpen(false);
              }}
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
                onClick={async () => {
                  if (recorderRef.current) {
                    await handleStopRecording();
                  }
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

        {/* Client-Side Recording Pre-Start Options Strip */}
        {recOptionsOpen && recordingState === 'idle' && (
          <div className="pt-3 border-t border-glass-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
              <span className="font-mono font-semibold text-ink-primary">
                100% Client Recording (Up to 60 min Free • Zero Server Load)
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recIncludeMic}
                  onChange={(e) => setRecIncludeMic(e.target.checked)}
                  className="accent-brand-primary"
                />
                <span>Include Mic Voice</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recBurnAnnotations}
                  onChange={(e) => setRecBurnAnnotations(e.target.checked)}
                  className="accent-brand-primary"
                />
                <span>Burn Drawings into Video</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRecOptionsOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-surface-muted/70 border border-glass-border text-xs text-ink-secondary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStartRecording}
                className="px-4 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Start Recording</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Video + Paint Canvas Stage + Optional Right Drawer (Participants or Live Chat) */}
      <div className={`grid gap-4 items-stretch ${drawerOpen ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
        <div
          ref={stageRef}
          className={`glass-card p-3 sm:p-4 flex flex-col items-center justify-center ${
            drawerOpen ? 'lg:col-span-8 xl:col-span-9' : ''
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
                  onPlaying={() => setConnecting(false)}
                  onLoadedMetadata={() => {
                    const v = videoRef.current;
                    if (v && v.videoWidth && v.videoHeight) {
                      setVideoAspect(v.videoWidth / v.videoHeight);
                      setVideoResolution(`${v.videoWidth}×${v.videoHeight}`);
                      setConnecting(false);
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

        {drawerOpen && (
          <div className="glass-card p-4 lg:col-span-4 xl:col-span-3 flex flex-col h-[440px] lg:h-[70vh] min-h-[360px]">
            <div className="flex items-center justify-between pb-3 border-b border-glass-border flex-shrink-0 gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setParticipantsOpen(true);
                    setChatOpen(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    participantsOpen
                      ? 'bg-brand-primary/15 text-brand-primary'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  People ({activeParticipantCount}/{maxParticipants})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChatOpen(true);
                    setParticipantsOpen(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1 ${
                    chatOpen
                      ? 'bg-brand-primary/15 text-brand-primary'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  <span>Chat</span>
                  {unreadChat > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold leading-none">
                      {unreadChat}
                    </span>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setChatOpen(false);
                  setParticipantsOpen(false);
                }}
                aria-label="Close drawer"
                className="p-1 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-glass-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {participantsOpen ? (
              <div className="flex-1 min-h-0 flex flex-col pt-3 space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-ink-muted bg-surface-muted/60 border border-glass-border rounded-xl px-3 py-2">
                  <span>
                    Cap: {activeParticipantCount}/{maxParticipants}
                  </span>
                  {mode === 'presenting' && (
                    <span className="text-brand-primary">Stream: {adaptiveTierLabel}</span>
                  )}
                </div>

                {mode === 'presenting' && (
                  <button
                    type="button"
                    onClick={() => handleHostVoiceControl('mute_all')}
                    className="w-full py-2 px-3 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MicOff className="w-3.5 h-3.5" />
                    <span>Mute All Viewers</span>
                  </button>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                  {participants.length === 0 ? (
                    <p className="text-xs text-ink-muted text-center py-8 font-mono">
                      Waiting for participants to sync...
                    </p>
                  ) : (
                    participants.map((p) => {
                      const isSelf = p.sid === selfSid;
                      return (
                        <div
                          key={p.sid}
                          className="p-2.5 rounded-xl bg-surface-muted/50 border border-glass-border flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-ink-primary truncate">
                                {p.name}
                                {isSelf ? ' (You)' : ''}
                              </span>
                            </div>
                            <span
                              className={`text-[10px] font-mono ${
                                p.host_muted
                                  ? 'text-rose-500'
                                  : p.mic_enabled && !p.muted
                                    ? 'text-emerald-500'
                                    : 'text-ink-muted'
                              }`}
                            >
                              {p.host_muted
                                ? 'Locked by Host'
                                : p.mic_enabled && !p.muted
                                  ? 'Speaking / Mic On'
                                  : 'Mic Muted'}
                            </span>
                          </div>

                          {mode === 'presenting' && !isSelf && (
                            <button
                              type="button"
                              onClick={() =>
                                handleHostVoiceControl(
                                  p.host_muted ? 'allow_unmute' : 'mute',
                                  p.sid
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase border cursor-pointer flex-shrink-0 ${
                                p.host_muted
                                  ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-500/12 border-rose-500/25 text-rose-500'
                              }`}
                            >
                              {p.host_muted ? 'Allow' : 'Mute'}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <>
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
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ScreenShare;

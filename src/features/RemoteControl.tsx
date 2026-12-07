import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Hand,
  KeyRound,
  Keyboard,
  Laptop,
  Lock,
  Maximize2,
  Minimize2,
  MousePointer,
  MousePointerClick,
  Move,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Terminal,
  Wifi,
  WifiOff,
  X,
  ArrowUp,
  ArrowDown,
  ZoomIn,
} from 'lucide-react';
import { API_BASE_URL, screenApi } from '../utils/api';
import { useToastStore } from '../components/Toast';
import { useConfirmModalStore } from '../store/useConfirmModalStore';
import { SplitFlapText } from '../components/SplitFlapText';
import { SixDigitCodeInput } from '../components/SixDigitCodeInput';
import { QrShareCard } from '../components/QrShareCard';

type RemoteRole = 'lobby' | 'host' | 'controller';
type PermissionLevel = 'pending' | 'control' | 'view_only';
type TouchControlMode = 'trackpad' | 'direct';

const BRIDGE_WS_URL = 'ws://127.0.0.1:47890';
const BRIDGE_PIN_STORAGE_KEY = 'dropnote_remote_bridge_pin';
const DEFAULT_ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function generateSixDigitCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

function generatePairSecret(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function extractSecretFromHash(hash: string): string {
  const clean = hash.replace(/^#/, '');
  const params = new URLSearchParams(clean);
  return (params.get('k') || '').trim();
}

function detectDeviceLabel(): string {
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'Android Device';
  if (/ipad|tablet/i.test(ua)) return 'Tablet Browser';
  if (/iphone|ipod/i.test(ua)) return 'iPhone Browser';
  if (/windows/i.test(ua)) return 'Windows PC';
  if (/macintosh|mac os/i.test(ua)) return 'Mac';
  if (/linux/i.test(ua)) return 'Linux PC';
  return 'Remote Device';
}

const RemoteControl: React.FC = () => {
  const { token: urlToken } = useParams<{ token?: string }>();
  const navigate = useNavigate();
  const { showToast } = useToastStore();
  const setActiveConnection = useConfirmModalStore((s) => s.setActiveConnection);

  // App role & room state
  const [role, setRole] = useState<RemoteRole>(urlToken ? 'controller' : 'lobby');
  const [roomToken, setRoomToken] = useState<string>(urlToken || '');
  const [pairSecret, setPairSecret] = useState<string>(() =>
    extractSecretFromHash(typeof window !== 'undefined' ? window.location.hash : '')
  );
  const [joinCodeInput, setJoinCodeInput] = useState<string>(urlToken || '');
  const [joinSecretInput, setJoinSecretInput] = useState<string>(() =>
    extractSecretFromHash(typeof window !== 'undefined' ? window.location.hash : '')
  );
  const [needSecretPrompt, setNeedSecretPrompt] = useState<boolean>(false);

  // Permission Popups (Host)
  const [capturePromptOpen, setCapturePromptOpen] = useState<boolean>(false);
  const [captureRequesting, setCaptureRequesting] = useState<boolean>(false);
  const [bridgePromptOpen, setBridgePromptOpen] = useState<boolean>(false);
  const [bridgePinInput, setBridgePinInput] = useState<string>(() => {
    try {
      return localStorage.getItem(BRIDGE_PIN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [bridgeConnecting, setBridgeConnecting] = useState<boolean>(false);
  const [bridgeConnected, setBridgeConnected] = useState<boolean>(false);
  const [bridgePlatform, setBridgePlatform] = useState<string>('');
  const [bridgeError, setBridgeError] = useState<string>('');

  const [incomingRequest, setIncomingRequest] = useState<{
    controllerSid: string;
    deviceName: string;
  } | null>(null);

  // Connection & session telemetry
  const [statusMessage, setStatusMessage] = useState<string>('Ready');
  const [p2pState, setP2pState] = useState<string>('new');
  const [permissionLevel, setPermissionLevel] = useState<PermissionLevel>('pending');
  const [activeControllerSid, setActiveControllerSid] = useState<string | null>(null);
  const [channelAuthenticated, setChannelAuthenticated] = useState<boolean>(false);
  const [lastCommandLabel, setLastCommandLabel] = useState<string>('Waiting for controller...');
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localPreviewStream, setLocalPreviewStream] = useState<MediaStream | null>(null);
  const [videoResolution, setVideoResolution] = useState<string>('');
  const [qrExpiresIn, setQrExpiresIn] = useState<number>(120);

  // Mobile/Tablet Controller UI state
  const [touchMode, setTouchMode] = useState<TouchControlMode>('trackpad');
  const [sensitivity, setSensitivity] = useState<number>(1.45);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [dragHold, setDragHold] = useState<boolean>(false);
  const [keyboardOpen, setKeyboardOpen] = useState<boolean>(false);
  const [textBuffer, setTextBuffer] = useState<string>('');
  const [modCtrl, setModCtrl] = useState<boolean>(false);
  const [modAlt, setModAlt] = useState<boolean>(false);
  const [modShift, setModShift] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Refs for stable callbacks across socket/WebRTC events
  const socketRef = useRef<Socket | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const mouseChannelRef = useRef<RTCDataChannel | null>(null);
  const reliableChannelRef = useRef<RTCDataChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const bridgeWsRef = useRef<WebSocket | null>(null);
  const bridgeAuthedRef = useRef<boolean>(false);
  const iceConfigRef = useRef<RTCConfiguration>(DEFAULT_ICE_SERVERS);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  const hostVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const controllerContainerRef = useRef<HTMLDivElement | null>(null);
  const wakeLockRef = useRef<any>(null);

  const roleRef = useRef<RemoteRole>(role);
  const roomTokenRef = useRef<string>(roomToken);
  const pairSecretRef = useRef<string>(pairSecret);
  const permissionRef = useRef<PermissionLevel>(permissionLevel);
  const channelAuthedRef = useRef<boolean>(channelAuthenticated);
  const sensitivityRef = useRef<number>(sensitivity);
  const dragHoldRef = useRef<boolean>(dragHold);

  roleRef.current = role;
  roomTokenRef.current = roomToken;
  pairSecretRef.current = pairSecret;
  permissionRef.current = permissionLevel;
  channelAuthedRef.current = channelAuthenticated;
  sensitivityRef.current = sensitivity;
  dragHoldRef.current = dragHold;

  // Trackpad touch gesture state
  const gestureRef = useRef<{
    activeCount: number;
    startTime: number;
    maxPointers: number;
    movedPx: number;
    lastX: number;
    lastY: number;
    lastTwoY: number;
    lastTwoX: number;
    pendingDx: number;
    pendingDy: number;
    pendingWheelX: number;
    pendingWheelY: number;
    rafId: number | null;
    draggingButtonDown: boolean;
    lastTapTime: number;
  }>({
    activeCount: 0,
    startTime: 0,
    maxPointers: 0,
    movedPx: 0,
    lastX: 0,
    lastY: 0,
    lastTwoY: 0,
    lastTwoX: 0,
    pendingDx: 0,
    pendingDy: 0,
    pendingWheelX: 0,
    pendingWheelY: 0,
    rafId: null,
    draggingButtonDown: false,
    lastTapTime: 0,
  });

  const pairingUrl = useMemo(() => {
    if (!roomToken || !pairSecret || typeof window === 'undefined') return '';
    return `${window.location.origin}/remote/${roomToken}#k=${pairSecret}`;
  }, [roomToken, pairSecret]);

  const loadIceServers = useCallback(async () => {
    try {
      const res = await screenApi.getIceServers();
      if (Array.isArray(res.data?.iceServers) && res.data.iceServers.length > 0) {
        iceConfigRef.current = { iceServers: res.data.iceServers };
      }
    } catch {
      iceConfigRef.current = DEFAULT_ICE_SERVERS;
    }
  }, []);

  const forwardToBridge = useCallback((msg: Record<string, unknown>) => {
    const ws = bridgeWsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !bridgeAuthedRef.current) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Ignore transient bridge send failure
    }
  }, []);

  const closePeerOnly = useCallback(() => {
    if (mouseChannelRef.current) {
      try {
        mouseChannelRef.current.close();
      } catch {
        // Ignore
      }
      mouseChannelRef.current = null;
    }
    if (reliableChannelRef.current) {
      try {
        reliableChannelRef.current.close();
      } catch {
        // Ignore
      }
      reliableChannelRef.current = null;
    }
    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }
    pendingIceRef.current = [];
    setChannelAuthenticated(false);
    setP2pState('closed');
  }, []);

  const cleanupAll = useCallback(() => {
    closePeerOnly();
    if (socketRef.current) {
      if (roomTokenRef.current) {
        socketRef.current.emit('remote_leave', { token: roomTokenRef.current });
      }
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (wakeLockRef.current) {
      try {
        wakeLockRef.current.release();
      } catch {
        // Ignore
      }
      wakeLockRef.current = null;
    }
    setLocalPreviewStream(null);
    setRemoteStream(null);
    setActiveControllerSid(null);
    setIncomingRequest(null);
    setPermissionLevel('pending');
    setActiveConnection(null);
  }, [closePeerOnly, setActiveConnection]);

  useEffect(() => {
    return () => {
      if (bridgeWsRef.current) {
        bridgeWsRef.current.close();
        bridgeWsRef.current = null;
      }
      cleanupAll();
    };
  }, [cleanupAll]);

  // Attach host preview stream and remote video stream
  useEffect(() => {
    if (hostVideoRef.current) {
      hostVideoRef.current.srcObject = localPreviewStream;
    }
  }, [localPreviewStream]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Countdown timer for QR pairing freshness on Host
  useEffect(() => {
    if (role !== 'host' || activeControllerSid) return;
    const timer = window.setInterval(() => {
      setQrExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [role, activeControllerSid]);

  // Local panic hotkey (Ctrl+Shift+Esc) while hosting
  useEffect(() => {
    if (role !== 'host') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'Escape') {
        e.preventDefault();
        socketRef.current?.emit('remote_revoke', { token: roomTokenRef.current });
        closePeerOnly();
        setActiveControllerSid(null);
        setIncomingRequest(null);
        setPermissionLevel('pending');
        showToast('Remote access panic-stopped via Ctrl+Shift+Esc', 'info');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [role, closePeerOnly, showToast]);

  // =========================================================
  // Local Desktop Bridge Connection (ws://127.0.0.1:47890)
  // =========================================================

  const connectLocalBridge = useCallback(
    (pinToTry: string, quiet = false): Promise<boolean> => {
      return new Promise((resolve) => {
        const cleanPin = pinToTry.trim().toUpperCase();
        if (!cleanPin) {
          if (!quiet) setBridgeError('Enter the 6-character Local Bridge PIN shown in the bridge terminal.');
          resolve(false);
          return;
        }

        if (bridgeWsRef.current) {
          try {
            bridgeWsRef.current.close();
          } catch {
            // Ignore
          }
          bridgeWsRef.current = null;
        }
        bridgeAuthedRef.current = false;
        setBridgeConnected(false);
        setBridgeConnecting(true);
        setBridgeError('');

        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          setBridgeConnecting(false);
          resolve(ok);
        };

        try {
          const ws = new WebSocket(BRIDGE_WS_URL);
          const timeoutId = window.setTimeout(() => {
            if (!settled) {
              try {
                ws.close();
              } catch {
                // Ignore
              }
              if (!quiet) {
                setBridgeError('Local Bridge not detected on 127.0.0.1:47890. Start the bridge first or choose View Only.');
              }
              finish(false);
            }
          }, 2500);

          ws.onopen = () => {
            ws.send(JSON.stringify({ type: 'auth', pin: cleanPin }));
          };

          ws.onmessage = (event) => {
            try {
              const data = JSON.parse(String(event.data || '{}'));
              if (data.type === 'auth_ok') {
                window.clearTimeout(timeoutId);
                bridgeWsRef.current = ws;
                bridgeAuthedRef.current = true;
                setBridgeConnected(true);
                setBridgePlatform(String(data.platform || 'Desktop'));
                setBridgeError('');
                try {
                  localStorage.setItem(BRIDGE_PIN_STORAGE_KEY, cleanPin);
                } catch {
                  // Ignore storage failures
                }
                if (socketRef.current && roomTokenRef.current) {
                  socketRef.current.emit('remote_refresh_pair', {
                    token: roomTokenRef.current,
                    bridge_ready: true,
                    pair_ttl_seconds: 120,
                  });
                }
                finish(true);
              } else if (data.type === 'auth_error') {
                window.clearTimeout(timeoutId);
                bridgeAuthedRef.current = false;
                setBridgeConnected(false);
                if (!quiet) setBridgeError(data.error || 'Invalid Local Bridge PIN.');
                ws.close();
                finish(false);
              }
            } catch {
              // Ignore malformed JSON
            }
          };

          ws.onerror = () => {
            window.clearTimeout(timeoutId);
            bridgeAuthedRef.current = false;
            setBridgeConnected(false);
            if (!quiet) {
              setBridgeError('Could not reach Local Bridge (127.0.0.1:47890). Run Start-DropNote-Bridge.bat or choose View Only.');
            }
            finish(false);
          };

          ws.onclose = () => {
            bridgeAuthedRef.current = false;
            setBridgeConnected(false);
          };
        } catch {
          setBridgeConnecting(false);
          finish(false);
        }
      });
    },
    []
  );

  // =========================================================
  // Host Logic: Capture + WebRTC + Incoming Input Handling
  // =========================================================

  const handleHostIncomingData = useCallback(
    (raw: string) => {
      let msg: any;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'auth') {
        const supplied = String(msg.secret || '').trim();
        if (supplied && supplied === pairSecretRef.current) {
          channelAuthedRef.current = true;
          setChannelAuthenticated(true);
          if (reliableChannelRef.current?.readyState === 'open') {
            reliableChannelRef.current.send(JSON.stringify({ type: 'auth_ok' }));
          }
          setLastCommandLabel('P2P session verified via #k secret');
        } else {
          channelAuthedRef.current = false;
          setChannelAuthenticated(false);
          showToast('Remote secret verification failed — blocking input', 'error');
        }
        return;
      }

      if (!channelAuthedRef.current) return;
      if (permissionRef.current !== 'control') return;

      if (msg.type === 'mouse_rel') {
        setLastCommandLabel(`Cursor move (${Math.round(msg.dx || 0)}, ${Math.round(msg.dy || 0)})`);
      } else if (msg.type === 'mouse_abs') {
        setLastCommandLabel(`Touch pointer (${Math.round((msg.nx || 0) * 100)}%, ${Math.round((msg.ny || 0) * 100)}%)`);
      } else if (msg.type === 'mouse_btn') {
        setLastCommandLabel(`${msg.button || 'left'} ${msg.action || 'click'}`);
      } else if (msg.type === 'wheel') {
        setLastCommandLabel(`Scroll (${msg.dy > 0 ? 'up' : 'down'})`);
      } else if (msg.type === 'key' || msg.type === 'text') {
        setLastCommandLabel(`Key input`);
      }

      forwardToBridge(msg);
    },
    [showToast, forwardToBridge]
  );

  const startHostOfferToController = useCallback(
    async (controllerSid: string) => {
      if (!localStreamRef.current || !socketRef.current || !roomTokenRef.current) return;
      closePeerOnly();
      await loadIceServers();

      const pc = new RTCPeerConnection(iceConfigRef.current);
      peerRef.current = pc;

      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });

      // Unreliable unordered channel for ultra-smooth cursor movement & wheel scroll
      const mouseCh = pc.createDataChannel('mouse_stream', {
        ordered: false,
        maxRetransmits: 0,
      });
      mouseChannelRef.current = mouseCh;
      mouseCh.onmessage = (e) => handleHostIncomingData(String(e.data));

      // Reliable ordered channel for clicks, drag, keys, and #k auth handshake
      const reliableCh = pc.createDataChannel('input_reliable', {
        ordered: true,
      });
      reliableChannelRef.current = reliableCh;
      reliableCh.onmessage = (e) => handleHostIncomingData(String(e.data));

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit('remote_signal', {
            token: roomTokenRef.current,
            target_sid: controllerSid,
            signal: { type: 'candidate', candidate: event.candidate },
          });
        }
      };

      pc.onconnectionstatechange = () => {
        setP2pState(pc.connectionState);
        if (pc.connectionState === 'connected') {
          setStatusMessage('Direct P2P Connected');
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current.emit('remote_signal', {
        token: roomTokenRef.current,
        target_sid: controllerSid,
        signal: { type: 'offer', sdp: pc.localDescription },
      });
    },
    [closePeerOnly, handleHostIncomingData, loadIceServers]
  );

  const launchHostSession = useCallback(async () => {
    setCaptureRequesting(true);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 30, max: 60 },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        const s = vTrack.getSettings();
        if (s.width && s.height) {
          setVideoResolution(`${s.width}×${s.height}${s.frameRate ? ` • ${Math.round(s.frameRate)}fps` : ''}`);
        }
        vTrack.onended = () => {
          cleanupAll();
          setRole('lobby');
          setStatusMessage('Screen capture stopped');
        };
      }

      localStreamRef.current = stream;
      setLocalPreviewStream(stream);
      setCapturePromptOpen(false);

      const newToken = generateSixDigitCode();
      const newSecret = generatePairSecret();
      setRoomToken(newToken);
      setPairSecret(newSecret);
      setQrExpiresIn(120);
      setRole('host');
      setStatusMessage('Connecting signaling...');
      setActiveConnection({
        featureName: 'Remote PC',
        routePrefix: '/remote',
        roomCode: newToken,
        details: 'Active P2P desktop remote host session',
      });

      await loadIceServers();
      const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
      const socket = io(socketUrl);
      socketRef.current = socket;

      // Quietly try saved bridge PIN if available
      let autoBridgeReady = false;
      if (bridgePinInput.trim()) {
        autoBridgeReady = await connectLocalBridge(bridgePinInput, true);
      }
      if (!autoBridgeReady) {
        setBridgePromptOpen(true);
      }

      socket.on('connect', () => {
        socket.emit('remote_join', {
          token: newToken,
          role: 'host',
          device_name: detectDeviceLabel(),
          bridge_ready: autoBridgeReady,
          pair_ttl_seconds: 120,
        });
      });

      socket.on('remote_room_state', () => {
        setStatusMessage('Ready — Scan QR code from Mobile or Tablet');
      });

      socket.on('remote_controller_request', (req: { controller_sid: string; device_name: string }) => {
        setIncomingRequest({
          controllerSid: req.controller_sid,
          deviceName: req.device_name || 'Mobile / Tablet Controller',
        });
      });

      socket.on('remote_controller_ready', async (data: { controller_sid: string; permission: PermissionLevel }) => {
        setActiveControllerSid(data.controller_sid);
        setPermissionLevel(data.permission);
        setStatusMessage('Establishing Direct P2P connection...');
        await startHostOfferToController(data.controller_sid);
      });

      socket.on('remote_signal', async ({ signal }: { from_sid: string; signal: any }) => {
        const pc = peerRef.current;
        if (!pc) return;
        try {
          if (signal.type === 'answer' && signal.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            for (const cand of pendingIceRef.current) {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            }
            pendingIceRef.current = [];
          } else if (signal.type === 'candidate' && signal.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } else {
              pendingIceRef.current.push(signal.candidate);
            }
          }
        } catch {
          // Ignore transient SDP/ICE races
        }
      });

      socket.on('remote_controller_left', () => {
        closePeerOnly();
        setActiveControllerSid(null);
        setIncomingRequest(null);
        setPermissionLevel('pending');
        setStatusMessage('Controller disconnected — scan QR to reconnect');
        showToast('Mobile controller disconnected', 'info');
      });
    } catch (err: any) {
      setCapturePromptOpen(false);
      showToast(err?.name === 'NotAllowedError' ? 'Screen capture permission declined.' : 'Unable to start screen capture.', 'error');
    } finally {
      setCaptureRequesting(false);
    }
  }, [
    showToast,
    bridgePinInput,
    cleanupAll,
    closePeerOnly,
    connectLocalBridge,
    loadIceServers,
    setActiveConnection,
    startHostOfferToController,
  ]);

  const handleHostDecision = (decision: 'control' | 'view_only' | 'deny') => {
    const target = incomingRequest?.controllerSid || activeControllerSid;
    if (!target || !socketRef.current || !roomToken) return;
    socketRef.current.emit('remote_control_decision', {
      token: roomToken,
      target_sid: target,
      decision,
    });
    setIncomingRequest(null);
    if (decision === 'deny') {
      closePeerOnly();
      setActiveControllerSid(null);
      setPermissionLevel('pending');
      showToast('Remote access request denied', 'info');
    } else {
      setPermissionLevel(decision);
    }
  };

  const refreshQrSession = () => {
    const newSecret = generatePairSecret();
    setPairSecret(newSecret);
    setQrExpiresIn(120);
    socketRef.current?.emit('remote_refresh_pair', {
      token: roomToken,
      pair_ttl_seconds: 120,
      bridge_ready: bridgeAuthedRef.current,
    });
    showToast('Fresh QR pairing code generated (valid 2 min)', 'success');
  };

  const stopHostSession = () => {
    socketRef.current?.emit('remote_revoke', { token: roomToken });
    cleanupAll();
    setRole('lobby');
    setRoomToken('');
    setPairSecret('');
    navigate('/remote', { replace: true });
    showToast('Remote Desktop session stopped', 'info');
  };

  // =========================================================
  // Mobile / Tablet Controller Logic
  // =========================================================

  const sendStreamInput = useCallback((msg: Record<string, unknown>) => {
    if (permissionRef.current !== 'control' || !channelAuthedRef.current) return;
    const ch = mouseChannelRef.current;
    if (ch && ch.readyState === 'open') {
      try {
        ch.send(JSON.stringify(msg));
        return;
      } catch {
        // Fallback to reliable
      }
    }
    const rel = reliableChannelRef.current;
    if (rel && rel.readyState === 'open') {
      rel.send(JSON.stringify(msg));
    }
  }, []);

  const sendReliableInput = useCallback((msg: Record<string, unknown>) => {
    if (permissionRef.current !== 'control' || !channelAuthedRef.current) return;
    const rel = reliableChannelRef.current;
    if (rel && rel.readyState === 'open') {
      rel.send(JSON.stringify(msg));
    }
  }, []);

  const startControllerSession = useCallback(
    async (targetToken: string, secret: string) => {
      cleanupAll();
      const cleanToken = targetToken.trim();
      const cleanSecret = secret.trim();
      if (!/^\d{6}$/.test(cleanToken)) {
        showToast('Enter a valid 6-digit Remote Room code', 'error');
        return;
      }
      if (!cleanSecret) {
        setRoomToken(cleanToken);
        setJoinCodeInput(cleanToken);
        setNeedSecretPrompt(true);
        return;
      }

      setNeedSecretPrompt(false);
      setRoomToken(cleanToken);
      setPairSecret(cleanSecret);
      setRole('controller');
      setPermissionLevel('pending');
      setStatusMessage('Waiting for desktop host permission...');
      setActiveConnection({
        featureName: 'Remote PC',
        routePrefix: '/remote',
        roomCode: cleanToken,
        details: 'Active P2P remote controller session',
      });

      // Keep screen awake on mobile devices while controlling
      try {
        if ('wakeLock' in navigator) {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        }
      } catch {
        // Ignore if unsupported
      }

      await loadIceServers();
      const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
      const socket = io(socketUrl);
      socketRef.current = socket;

      socket.on('connect', () => {
        socket.emit('remote_join', {
          token: cleanToken,
          role: 'controller',
          device_name: detectDeviceLabel(),
        });
      });

      socket.on('remote_waiting_approval', () => {
        setStatusMessage('Waiting for laptop/PC owner to tap Allow...');
      });

      socket.on('remote_approved', (payload: { permission: PermissionLevel }) => {
        setPermissionLevel(payload.permission);
        setStatusMessage(
          payload.permission === 'control'
            ? 'Approved! Connecting Direct P2P video & input...'
            : 'Approved in View-Only mode! Connecting video...'
        );
      });

      socket.on('remote_denied', (payload: { reason?: string }) => {
        showToast(payload.reason || 'Desktop host denied remote access.', 'error');
        cleanupAll();
        setRole('lobby');
        navigate('/remote', { replace: true });
      });

      socket.on('remote_revoked', (payload: { reason?: string }) => {
        showToast(payload.reason || 'Session stopped by desktop host.', 'info');
        cleanupAll();
        setRole('lobby');
        navigate('/remote', { replace: true });
      });

      socket.on('remote_ended', (payload: { reason?: string }) => {
        showToast(payload.reason || 'Desktop host went offline.', 'info');
        cleanupAll();
        setRole('lobby');
        navigate('/remote', { replace: true });
      });

      socket.on('remote_error', (payload: { error?: string }) => {
        showToast(payload.error || 'Could not connect to remote host.', 'error');
        cleanupAll();
        setRole('lobby');
        navigate('/remote', { replace: true });
      });

      socket.on('remote_signal', async ({ from_sid, signal }: { from_sid: string; signal: any }) => {
        try {
          let pc = peerRef.current;
          if (signal.type === 'offer' && signal.sdp) {
            closePeerOnly();
            pc = new RTCPeerConnection(iceConfigRef.current);
            peerRef.current = pc;

            pc.ontrack = (event) => {
              const stream = event.streams[0] || new MediaStream([event.track]);
              setRemoteStream(stream);
            };

            pc.ondatachannel = (event) => {
              const ch = event.channel;
              if (ch.label === 'mouse_stream') {
                mouseChannelRef.current = ch;
              } else if (ch.label === 'input_reliable') {
                reliableChannelRef.current = ch;
                ch.onopen = () => {
                  ch.send(JSON.stringify({ type: 'auth', secret: pairSecretRef.current }));
                };
                ch.onmessage = (msgEvt) => {
                  try {
                    const parsed = JSON.parse(String(msgEvt.data || '{}'));
                    if (parsed.type === 'auth_ok') {
                      channelAuthedRef.current = true;
                      setChannelAuthenticated(true);
                      setStatusMessage(
                        permissionRef.current === 'control'
                          ? 'Direct P2P Live • Full Control Active'
                          : 'Direct P2P Live • View Only'
                      );
                    }
                  } catch {
                    // Ignore
                  }
                };
              }
            };

            pc.onicecandidate = (iceEvent) => {
              if (iceEvent.candidate && socketRef.current) {
                socketRef.current.emit('remote_signal', {
                  token: cleanToken,
                  target_sid: from_sid,
                  signal: { type: 'candidate', candidate: iceEvent.candidate },
                });
              }
            };

            pc.onconnectionstatechange = () => {
              setP2pState(pc!.connectionState);
            };

            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            for (const cand of pendingIceRef.current) {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            }
            pendingIceRef.current = [];

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socketRef.current?.emit('remote_signal', {
              token: cleanToken,
              target_sid: from_sid,
              signal: { type: 'answer', sdp: pc.localDescription },
            });
          } else if (signal.type === 'candidate' && signal.candidate && pc) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } else {
              pendingIceRef.current.push(signal.candidate);
            }
          }
        } catch {
          // Ignore transient negotiation race
        }
      });
    },
    [showToast, cleanupAll, closePeerOnly, loadIceServers, navigate, setActiveConnection]
  );

  // Auto-join if route is /remote/:token
  const autoJoinedRef = useRef<string>('');
  useEffect(() => {
    if (!urlToken) return;
    if (autoJoinedRef.current === urlToken) return;
    autoJoinedRef.current = urlToken;
    const hashSecret = extractSecretFromHash(window.location.hash);
    if (hashSecret) {
      startControllerSession(urlToken, hashSecret);
    } else {
      setRole('controller');
      setRoomToken(urlToken);
      setJoinCodeInput(urlToken);
      setNeedSecretPrompt(true);
    }
  }, [urlToken, startControllerSession]);

  // =========================================================
  // Touchpad & Direct Touch Gesture Handlers (Mobile/Tablet)
  // =========================================================

  const scheduleFlushMotion = useCallback(() => {
    const g = gestureRef.current;
    if (g.rafId !== null) return;
    g.rafId = window.requestAnimationFrame(() => {
      g.rafId = null;
      if (Math.abs(g.pendingDx) >= 0.5 || Math.abs(g.pendingDy) >= 0.5) {
        const dx = g.pendingDx;
        const dy = g.pendingDy;
        g.pendingDx = 0;
        g.pendingDy = 0;
        sendStreamInput({ type: 'mouse_rel', dx, dy });
      }
      if (Math.abs(g.pendingWheelX) >= 4 || Math.abs(g.pendingWheelY) >= 4) {
        const wx = Math.round(g.pendingWheelX);
        const wy = Math.round(g.pendingWheelY);
        g.pendingWheelX = 0;
        g.pendingWheelY = 0;
        sendStreamInput({ type: 'wheel', dx: wx, dy: wy });
      }
    });
  }, [sendStreamInput]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (permissionLevel !== 'control' || !channelAuthenticated) return;
    const g = gestureRef.current;
    const count = e.touches.length;
    g.activeCount = count;
    g.maxPointers = Math.max(g.maxPointers, count);

    if (count === 1) {
      const t = e.touches[0];
      g.startTime = Date.now();
      g.movedPx = 0;
      g.lastX = t.clientX;
      g.lastY = t.clientY;
      g.maxPointers = 1;

      if (touchMode === 'trackpad') {
        const now = Date.now();
        // Double-tap-and-hold initiates drag
        if (now - g.lastTapTime < 260 && !dragHoldRef.current) {
          g.draggingButtonDown = true;
          sendReliableInput({ type: 'mouse_btn', button: 'left', action: 'down' });
        }
      }
    } else if (count >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      g.lastTwoX = (t0.clientX + t1.clientX) / 2;
      g.lastTwoY = (t0.clientY + t1.clientY) / 2;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (permissionLevel !== 'control' || !channelAuthenticated) return;
    e.preventDefault();
    const g = gestureRef.current;

    if (e.touches.length === 1 && touchMode === 'trackpad') {
      const t = e.touches[0];
      const rawDx = t.clientX - g.lastX;
      const rawDy = t.clientY - g.lastY;
      g.lastX = t.clientX;
      g.lastY = t.clientY;
      g.movedPx += Math.hypot(rawDx, rawDy);
      g.pendingDx += rawDx * sensitivityRef.current;
      g.pendingDy += rawDy * sensitivityRef.current;
      scheduleFlushMotion();
    } else if (e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const midX = (t0.clientX + t1.clientX) / 2;
      const midY = (t0.clientY + t1.clientY) / 2;
      const dx = midX - g.lastTwoX;
      const dy = midY - g.lastTwoY;
      g.lastTwoX = midX;
      g.lastTwoY = midY;
      g.movedPx += Math.hypot(dx, dy);
      // Natural mobile-to-desktop wheel scroll scaling (120 = 1 Windows wheel notch)
      g.pendingWheelY += dy * 3.2;
      g.pendingWheelX += -dx * 2.4;
      scheduleFlushMotion();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (permissionLevel !== 'control' || !channelAuthenticated) return;
    const g = gestureRef.current;

    if (e.touches.length === 0) {
      const elapsed = Date.now() - g.startTime;
      if (g.draggingButtonDown) {
        g.draggingButtonDown = false;
        sendReliableInput({ type: 'mouse_btn', button: 'left', action: 'up' });
      } else if (elapsed < 260 && g.movedPx < 12) {
        if (g.maxPointers >= 2) {
          sendReliableInput({ type: 'mouse_btn', button: 'right', action: 'click' });
        } else if (touchMode === 'direct' && remoteVideoRef.current) {
          const rect = remoteVideoRef.current.getBoundingClientRect();
          const lastTouch = e.changedTouches[0];
          const nx = Math.max(0, Math.min(1, (lastTouch.clientX - rect.left) / Math.max(1, rect.width)));
          const ny = Math.max(0, Math.min(1, (lastTouch.clientY - rect.top) / Math.max(1, rect.height)));
          sendStreamInput({ type: 'mouse_abs', nx, ny });
          window.setTimeout(() => {
            sendReliableInput({ type: 'mouse_btn', button: 'left', action: 'click' });
          }, 18);
        } else {
          g.lastTapTime = Date.now();
          sendReliableInput({ type: 'mouse_btn', button: 'left', action: 'click' });
        }
      }
      g.maxPointers = 0;
      g.activeCount = 0;
    }
  };

  // Desktop mouse fallback when testing controller on a laptop/tablet with pointer
  const handleSurfaceMouseClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (touchMode !== 'direct' || permissionLevel !== 'control' || !channelAuthenticated) return;
    if (!remoteVideoRef.current) return;
    const rect = remoteVideoRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    sendStreamInput({ type: 'mouse_abs', nx, ny });
    window.setTimeout(() => {
      sendReliableInput({
        type: 'mouse_btn',
        button: e.button === 2 ? 'right' : 'left',
        action: 'click',
      });
    }, 15);
  };

  const toggleDragHold = () => {
    const next = !dragHold;
    setDragHold(next);
    sendReliableInput({ type: 'mouse_btn', button: 'left', action: next ? 'down' : 'up' });
  };

  const sendSpecialKey = (key: string) => {
    sendReliableInput({
      type: 'key',
      key,
      ctrl: modCtrl,
      alt: modAlt,
      shift: modShift,
    });
    setModCtrl(false);
    setModAlt(false);
    setModShift(false);
  };

  const sendTypedText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textBuffer) return;
    sendReliableInput({ type: 'text', text: textBuffer });
    setTextBuffer('');
  };

  const toggleFullscreen = async () => {
    const el = controllerContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label} copied to clipboard`, 'success');
    } catch {
      showToast(`Unable to copy ${label}`, 'error');
    }
  };

  // =========================================================
  // Render
  // =========================================================

  return (
    <div className="pt-28 pb-16 px-4 sm:px-6 max-w-6xl mx-auto">
      {/* Lobby */}
      {role === 'lobby' && (
        <div className="space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-primary/10 border border-brand-primary/25 text-brand-primary text-xs font-semibold">
              <Wifi className="w-3.5 h-3.5" />
              <span>Zero-VPS-Load Direct WebRTC P2P</span>
            </div>
            <h1 className="font-display font-bold text-3xl sm:text-5xl text-ink-primary tracking-tight">
              QR Remote Desktop Control
            </h1>
            <p className="text-sm sm:text-base text-ink-muted leading-relaxed">
              Scan a QR code from your phone or tablet to control your laptop or PC in real time—complete with smooth cursor movement, 2-finger scroll, left &amp; right clicks, and explicit permission popups.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Host Card */}
            <div className="glass-card p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-brand-primary/15 border border-brand-primary/25 text-brand-primary flex items-center justify-center">
                  <Laptop className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-ink-primary">
                    Host This Computer
                  </h2>
                  <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                    Share your screen directly via WebRTC and generate a Zero-Knowledge QR code. Every permission (screen capture, local OS bridge, and controller approval) asks via popup first.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs text-ink-secondary">
                  <div className="p-3 rounded-2xl bg-surface-muted/50 border border-glass-border flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                    <span>#k Secret Never Hits VPS</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-surface-muted/50 border border-glass-border flex items-center gap-2">
                    <MousePointerClick className="w-4 h-4 text-brand-primary flex-shrink-0" />
                    <span>Scroll, Left &amp; Right Click</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCapturePromptOpen(true)}
                className="liquid-button w-full py-3.5 text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Laptop className="w-4 h-4" />
                <span>Start Remote Host &amp; Generate QR</span>
              </button>
            </div>

            {/* Controller Card */}
            <div className="glass-card p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-500 flex items-center justify-center">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-ink-primary">
                    Join From Mobile / Tablet
                  </h2>
                  <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                    Usually you just scan the QR code with your camera. Or enter the 6-digit room code + pairing secret manually below.
                  </p>
                </div>

                <div className="space-y-3">
                  <SixDigitCodeInput
                    value={joinCodeInput}
                    onChange={setJoinCodeInput}
                    size="md"
                  />
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={joinSecretInput}
                      onChange={(e) => setJoinSecretInput(e.target.value)}
                      placeholder="Pairing Secret (auto-filled when scanning QR)"
                      className="glass-input pl-10 text-xs sm:text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => startControllerSession(joinCodeInput, joinSecretInput)}
                className="btn-secondary w-full py-3.5 text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Smartphone className="w-4 h-4" />
                <span>Request Access</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Host Active Session */}
      {role === 'host' && (
        <div className="space-y-6">
          {/* Top Control Bar */}
          <div className="glass-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="px-3 py-1.5 rounded-full bg-brand-primary/15 border border-brand-primary/30 text-brand-primary text-xs font-mono font-bold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>HOST #{roomToken}</span>
              </div>
              {videoResolution && (
                <span className="text-xs font-mono text-ink-muted bg-surface-muted/70 px-2.5 py-1 rounded-full border border-glass-border">
                  {videoResolution}
                </span>
              )}
              <button
                type="button"
                onClick={() => setBridgePromptOpen(true)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  bridgeConnected
                    ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/12 border-amber-500/30 text-amber-600 dark:text-amber-400'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>
                  {bridgeConnected
                    ? `OS Bridge Connected (${bridgePlatform || 'Desktop'})`
                    : 'View-Only (Enable OS Input Bridge)'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeControllerSid && (
                <button
                  type="button"
                  onClick={() =>
                    handleHostDecision(permissionLevel === 'control' ? 'view_only' : 'control')
                  }
                  disabled={permissionLevel === 'view_only' && !bridgeConnected}
                  className="btn-secondary px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {permissionLevel === 'control' ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Switch to View-Only</span>
                    </>
                  ) : (
                    <>
                      <MousePointer className="w-3.5 h-3.5" />
                      <span>Grant Full Control</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={refreshQrSession}
                className="btn-secondary px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh QR ({qrExpiresIn}s)</span>
              </button>

              <button
                type="button"
                onClick={stopHostSession}
                className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Panic Stop (Ctrl+Shift+Esc)</span>
              </button>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* QR & Pairing Panel (Reusing QrShareCard) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="glass-card p-5 space-y-4">
                <div className="text-center space-y-1">
                  <p className="text-xs font-mono uppercase tracking-wider text-ink-muted">
                    Remote Pairing Code
                  </p>
                  <div className="flex justify-center">
                    <SplitFlapText text={roomToken} />
                  </div>
                </div>

                <QrShareCard
                  value={pairingUrl}
                  title="Scan QR From Mobile / Tablet"
                  description="Client-side QR includes #k secret locally — zero video or control secret ever touches VPS."
                  qrWidth={280}
                  qrClassName="w-32 h-32 object-contain"
                  onCopyLink={() => copyText(pairingUrl, 'Remote pairing link')}
                  copyLabel="Copy Full Pairing Link"
                />

                <div className="p-3.5 rounded-2xl bg-surface-muted/50 border border-glass-border space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted">Signaling / P2P</span>
                    <span className="font-mono font-semibold text-ink-primary">{p2pState}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted">Permission</span>
                    <span className="font-semibold text-ink-primary">
                      {activeControllerSid
                        ? permissionLevel === 'control'
                          ? 'Full Control'
                          : 'View Only'
                        : 'No Active Controller'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted">Last Input</span>
                    <span className="font-mono text-ink-secondary truncate max-w-[190px]">
                      {lastCommandLabel}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Screen Preview */}
            <div className="lg:col-span-7 glass-card p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span className="font-semibold text-ink-primary">{statusMessage}</span>
                {channelAuthenticated && (
                  <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Encrypted P2P DataChannel Verified
                  </span>
                )}
              </div>
              <div className="rounded-2xl overflow-hidden bg-slate-950 border border-glass-border aspect-video flex items-center justify-center">
                <video
                  ref={hostVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile / Tablet Controller View */}
      {role === 'controller' && (
        <div
          ref={controllerContainerRef}
          className={`space-y-4 ${isFullscreen ? 'bg-slate-950 p-3 min-h-screen flex flex-col justify-between' : ''}`}
        >
          {/* Manual Secret Prompt when joined via 6-digit code */}
          {needSecretPrompt && (
            <div className="glass-card p-6 max-w-md mx-auto space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-brand-primary/15 text-brand-primary flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-lg text-ink-primary">
                    Enter Pairing Secret (#k)
                  </h2>
                  <p className="text-xs text-ink-muted">Room #{roomToken}</p>
                </div>
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed">
                For zero-knowledge security, the VPS never receives your unlock secret. Paste it from the laptop link or scan the QR code directly.
              </p>
              <input
                type="text"
                value={joinSecretInput}
                onChange={(e) => setJoinSecretInput(e.target.value)}
                placeholder="Paste pairing secret"
                className="glass-input font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => startControllerSession(roomToken, joinSecretInput)}
                className="liquid-button w-full py-3 text-sm font-semibold"
              >
                Verify &amp; Request Host Approval
              </button>
            </div>
          )}

          {!needSecretPrompt && (
            <>
              {/* Controller Status Header */}
              <div className="glass-card p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-full bg-brand-primary/15 text-brand-primary text-xs font-mono font-bold">
                    #{roomToken}
                  </span>
                  <span className="text-xs sm:text-sm font-medium text-ink-primary">{statusMessage}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTouchMode((m) => (m === 'trackpad' ? 'direct' : 'trackpad'))}
                    className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {touchMode === 'trackpad' ? (
                      <>
                        <Move className="w-3.5 h-3.5 text-brand-primary" />
                        <span>Trackpad Mode</span>
                      </>
                    ) : (
                      <>
                        <Hand className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Direct Touch</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setZoomScale((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1))}
                    className="btn-secondary px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                    title="Toggle Zoom"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>{zoomScale}x</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="btn-secondary p-2"
                    aria-label="Toggle fullscreen"
                  >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      cleanupAll();
                      setRole('lobby');
                      navigate('/remote', { replace: true });
                    }}
                    className="px-3 py-1.5 rounded-full bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Disconnect
                  </button>
                </div>
              </div>

              {/* Remote Desktop Interactive Surface */}
              <div
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onClick={handleSurfaceMouseClick}
                onContextMenu={(e) => e.preventDefault()}
                className="relative rounded-3xl overflow-auto bg-slate-950 border border-glass-border shadow-2xl min-h-[46vh] max-h-[72vh] flex items-center justify-center touch-none select-none"
              >
                {!remoteStream ? (
                  <div className="p-8 text-center space-y-2 text-slate-300">
                    <WifiOff className="w-8 h-8 mx-auto text-brand-primary animate-pulse" />
                    <p className="text-sm font-semibold">{statusMessage}</p>
                    <p className="text-xs text-slate-400">
                      1-finger drag = move cursor · 1-tap = Left Click · 2-finger tap = Right Click · 2-finger slide = Scroll
                    </p>
                  </div>
                ) : (
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{ transform: `scale(${zoomScale})`, transformOrigin: 'center center' }}
                    className="w-full h-full object-contain transition-transform duration-150 pointer-events-none"
                  />
                )}
              </div>

              {/* Tactile Mouse, Scroll & Keyboard Control Bar */}
              {permissionLevel === 'control' && channelAuthenticated && (
                <div className="glass-card p-3 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          sendReliableInput({ type: 'mouse_btn', button: 'left', action: 'click' })
                        }
                        className="liquid-button px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MousePointerClick className="w-3.5 h-3.5" />
                        <span>Left Click</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          sendReliableInput({ type: 'mouse_btn', button: 'right', action: 'click' })
                        }
                        className="btn-secondary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MousePointer className="w-3.5 h-3.5" />
                        <span>Right Click</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleDragHold}
                        className={`px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
                          dragHold
                            ? 'bg-brand-primary text-white border-brand-primary'
                            : 'bg-surface-muted/80 border-glass-border text-ink-secondary'
                        }`}
                      >
                        {dragHold ? 'Dragging (Tap to Release)' : 'Drag Hold'}
                      </button>

                      <button
                        type="button"
                        onClick={() => sendStreamInput({ type: 'wheel', dx: 0, dy: 240 })}
                        className="btn-secondary px-3 py-2 text-xs font-semibold inline-flex items-center gap-1"
                        title="Scroll Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                        <span>Scroll</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => sendStreamInput({ type: 'wheel', dx: 0, dy: -240 })}
                        className="btn-secondary px-3 py-2 text-xs font-semibold inline-flex items-center gap-1"
                        title="Scroll Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                        <span>Scroll</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-2 text-xs text-ink-muted">
                        <span>Speed {sensitivity.toFixed(1)}x</span>
                        <input
                          type="range"
                          min="0.8"
                          max="2.5"
                          step="0.1"
                          value={sensitivity}
                          onChange={(e) => setSensitivity(Number(e.target.value))}
                          className="w-20 accent-brand-primary"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => setKeyboardOpen((k) => !k)}
                        className={`px-3.5 py-2 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                          keyboardOpen
                            ? 'bg-brand-primary text-white border-brand-primary'
                            : 'bg-surface-muted/80 border-glass-border text-ink-primary'
                        }`}
                      >
                        <Keyboard className="w-3.5 h-3.5" />
                        <span>Keyboard</span>
                      </button>
                    </div>
                  </div>

                  {keyboardOpen && (
                    <div className="pt-2 border-t border-glass-border space-y-2.5">
                      <form onSubmit={sendTypedText} className="flex gap-2">
                        <input
                          type="text"
                          value={textBuffer}
                          onChange={(e) => setTextBuffer(e.target.value)}
                          placeholder="Type text to send to laptop..."
                          className="glass-input flex-1 text-sm"
                        />
                        <button type="submit" className="liquid-button px-4 py-2 text-xs font-semibold">
                          Send Text
                        </button>
                      </form>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {[
                          { label: 'Ctrl', active: modCtrl, toggle: () => setModCtrl((v) => !v) },
                          { label: 'Alt', active: modAlt, toggle: () => setModAlt((v) => !v) },
                          { label: 'Shift', active: modShift, toggle: () => setModShift((v) => !v) },
                        ].map((m) => (
                          <button
                            key={m.label}
                            type="button"
                            onClick={m.toggle}
                            className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                              m.active
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-muted/70 border-glass-border text-ink-secondary'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                        {['Enter', 'Backspace', 'Tab', 'Escape', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].map(
                          (k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => sendSpecialKey(k)}
                              className="px-2.5 py-1.5 rounded-lg bg-surface-muted/80 border border-glass-border text-ink-primary font-mono hover:border-brand-primary/40 cursor-pointer"
                            >
                              {k.replace('Arrow', '')}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* =========================================================
          PERMISSION POPUP 1: Screen Capture Consent
         ========================================================= */}
      {capturePromptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-surface-card border border-glass-border shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-brand-primary/15 border border-brand-primary/25 text-brand-primary flex items-center justify-center flex-shrink-0">
                  <Laptop className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base sm:text-lg text-ink-primary">
                    Allow Screen Capture Permission?
                  </h3>
                  <p className="text-xs text-ink-muted">Step 1 of 2 · Direct P2P Video</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCapturePromptOpen(false)}
                className="p-1.5 rounded-xl text-ink-muted hover:text-ink-primary hover:bg-surface-muted/70 cursor-pointer"
                aria-label="Close screen capture popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
              DropNote needs browser screen capture permission so your mobile or tablet can view this screen directly over Peer-to-Peer WebRTC. No video passes through the VPS.
            </p>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setCapturePromptOpen(false)}
                className="flex-1 py-2.5 px-3 rounded-xl bg-surface-muted/80 border border-glass-border text-xs font-semibold text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={captureRequesting}
                onClick={launchHostSession}
                className="flex-[1.4] liquid-button py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{captureRequesting ? 'Opening Browser Picker...' : 'Allow Screen Capture'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          PERMISSION POPUP 2: Local OS Control Bridge Authorization
         ========================================================= */}
      {bridgePromptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-surface-card border border-glass-border shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-500 flex items-center justify-center flex-shrink-0">
                  <Terminal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base sm:text-lg text-ink-primary">
                    Allow Mouse, Scroll &amp; Click Control?
                  </h3>
                  <p className="text-xs text-ink-muted">Local Bridge · ws://127.0.0.1:47890</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBridgePromptOpen(false)}
                className="p-1.5 rounded-xl text-ink-muted hover:text-ink-primary hover:bg-surface-muted/70 cursor-pointer"
                aria-label="Close bridge popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
              Browsers sandbox webpages from moving your system cursor or right-clicking outside the tab. Run DropNote&apos;s tiny zero-dependency local bridge on this PC to grant real-time OS control, or continue in <strong>View-Only</strong> mode.
            </p>

            <div className="p-3.5 rounded-2xl bg-surface-muted/60 border border-glass-border space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/downloads/dropnote_remote_bridge.py"
                  download="dropnote_remote_bridge.py"
                  className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>dropnote_remote_bridge.py</span>
                </a>
                <a
                  href="/downloads/Start-DropNote-Bridge.bat"
                  download="Start-DropNote-Bridge.bat"
                  className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Start-DropNote-Bridge.bat</span>
                </a>
                <button
                  type="button"
                  onClick={() => copyText('python dropnote_remote_bridge.py', 'Bridge launch command')}
                  className="text-xs font-semibold text-brand-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copy Run Command
                </button>
              </div>
              <p className="text-[11px] text-ink-muted">
                Start the bridge in one folder, then enter the 6-character <strong>Local PIN</strong> printed in its terminal window:
              </p>
              <input
                type="text"
                maxLength={8}
                value={bridgePinInput}
                onChange={(e) => setBridgePinInput(e.target.value.toUpperCase())}
                placeholder="Enter 6-char Local Bridge PIN (e.g. A9K2M4)"
                className="glass-input font-mono text-sm uppercase tracking-widest"
              />
              {bridgeError && (
                <p className="text-xs text-rose-500 font-medium">{bridgeError}</p>
              )}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setBridgePromptOpen(false)}
                className="flex-1 py-2.5 px-3 rounded-xl bg-surface-muted/80 border border-glass-border text-xs font-semibold text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                Skip (View-Only)
              </button>
              <button
                type="button"
                disabled={bridgeConnecting}
                onClick={async () => {
                  const ok = await connectLocalBridge(bridgePinInput, false);
                  if (ok) {
                    showToast('Local OS Input Bridge authorized!', 'success');
                    setBridgePromptOpen(false);
                  }
                }}
                className="flex-[1.5] liquid-button py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{bridgeConnecting ? 'Authorizing...' : 'Authorize & Connect Bridge'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          PERMISSION POPUP 3: Incoming Controller Approval
         ========================================================= */}
      {incomingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-surface-card border border-glass-border shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-brand-primary/15 border border-brand-primary/25 text-brand-primary flex items-center justify-center flex-shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base sm:text-lg text-ink-primary">
                  Allow Remote Control Request?
                </h3>
                <p className="text-xs font-mono text-ink-muted">{incomingRequest.deviceName}</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
              A device scanned your QR code and wants to connect to <strong>#{roomToken}</strong>. Choose whether to grant full mouse/scroll/keyboard access or view-only access.
            </p>

            {!bridgeConnected && (
              <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-600 dark:text-amber-400">
                Local OS Input Bridge is not connected yet — connect the bridge first for Full Control, or allow View Only right now.
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleHostDecision('deny')}
                className="py-2.5 px-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs font-semibold text-rose-500 hover:bg-rose-500/20 cursor-pointer"
              >
                Deny
              </button>
              <button
                type="button"
                onClick={() => handleHostDecision('view_only')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-surface-muted/80 border border-glass-border text-xs font-semibold text-ink-primary cursor-pointer"
              >
                Allow View Only
              </button>
              <button
                type="button"
                disabled={!bridgeConnected}
                onClick={() => handleHostDecision('control')}
                className="flex-[1.3] liquid-button py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <MousePointerClick className="w-3.5 h-3.5" />
                <span>Allow Full Control</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RemoteControl;

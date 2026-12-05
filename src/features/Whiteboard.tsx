import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Circle,
  Copy,
  Diamond,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileImage,
  Hand,
  Link2,
  Loader2,
  Lock,
  Minus,
  MousePointer2,
  Pencil,
  Redo2,
  Square,
  StickyNote,
  Sun,
  Moon,
  Trash2,
  Type,
  Undo2,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { API_BASE_URL, boardApi } from '../utils/api';
import { useToastStore } from '../components/Toast';
import { useConfirmModalStore } from '../store/useConfirmModalStore';
import {
  BoardElement,
  BoardPoint,
  BoardTool,
  buildSmoothPath,
  exportBoardAsPng,
  exportBoardAsSvg,
  getElementBounds,
} from '../utils/boardExport';

const STROKE_COLORS = [
  { name: 'Indigo', hex: '#6366f1' },
  { name: 'Rose', hex: '#f43f5e' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Sky', hex: '#0ea5e9' },
  { name: 'Slate', hex: '#1e293b' },
  { name: 'White', hex: '#f8fafc' },
];

const STICKY_COLORS = [
  { name: 'Yellow', hex: '#fef08a' },
  { name: 'Pink', hex: '#fbcfe8' },
  { name: 'Sky', hex: '#bae6fd' },
  { name: 'Mint', hex: '#bbf7d0' },
  { name: 'Lavender', hex: '#ddd6fe' },
];

const TOOLS: Array<{
  id: BoardTool;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'select', label: 'Select / Move', icon: MousePointer2 },
  { id: 'pan', label: 'Pan Canvas', icon: Hand },
  { id: 'pencil', label: 'Pencil', icon: Pencil },
  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'diamond', label: 'Diamond', icon: Diamond },
  { id: 'sticky', label: 'Sticky Note', icon: StickyNote },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
];

interface RemoteCursor {
  user_id: string;
  initials: string;
  color: string;
  x: number;
  y: number;
  updatedAt: number;
}

interface RemoteViewport {
  center_x: number;
  center_y: number;
  zoom: number;
}

interface BoardPresenceUser {
  user_id: string;
  color: string;
  initials: string;
  viewport?: RemoteViewport;
}

interface PendingBoardOp {
  op: 'upsert' | 'delete' | 'replace_all';
  element?: BoardElement;
  ids?: string[];
  elements?: BoardElement[];
}

function makeId(prefix = 'el') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function hitTestElement(el: BoardElement, pt: BoardPoint): boolean {
  const b = getElementBounds(el);
  const pad = 10;
  return (
    pt.x >= b.x - pad &&
    pt.x <= b.x + b.width + pad &&
    pt.y >= b.y - pad &&
    pt.y <= b.y + b.height + pad
  );
}

function translateElement(el: BoardElement, dx: number, dy: number): BoardElement {
  if (el.type === 'pencil' && el.points) {
    return {
      ...el,
      points: el.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    };
  }
  if (el.type === 'line' || el.type === 'arrow') {
    return {
      ...el,
      x1: (el.x1 ?? 0) + dx,
      y1: (el.y1 ?? 0) + dy,
      x2: (el.x2 ?? 0) + dx,
      y2: (el.y2 ?? 0) + dy,
    };
  }
  return {
    ...el,
    x: (el.x ?? 0) + dx,
    y: (el.y ?? 0) + dy,
  };
}

const Whiteboard = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const showToast = useToastStore((s) => s.showToast);
  const openConfirm = useConfirmModalStore((s) => s.openConfirm);

  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [unlockPasscode, setUnlockPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [accessToken, setAccessToken] = useState<string>(() =>
    token ? sessionStorage.getItem(`board_access_${token}`) || '' : ''
  );
  const [error, setError] = useState('');

  const [connected, setConnected] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  const [elements, setElements] = useState<BoardElement[]>([]);
  const [draftElement, setDraftElement] = useState<BoardElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [tool, setTool] = useState<BoardTool>('pencil');
  const [strokeColor, setStrokeColor] = useState<string>('#6366f1');
  const [stickyColor, setStickyColor] = useState<string>('#fef08a');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [paperDark, setPaperDark] = useState<boolean>(false);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<BoardPoint>({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const [presenceUsers, setPresenceUsers] = useState<BoardPresenceUser[]>([]);
  const [remoteCursors, setRemoteCursors] = useState<Record<string, RemoteCursor>>({});
  const [remoteViewports, setRemoteViewports] = useState<Record<string, RemoteViewport>>({});
  const [followingUserId, setFollowingUserId] = useState<string | null>(null);
  const [followMenuOpen, setFollowMenuOpen] = useState<boolean>(false);

  const [editingNode, setEditingNode] = useState<{
    id: string;
    type: 'sticky' | 'text';
    x: number;
    y: number;
    width: number;
    height: number;
    color: string;
    text: string;
    fontSize?: number;
  } | null>(null);

  const undoStackRef = useRef<BoardElement[][]>([]);
  const redoStackRef = useRef<BoardElement[][]>([]);
  const [historyTick, setHistoryTick] = useState(0);

  const elementsRef = useRef<BoardElement[]>(elements);
  elementsRef.current = elements;

  const socketRef = useRef<Socket | null>(null);
  const pendingOpsRef = useRef<PendingBoardOp[]>([]);
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const dragModeRef = useRef<
    | { kind: 'none' }
    | { kind: 'pan'; startClient: BoardPoint; startPan: BoardPoint }
    | { kind: 'draw'; startWorld: BoardPoint; draft: BoardElement }
    | { kind: 'move'; id: string; startWorld: BoardPoint; origEl: BoardElement; moved: boolean }
    | { kind: 'erase' }
  >({ kind: 'none' });
  const lastCursorEmitRef = useRef<number>(0);
  const lastViewportEmitRef = useRef<number>(0);
  const panRef = useRef<BoardPoint>(pan);
  panRef.current = pan;
  const zoomRef = useRef<number>(zoom);
  zoomRef.current = zoom;
  const remoteViewportsRef = useRef<Record<string, RemoteViewport>>({});
  const remoteCursorsRef = useRef<Record<string, RemoteCursor>>({});
  remoteCursorsRef.current = remoteCursors;
  const followingUserIdRef = useRef<string | null>(null);
  followingUserIdRef.current = followingUserId;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const emitCurrentViewport = useCallback(() => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || r.width === 0 || !socketRef.current?.connected || !token) return;
    const curPan = panRef.current;
    const curZoom = zoomRef.current || 1;
    const centerX = (r.width / 2 - curPan.x) / curZoom;
    const centerY = (r.height / 2 - curPan.y) / curZoom;
    socketRef.current.emit('board_viewport', {
      token,
      center_x: Math.round(centerX * 10) / 10,
      center_y: Math.round(centerY * 10) / 10,
      zoom: Number(curZoom.toFixed(2)),
    });
    lastViewportEmitRef.current = Date.now();
  }, [token]);
  const editOpenedAtRef = useRef<number>(0);

  const selectedElement = useMemo(
    () => elements.find((el) => el.id === selectedId) || null,
    [elements, selectedId]
  );

  const userId = useMemo(() => {
    const stored = sessionStorage.getItem('board_user_id');
    if (stored) return stored;
    const generated = 'user_' + Math.random().toString(36).substring(2, 9);
    sessionStorage.setItem('board_user_id', generated);
    return generated;
  }, []);

  const userColor = useMemo(() => {
    const stored = sessionStorage.getItem('board_user_color');
    if (stored) return stored;
    const colors = ['#38bdf8', '#f472b6', '#fb7185', '#34d399', '#fbbf24', '#a78bfa', '#2dd4bf'];
    const generated = colors[Math.floor(Math.random() * colors.length)];
    sessionStorage.setItem('board_user_color', generated);
    return generated;
  }, []);

  const userInitials = useMemo(() => {
    const stored = sessionStorage.getItem('board_user_initials');
    if (stored) return stored;
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const generated =
      chars[Math.floor(Math.random() * 26)] + chars[Math.floor(Math.random() * 26)];
    sessionStorage.setItem('board_user_initials', generated);
    return generated;
  }, []);

  const emitBoardOp = useCallback(
    (payload: PendingBoardOp) => {
      if (!token) return;
      const sock = socketRef.current;
      if (sock && sock.connected) {
        sock.emit('board_op', {
          token,
          ...payload,
          access_token: accessTokenRef.current || undefined,
        });
      } else {
        pendingOpsRef.current.push(payload);
      }
    },
    [token]
  );

  const pushHistorySnapshot = useCallback((snapshot: BoardElement[]) => {
    undoStackRef.current.push(snapshot.map((el) => ({ ...el })));
    if (undoStackRef.current.length > 50) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    setHistoryTick((t) => t + 1);
  }, []);

  const applyLocalElements = useCallback(
    (nextElements: BoardElement[], opPayload: PendingBoardOp, recordHistory = true) => {
      if (recordHistory) {
        pushHistorySnapshot(elementsRef.current);
      }
      elementsRef.current = nextElements;
      setElements(nextElements);
      emitBoardOp(opPayload);
    },
    [emitBoardOp, pushHistorySnapshot]
  );

  const handleUndo = useCallback(() => {
    if (undoStackRef.current.length === 0) return;
    const prev = undoStackRef.current.pop()!;
    redoStackRef.current.push(elementsRef.current.map((el) => ({ ...el })));
    setHistoryTick((t) => t + 1);
    elementsRef.current = prev;
    setElements(prev);
    setSelectedId(null);
    emitBoardOp({ op: 'replace_all', elements: prev });
  }, [emitBoardOp]);

  const handleRedo = useCallback(() => {
    if (redoStackRef.current.length === 0) return;
    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push(elementsRef.current.map((el) => ({ ...el })));
    setHistoryTick((t) => t + 1);
    elementsRef.current = next;
    setElements(next);
    setSelectedId(null);
    emitBoardOp({ op: 'replace_all', elements: next });
  }, [emitBoardOp]);

  // Initial HTTP fetch (persisted DB elements + lock check)
  useEffect(() => {
    if (!token) return;
    setLoading(true);
    setError('');
    setLocked(false);

    const storedAccess = sessionStorage.getItem(`board_access_${token}`) || '';
    if (storedAccess !== accessToken) {
      setAccessToken(storedAccess);
    }

    boardApi
      .getBoard(token, storedAccess || undefined)
      .then((res) => {
        const els = Array.isArray(res.data.elements) ? res.data.elements : [];
        setElements(els);
        elementsRef.current = els;
        setRequiresPassword(Boolean(res.data.requires_password));
        setLocked(false);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.response?.status === 401 && err?.response?.data?.locked) {
          setRequiresPassword(true);
          setLocked(true);
          setLoading(false);
        } else {
          setError('Whiteboard not found or has expired.');
          setLoading(false);
        }
      });
  }, [token]);

  // Socket.IO connection + automatic reconnect sync
  useEffect(() => {
    if (!token || loading || locked || error) return;

    const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
    const newSocket = io(socketUrl, {
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = newSocket;

    newSocket.on('connect', () => {
      setConnected(true);
      newSocket.emit('join_board', {
        token,
        user_id: userId,
        color: userColor,
        initials: userInitials,
        access_token: accessTokenRef.current || undefined,
      });
    });

    newSocket.on('disconnect', () => {
      setConnected(false);
    });

    newSocket.on(
      'board_state',
      (data: { elements?: BoardElement[]; users?: BoardPresenceUser[] }) => {
        const serverElements = Array.isArray(data.elements) ? data.elements : [];
        elementsRef.current = serverElements;
        setElements(serverElements);
        if (Array.isArray(data.users)) {
          setPresenceUsers(data.users);
          const vpMap: Record<string, RemoteViewport> = { ...remoteViewportsRef.current };
          for (const u of data.users) {
            if (u.viewport && u.user_id !== userId) {
              vpMap[u.user_id] = u.viewport;
            }
          }
          remoteViewportsRef.current = vpMap;
          setRemoteViewports(vpMap);
        }
        requestAnimationFrame(() => emitCurrentViewport());

        // Flush any edits queued while offline during a brief 10-20s net drop
        if (pendingOpsRef.current.length > 0) {
          const queued = [...pendingOpsRef.current];
          pendingOpsRef.current = [];
          for (const op of queued) {
            if (op.op === 'upsert' && op.element) {
              const cur = elementsRef.current;
              const idx = cur.findIndex((e) => e.id === op.element!.id);
              const merged =
                idx >= 0
                  ? cur.map((e, i) => (i === idx ? op.element! : e))
                  : [...cur, op.element!];
              elementsRef.current = merged;
              setElements(merged);
            }
            newSocket.emit('board_op', {
              token,
              ...op,
              access_token: accessTokenRef.current || undefined,
            });
          }
        }
      }
    );

    newSocket.on(
      'board_op_broadcast',
      (data: { op: string; element?: BoardElement; ids?: string[]; elements?: BoardElement[] }) => {
        if (data.op === 'upsert' && data.element) {
          setElements((prev) => {
            const idx = prev.findIndex((e) => e.id === data.element!.id);
            const next =
              idx >= 0
                ? prev.map((e, i) => (i === idx ? data.element! : e))
                : [...prev, data.element!];
            elementsRef.current = next;
            return next;
          });
        } else if (data.op === 'delete' && Array.isArray(data.ids)) {
          const idSet = new Set(data.ids);
          setElements((prev) => {
            const next = prev.filter((e) => !idSet.has(e.id));
            elementsRef.current = next;
            return next;
          });
        } else if (data.op === 'replace_all' && Array.isArray(data.elements)) {
          elementsRef.current = data.elements;
          setElements(data.elements);
        }
      }
    );

    newSocket.on(
      'board_presence',
      (data: { users: BoardPresenceUser[] }) => {
        const list = data.users || [];
        setPresenceUsers(list);
        const vpMap: Record<string, RemoteViewport> = { ...remoteViewportsRef.current };
        for (const u of list) {
          if (u.viewport && u.user_id !== userId) {
            vpMap[u.user_id] = u.viewport;
          }
        }
        remoteViewportsRef.current = vpMap;
        setRemoteViewports(vpMap);
        requestAnimationFrame(() => emitCurrentViewport());
        const activeFollow = followingUserIdRef.current;
        if (activeFollow && !list.some((u) => u.user_id === activeFollow)) {
          setFollowingUserId(null);
          showToast('Collaborator you were following left the board.', 'info');
        }
      }
    );

    newSocket.on('board_cursor', (data: Omit<RemoteCursor, 'updatedAt'>) => {
      if (!data.user_id || data.user_id === userId) return;
      setRemoteCursors((prev) => ({
        ...prev,
        [data.user_id]: { ...data, updatedAt: Date.now() },
      }));
    });

    newSocket.on(
      'board_viewport_broadcast',
      (data: { user_id: string; center_x: number; center_y: number; zoom: number }) => {
        if (!data.user_id || data.user_id === userId) return;
        const vp: RemoteViewport = {
          center_x: Number(data.center_x) || 0,
          center_y: Number(data.center_y) || 0,
          zoom: Math.min(2.5, Math.max(0.35, Number(data.zoom) || 1)),
        };
        remoteViewportsRef.current[data.user_id] = vp;
        setRemoteViewports((prev) => ({ ...prev, [data.user_id]: vp }));
        if (followingUserIdRef.current === data.user_id) {
          const rect = svgRef.current?.getBoundingClientRect();
          if (rect) {
            setZoom(vp.zoom);
            setPan({
              x: rect.width / 2 - vp.center_x * vp.zoom,
              y: rect.height / 2 - vp.center_y * vp.zoom,
            });
          }
        }
      }
    );

    newSocket.on('board_error', (data: { error?: string; locked?: boolean }) => {
      if (data?.locked) {
        setLocked(true);
        setRequiresPassword(true);
      } else if (data?.error) {
        showToast(data.error, 'error');
      }
    });

    newSocket.on('board_deleted_broadcast', (data?: { reason?: string }) => {
      if (data?.reason === 'expired') {
        showToast('This whiteboard has expired.', 'info');
      } else {
        showToast('This whiteboard was closed.', 'info');
      }
      navigate('/board');
    });

    return () => {
      if (newSocket.connected) {
        newSocket.emit('leave_board', { token, user_id: userId });
      }
      newSocket.disconnect();
      socketRef.current = null;
      useConfirmModalStore.getState().clearActiveConnection('/board');
    };
  }, [token, loading, locked, error, userId, userColor, userInitials, navigate, showToast, emitCurrentViewport]);

  useEffect(() => {
    const { setActiveConnection, clearActiveConnection } = useConfirmModalStore.getState();
    if (connected && token && !loading && !locked && !error) {
      setActiveConnection({
        featureName: 'Whiteboard',
        routePrefix: '/board',
        roomCode: token,
        details: `You are currently joined in Collaborative Whiteboard #${token}.`,
      });
    } else {
      clearActiveConnection('/board');
    }
    return () => clearActiveConnection('/board');
  }, [connected, token, loading, locked, error]);

  const jumpToCollaborator = useCallback((targetUserId: string) => {
    if (targetUserId === userId) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const vp = remoteViewportsRef.current[targetUserId];
    if (vp) {
      const nextZoom = Math.min(2.5, Math.max(0.35, vp.zoom || 1));
      setZoom(nextZoom);
      setPan({
        x: rect.width / 2 - vp.center_x * nextZoom,
        y: rect.height / 2 - vp.center_y * nextZoom,
      });
      return;
    }
    const cursor = remoteCursorsRef.current[targetUserId];
    if (cursor) {
      const curZoom = zoomRef.current || 1;
      setPan({
        x: rect.width / 2 - cursor.x * curZoom,
        y: rect.height / 2 - cursor.y * curZoom,
      });
    }
  }, [userId]);

  const toggleFollowUser = useCallback(
    (target: BoardPresenceUser) => {
      if (target.user_id === userId) return;
      setFollowMenuOpen(false);
      if (followingUserIdRef.current === target.user_id) {
        setFollowingUserId(null);
        showToast(`Stopped following ${target.initials}`, 'info');
        return;
      }
      setFollowingUserId(target.user_id);
      jumpToCollaborator(target.user_id);
      showToast(`Following ${target.initials}'s location`);
    },
    [jumpToCollaborator, showToast, userId]
  );

  // Broadcast own canvas viewport (world center + zoom) so collaborators can follow like Figma
  useEffect(() => {
    if (!connected || !token || loading || locked || error) return;
    const elapsed = Date.now() - lastViewportEmitRef.current;
    if (elapsed >= 80) {
      emitCurrentViewport();
      return;
    }
    const timer = window.setTimeout(emitCurrentViewport, 80 - elapsed);
    return () => window.clearTimeout(timer);
  }, [connected, token, loading, locked, error, pan, zoom, emitCurrentViewport]);

  // Prune stale remote cursors every 2s
  useEffect(() => {
    const id = setInterval(() => {
      const cutoff = Date.now() - 4000;
      setRemoteCursors((prev) => {
        const next: Record<string, RemoteCursor> = {};
        let changed = false;
        for (const [k, v] of Object.entries(prev)) {
          if (v.updatedAt >= cutoff) {
            next[k] = v;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 2000);
    return () => clearInterval(id);
  }, []);

  // Keyboard shortcuts (Undo / Redo / Delete / Space-Pan)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingNode || locked) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        const next = elementsRef.current.filter((el) => el.id !== selectedId);
        setSelectedId(null);
        applyLocalElements(next, { op: 'delete', ids: [selectedId] });
      } else if (e.key === 'Escape') {
        setSelectedId(null);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [editingNode, locked, selectedId, handleUndo, handleRedo, applyLocalElements]);

  useEffect(() => {
    if (!editingNode?.id) return;
    const raf = requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        const len = ta.value.length;
        ta.setSelectionRange(len, len);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [editingNode?.id]);

  const openEditorNode = useCallback(
    (node: {
      id: string;
      type: 'sticky' | 'text';
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
      text: string;
      fontSize?: number;
    }) => {
      editOpenedAtRef.current = Date.now();
      setSelectedId(node.id);
      setEditingNode(node);
    },
    []
  );

  const beginEditingElement = useCallback(
    (el: BoardElement) => {
      if (el.type !== 'sticky' && el.type !== 'text') return;
      openEditorNode({
        id: el.id,
        type: el.type,
        x: el.x ?? 0,
        y: el.y ?? 0,
        width: el.width ?? (el.type === 'sticky' ? 210 : 240),
        height: el.height ?? (el.type === 'sticky' ? 175 : 52),
        color: el.color,
        text: el.text || '',
        fontSize: el.fontSize || (el.type === 'sticky' ? 15 : 20),
      });
    },
    [openEditorNode]
  );

  const updateActiveFontSize = useCallback(
    (nextSize: number) => {
      if (editingNode) {
        setEditingNode((prev) => (prev ? { ...prev, fontSize: nextSize } : null));
        return;
      }
      if (selectedElement && (selectedElement.type === 'sticky' || selectedElement.type === 'text')) {
        const updatedEl: BoardElement = { ...selectedElement, fontSize: nextSize };
        const next = elementsRef.current.map((e) => (e.id === updatedEl.id ? updatedEl : e));
        applyLocalElements(next, { op: 'upsert', element: updatedEl });
      }
    },
    [editingNode, selectedElement, applyLocalElements]
  );

  const updateActiveColor = useCallback(
    (nextColor: string) => {
      if (editingNode) {
        setEditingNode((prev) => (prev ? { ...prev, color: nextColor } : null));
        if (editingNode.type === 'sticky') setStickyColor(nextColor);
        else setStrokeColor(nextColor);
        return;
      }
      if (selectedElement) {
        const updatedEl: BoardElement = { ...selectedElement, color: nextColor };
        const next = elementsRef.current.map((e) => (e.id === updatedEl.id ? updatedEl : e));
        applyLocalElements(next, { op: 'upsert', element: updatedEl });
      }
    },
    [editingNode, selectedElement, applyLocalElements]
  );

  const worldFromClient = useCallback(
    (clientX: number, clientY: number): BoardPoint => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  const commitEditingNode = useCallback(() => {
    if (!editingNode) return;
    const trimmed = editingNode.text.trim();
    const exists = elementsRef.current.find((el) => el.id === editingNode.id);

    if (!trimmed && !exists) {
      setEditingNode(null);
      return;
    }

    const updatedEl: BoardElement = {
      id: editingNode.id,
      type: editingNode.type,
      color: editingNode.color,
      strokeWidth: strokeWidth,
      x: editingNode.x,
      y: editingNode.y,
      width: editingNode.width,
      height: editingNode.height,
      text: editingNode.text || (editingNode.type === 'sticky' ? 'Sticky Note' : 'Text'),
      fontSize: editingNode.fontSize || (editingNode.type === 'sticky' ? 15 : 20),
    };

    const next = exists
      ? elementsRef.current.map((e) => (e.id === editingNode.id ? updatedEl : e))
      : [...elementsRef.current, updatedEl];

    applyLocalElements(next, { op: 'upsert', element: updatedEl });
    setSelectedId(updatedEl.id);
    setEditingNode(null);
  }, [editingNode, strokeWidth, applyLocalElements]);

  const handleTextareaBlur = useCallback(() => {
    if (Date.now() - editOpenedAtRef.current < 180) {
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    commitEditingNode();
  }, [commitEditingNode]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (editingNode) {
      commitEditingNode();
      return;
    }

    const pt = worldFromClient(e.clientX, e.clientY);

    if (tool === 'sticky') {
      const hitSticky = [...elementsRef.current]
        .reverse()
        .find((el) => el.type === 'sticky' && hitTestElement(el, pt));
      if (hitSticky) {
        beginEditingElement(hitSticky);
        return;
      }
      const id = makeId('sticky');
      openEditorNode({
        id,
        type: 'sticky',
        x: Math.round(pt.x - 105),
        y: Math.round(pt.y - 85),
        width: 210,
        height: 175,
        color: stickyColor,
        text: '',
        fontSize: 15,
      });
      return;
    }

    if (tool === 'text') {
      const hitText = [...elementsRef.current]
        .reverse()
        .find((el) => (el.type === 'text' || el.type === 'sticky') && hitTestElement(el, pt));
      if (hitText) {
        beginEditingElement(hitText);
        return;
      }
      const id = makeId('text');
      const color =
        strokeColor === '#f8fafc' && !paperDark ? '#1e293b' : strokeColor;
      openEditorNode({
        id,
        type: 'text',
        x: Math.round(pt.x),
        y: Math.round(pt.y - 14),
        width: 240,
        height: 52,
        color,
        text: '',
        fontSize: 20,
      });
      return;
    }

    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);

    if (tool === 'pan' || spacePressed || e.button === 1) {
      if (followingUserIdRef.current) {
        setFollowingUserId(null);
      }
      setIsPanning(true);
      dragModeRef.current = {
        kind: 'pan',
        startClient: { x: e.clientX, y: e.clientY },
        startPan: { ...pan },
      };
      return;
    }

    if (tool === 'select') {
      const hit = [...elementsRef.current].reverse().find((el) => hitTestElement(el, pt));
      if (hit) {
        setSelectedId(hit.id);
        dragModeRef.current = {
          kind: 'move',
          id: hit.id,
          startWorld: pt,
          origEl: hit,
          moved: false,
        };
      } else {
        setSelectedId(null);
        dragModeRef.current = { kind: 'none' };
      }
      return;
    }

    if (tool === 'eraser') {
      dragModeRef.current = { kind: 'erase' };
      const hit = [...elementsRef.current].reverse().find((el) => hitTestElement(el, pt));
      if (hit) {
        const next = elementsRef.current.filter((el) => el.id !== hit.id);
        applyLocalElements(next, { op: 'delete', ids: [hit.id] });
      }
      return;
    }

    const activeColor =
      strokeColor === '#1e293b' && paperDark
        ? '#f8fafc'
        : strokeColor === '#f8fafc' && !paperDark
          ? '#1e293b'
          : strokeColor;

    const id = makeId(tool);
    let draft: BoardElement;
    if (tool === 'pencil') {
      draft = { id, type: 'pencil', color: activeColor, strokeWidth, points: [pt] };
    } else if (tool === 'line' || tool === 'arrow') {
      draft = {
        id,
        type: tool,
        color: activeColor,
        strokeWidth,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
      };
    } else {
      draft = {
        id,
        type: tool,
        color: activeColor,
        strokeWidth,
        x: pt.x,
        y: pt.y,
        width: 0,
        height: 0,
      };
    }

    setDraftElement(draft);
    dragModeRef.current = { kind: 'draw', startWorld: pt, draft };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = worldFromClient(e.clientX, e.clientY);

    const now = Date.now();
    if (
      now - lastCursorEmitRef.current > 45 &&
      socketRef.current?.connected &&
      token
    ) {
      lastCursorEmitRef.current = now;
      socketRef.current.emit('board_cursor', {
        token,
        x: Math.round(pt.x),
        y: Math.round(pt.y),
      });
    }

    const mode = dragModeRef.current;
    if (mode.kind === 'none') return;

    if (mode.kind === 'pan') {
      setPan({
        x: mode.startPan.x + (e.clientX - mode.startClient.x),
        y: mode.startPan.y + (e.clientY - mode.startClient.y),
      });
      return;
    }

    if (mode.kind === 'erase') {
      const hit = [...elementsRef.current].reverse().find((el) => hitTestElement(el, pt));
      if (hit) {
        const next = elementsRef.current.filter((el) => el.id !== hit.id);
        applyLocalElements(next, { op: 'delete', ids: [hit.id] });
      }
      return;
    }

    if (mode.kind === 'move') {
      const dx = pt.x - mode.startWorld.x;
      const dy = pt.y - mode.startWorld.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        mode.moved = true;
      }
      const movedEl = translateElement(mode.origEl, dx, dy);
      setElements((prev) => {
        const next = prev.map((el) => (el.id === mode.id ? movedEl : el));
        elementsRef.current = next;
        return next;
      });
      return;
    }

    if (mode.kind === 'draw') {
      const { startWorld, draft } = mode;
      let updated: BoardElement;
      if (draft.type === 'pencil') {
        updated = { ...draft, points: [...(draft.points || []), pt] };
      } else if (draft.type === 'line' || draft.type === 'arrow') {
        updated = { ...draft, x2: pt.x, y2: pt.y };
      } else {
        updated = {
          ...draft,
          x: Math.min(startWorld.x, pt.x),
          y: Math.min(startWorld.y, pt.y),
          width: Math.abs(pt.x - startWorld.x),
          height: Math.abs(pt.y - startWorld.y),
        };
      }
      mode.draft = updated;
      setDraftElement(updated);
    }
  };

  const handlePointerUp = () => {
    const mode = dragModeRef.current;
    dragModeRef.current = { kind: 'none' };
    setIsPanning(false);

    if (mode.kind === 'move') {
      if (mode.moved) {
        const latest = elementsRef.current.find((el) => el.id === mode.id);
        if (latest) {
          pushHistorySnapshot(
            elementsRef.current.map((el) => (el.id === mode.id ? mode.origEl : el))
          );
          emitBoardOp({ op: 'upsert', element: latest });
        }
      }
      return;
    }

    if (mode.kind === 'draw') {
      const finalEl = mode.draft;
      setDraftElement(null);

      // Ignore tiny accidental clicks on shape/line drags
      if (
        (finalEl.type === 'rect' || finalEl.type === 'circle' || finalEl.type === 'diamond') &&
        ((finalEl.width ?? 0) < 6 || (finalEl.height ?? 0) < 6)
      ) {
        return;
      }
      if (
        (finalEl.type === 'line' || finalEl.type === 'arrow') &&
        Math.hypot((finalEl.x2 ?? 0) - (finalEl.x1 ?? 0), (finalEl.y2 ?? 0) - (finalEl.y1 ?? 0)) < 6
      ) {
        return;
      }

      const next = [...elementsRef.current, finalEl];
      applyLocalElements(next, { op: 'upsert', element: finalEl });
    }
  };

  const handleDoubleClickElement = (el: BoardElement) => {
    if (el.type === 'sticky' || el.type === 'text') {
      beginEditingElement(el);
    }
  };

  // Isolate wheel scroll to the whiteboard stage when hovering inside it
  useEffect(() => {
    const el = stageWrapperRef.current;
    if (!el || loading || locked || error) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (followingUserIdRef.current) {
        setFollowingUserId(null);
      }
      if (e.ctrlKey || e.metaKey) {
        const delta = e.deltaY < 0 ? 0.1 : -0.1;
        setZoom((z) => Math.min(2.5, Math.max(0.35, Number((z + delta).toFixed(2)))));
      } else {
        setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [loading, locked, error]);

  const panCursorStyle = useMemo(() => {
    if (tool !== 'pan' && !spacePressed) return undefined;
    const stroke = paperDark ? '%23ffffff' : '%230f172a';
    if (isPanning) {
      const grabbingSvg = `<svg xmlns='http://www.w3.org/2000/svg' width='26' height='26' viewBox='0 0 24 24' fill='%23ef4444' stroke='${stroke}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M18 11.5V9a2 2 0 0 0-4 0v2.5'/><path d='M14 10.5V8a2 2 0 0 0-4 0v2.5'/><path d='M10 11V9a2 2 0 0 0-4 0v5a8 8 0 0 0 8 8h2a6 6 0 0 0 6-6v-3a2 2 0 0 0-4 0'/></svg>`;
      return `url("data:image/svg+xml,${grabbingSvg}") 13 13, grabbing`;
    }
    const grabSvg = `<svg xmlns='http://www.w3.org/2000/svg' width='26' height='26' viewBox='0 0 24 24' fill='%23f97316' stroke='${stroke}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M18 11V6a2 2 0 0 0-4 0v5'/><path d='M14 10V4a2 2 0 0 0-4 0v6'/><path d='M10 10.5V6a2 2 0 0 0-4 0v8'/><path d='M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.4L3.3 15.2a2 2 0 0 1 2.8-2.8L8 14'/></svg>`;
    return `url("data:image/svg+xml,${grabSvg}") 13 13, grab`;
  }, [tool, spacePressed, isPanning, paperDark]);

  const handleClearCanvas = () => {
    if (elementsRef.current.length === 0) return;
    openConfirm({
      title: 'Clear Whiteboard?',
      subtitle: `Board #${token}`,
      message: 'Remove all shapes, sticky notes, and drawings from this collaborative board?',
      confirmLabel: 'Clear All',
      cancelLabel: 'Cancel',
      variant: 'danger',
      icon: 'delete',
      onConfirm: () => {
        setSelectedId(null);
        applyLocalElements([], { op: 'replace_all', elements: [] });
        showToast('Canvas cleared');
      },
    });
  };

  const handleDeleteBoard = () => {
    if (!token) return;
    openConfirm({
      title: 'Delete Whiteboard Permanently?',
      subtitle: `Room #${token}`,
      message: 'This will permanently delete the whiteboard and disconnect all collaborators.',
      confirmLabel: 'Delete Board',
      cancelLabel: 'Cancel',
      variant: 'danger',
      icon: 'delete',
      onConfirm: async () => {
        setIsDeleting(true);
        try {
          if (socketRef.current) {
            socketRef.current.emit('board_delete_broadcast', { token });
          }
          await boardApi.deleteBoard(token, accessToken || undefined);
          sessionStorage.removeItem(`board_access_${token}`);
          showToast('Whiteboard deleted permanently');
          navigate('/board');
        } catch {
          showToast('Failed to delete whiteboard', 'error');
          setIsDeleting(false);
        }
      },
    });
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !unlockPasscode.trim()) return;
    setUnlocking(true);
    setUnlockError('');
    try {
      const res = await boardApi.unlockBoard(token, unlockPasscode.trim());
      const granted = res.data.access_token || '';
      if (granted) {
        sessionStorage.setItem(`board_access_${token}`, granted);
        setAccessToken(granted);
      }
      const els = Array.isArray(res.data.elements) ? res.data.elements : [];
      elementsRef.current = els;
      setElements(els);
      setUnlockPasscode('');
      setLocked(false);
    } catch (err: any) {
      setUnlockError(err?.response?.data?.error || 'Incorrect passcode.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleExportSvg = () => {
    const bg = paperDark ? '#0f172a' : '#ffffff';
    exportBoardAsSvg(elementsRef.current, `dropnote-board-${token || 'canvas'}.svg`, bg);
    showToast('SVG exported!');
  };

  const handleExportPng = async () => {
    setExportingPng(true);
    try {
      const bg = paperDark ? '#0f172a' : '#ffffff';
      await exportBoardAsPng(elementsRef.current, `dropnote-board-${token || 'canvas'}.png`, bg);
      showToast('PNG exported!');
    } catch {
      showToast('Failed to export PNG', 'error');
    } finally {
      setExportingPng(false);
    }
  };

  const copyToken = () => {
    if (!token) return;
    navigator.clipboard.writeText(token);
    setCopiedCode(true);
    showToast('Board code copied');
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyUrl = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedUrl(true);
    showToast('Share link copied');
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  if (loading) {
    return (
      <div className="min-h-[75vh] pt-28 flex flex-col items-center justify-center text-ink-muted">
        <Loader2 className="w-10 h-10 animate-spin text-brand-primary mb-3" />
        <p className="font-mono text-sm">Loading collaborative whiteboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[75vh] pt-28 flex flex-col items-center justify-center px-4">
        <div className="glass-card p-8 max-w-md w-full text-center space-y-4">
          <h2 className="text-2xl font-display font-bold text-ink-primary">Board Not Found</h2>
          <p className="text-sm text-ink-muted">{error}</p>
          <button
            onClick={() => navigate('/board')}
            className="w-full liquid-button py-3 text-sm font-bold uppercase"
          >
            Go to Whiteboard Lobby
          </button>
        </div>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="min-h-[75vh] pt-28 flex flex-col items-center justify-center px-4">
        <div className="glass-card p-8 max-w-md w-full space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-brand-primary/15 border border-brand-primary/25 flex items-center justify-center text-brand-primary">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-display font-bold text-ink-primary">Locked Whiteboard</h2>
              <p className="text-xs font-mono text-ink-muted">Board #{token} requires a passcode</p>
            </div>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="relative">
              <input
                type={showPasscode ? 'text' : 'password'}
                value={unlockPasscode}
                onChange={(e) => setUnlockPasscode(e.target.value)}
                placeholder="Enter room passcode..."
                className="w-full bg-glass-black border border-glass-border rounded-2xl px-4 pr-11 py-3 text-sm text-ink-primary focus:outline-none focus:border-brand-primary"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPasscode((p) => !p)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
              >
                {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {unlockError && (
              <p className="text-xs text-rose-500 font-medium">{unlockError}</p>
            )}
            <button
              type="submit"
              disabled={unlocking || !unlockPasscode.trim()}
              className="w-full liquid-button py-3 text-sm font-bold uppercase disabled:opacity-50"
            >
              {unlocking ? 'Unlocking...' : 'Unlock Board'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const renderedElements = draftElement ? [...elements, draftElement] : elements;
  const followingUser = followingUserId
    ? presenceUsers.find((u) => u.user_id === followingUserId) || null
    : null;
  const otherCollaborators = presenceUsers.filter((u) => u.user_id !== userId);

  return (
    <div className="pt-24 sm:pt-28 px-3 sm:px-6 pb-6 max-w-[1440px] mx-auto flex flex-col gap-3">
      {/* Top Bar */}
      <div className="relative z-40 glass-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => navigate('/board')}
            className="p-2 rounded-xl bg-surface-muted/70 border border-glass-border text-ink-primary hover:border-brand-primary/40"
            title="Back to Whiteboard Lobby"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            onClick={copyToken}
            className="px-3 py-1.5 rounded-xl bg-brand-primary/12 border border-brand-primary/25 text-brand-primary font-mono font-bold text-sm inline-flex items-center gap-2"
            title="Copy 6-digit board code"
          >
            <span>Board #{token}</span>
            {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={copyUrl}
            className="px-3 py-1.5 rounded-xl bg-surface-muted/70 border border-glass-border text-xs font-semibold text-ink-primary hover:border-brand-primary/40 inline-flex items-center gap-1.5"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Link2 className="w-3.5 h-3.5" />}
            <span>Share URL</span>
          </button>

          {requiresPassword && (
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-500 text-[11px] font-mono font-semibold inline-flex items-center gap-1">
              <Lock className="w-3 h-3" /> Locked
            </span>
          )}

          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold inline-flex items-center gap-1.5 ${
              connected
                ? 'bg-emerald-500/15 text-emerald-500'
                : 'bg-amber-500/15 text-amber-500'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500 animate-ping'
              }`}
            />
            {connected ? 'Live Synced' : 'Reconnecting...'}
          </span>
        </div>

        {/* Right Controls: Presence & Follow + Undo/Redo + Export PNG/SVG + Theme + Delete */}
        <div className="flex items-center gap-2 flex-wrap">
          {presenceUsers.length > 0 && (
            <div className="relative flex items-center gap-1.5 mr-1">
              <div className="flex items-center -space-x-1.5">
                {presenceUsers.slice(0, 6).map((u) => {
                  const isSelf = u.user_id === userId;
                  const isFollowed = followingUserId === u.user_id;
                  if (isSelf) {
                    return (
                      <div
                        key={u.user_id}
                        title={`${u.initials} (You)`}
                        className="w-7 h-7 rounded-full border-2 border-surface-card text-[10px] font-bold text-white flex items-center justify-center shadow-sm opacity-95 select-none"
                        style={{ backgroundColor: u.color }}
                      >
                        {u.initials}
                      </div>
                    );
                  }
                  return (
                    <button
                      key={u.user_id}
                      type="button"
                      onClick={() => toggleFollowUser(u)}
                      title={
                        isFollowed
                          ? `Following ${u.initials} — click to stop`
                          : `Click to follow ${u.initials}'s location`
                      }
                      className={`w-7 h-7 rounded-full border-2 text-[10px] font-bold text-white flex items-center justify-center shadow-sm transition-transform cursor-pointer ${
                        isFollowed
                          ? 'border-white ring-2 ring-brand-primary scale-110 z-10'
                          : 'border-surface-card hover:scale-110 hover:z-10'
                      }`}
                      style={{ backgroundColor: u.color }}
                    >
                      {u.initials}
                    </button>
                  );
                })}
                {presenceUsers.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setFollowMenuOpen((v) => !v)}
                    className="w-7 h-7 rounded-full border-2 border-surface-card bg-surface-muted text-[10px] font-bold text-ink-primary flex items-center justify-center cursor-pointer"
                    title="Show collaborators to follow"
                  >
                    +{presenceUsers.length - 6}
                  </button>
                )}
              </div>

              {otherCollaborators.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFollowMenuOpen((v) => !v)}
                  className={`px-2.5 py-1 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    followingUser
                      ? 'bg-brand-primary text-white border-brand-primary'
                      : followMenuOpen
                        ? 'bg-brand-primary/15 border-brand-primary/35 text-brand-primary'
                        : 'bg-surface-muted/70 border-glass-border text-ink-primary hover:border-brand-primary/40'
                  }`}
                  title="Follow another collaborator's board location"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    {followingUser
                      ? `Following ${followingUser.initials}`
                      : `Follow (${otherCollaborators.length})`}
                  </span>
                </button>
              )}

              {followMenuOpen && otherCollaborators.length > 0 && (
                <div className="absolute right-0 top-10 z-50 w-72 rounded-2xl bg-surface-card backdrop-blur-xl border border-glass-border shadow-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between px-1 pb-2 border-b border-glass-border">
                    <span className="text-[11px] font-mono font-bold uppercase text-ink-muted">
                      Follow Collaborator ({otherCollaborators.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setFollowMenuOpen(false)}
                      className="p-0.5 rounded-lg text-ink-muted hover:text-ink-primary cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-1.5">
                    {otherCollaborators.map((u) => {
                      const isFollowed = followingUserId === u.user_id;
                      const vp = remoteViewports[u.user_id] || u.viewport;
                      const locLabel = vp
                        ? `Board (${Math.round(vp.center_x)}, ${Math.round(vp.center_y)}) • ${Math.round((vp.zoom || 1) * 100)}%`
                        : 'Synced at board origin';
                      return (
                        <div
                          key={u.user_id}
                          className="flex items-center justify-between gap-2 px-2 py-2 rounded-xl bg-surface-muted/45 hover:bg-surface-muted/80"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-7 h-7 rounded-full text-[10px] font-bold text-white flex items-center justify-center flex-shrink-0"
                              style={{ backgroundColor: u.color }}
                            >
                              {u.initials}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-ink-primary truncate">
                                {u.initials}
                              </div>
                              <div className="text-[10px] font-mono text-ink-muted truncate">
                                {locLabel}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleFollowUser(u)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase cursor-pointer flex-shrink-0 ${
                              isFollowed
                                ? 'bg-rose-500/15 text-rose-500'
                                : 'bg-brand-primary/15 text-brand-primary hover:bg-brand-primary/25'
                            }`}
                          >
                            {isFollowed ? 'Stop' : 'Follow'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-muted/70 border border-glass-border">
            <button
              onClick={handleUndo}
              disabled={undoStackRef.current.length === 0 && historyTick >= 0}
              className="p-1.5 rounded-lg text-ink-primary hover:bg-surface-card disabled:opacity-35"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleRedo}
              disabled={redoStackRef.current.length === 0 && historyTick >= 0}
              className="p-1.5 rounded-lg text-ink-primary hover:bg-surface-card disabled:opacity-35"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => setPaperDark((p) => !p)}
            className="p-2 rounded-xl bg-surface-muted/70 border border-glass-border text-ink-primary hover:border-brand-primary/40"
            title={paperDark ? 'Switch to Light Canvas' : 'Switch to Dark Canvas'}
          >
            {paperDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={handleExportPng}
            disabled={exportingPng}
            className="px-3 py-1.5 rounded-xl bg-brand-primary/15 border border-brand-primary/30 text-brand-primary hover:bg-brand-primary/25 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <FileImage className="w-3.5 h-3.5" />
            <span>{exportingPng ? 'Saving...' : 'PNG'}</span>
          </button>

          <button
            onClick={handleExportSvg}
            className="px-3 py-1.5 rounded-xl bg-brand-secondary/15 border border-brand-secondary/30 text-brand-secondary hover:bg-brand-secondary/25 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>SVG</span>
          </button>

          <button
            onClick={handleClearCanvas}
            className="px-2.5 py-1.5 rounded-xl bg-surface-muted/70 border border-glass-border text-ink-muted hover:text-rose-500 text-xs font-semibold"
            title="Clear Canvas"
          >
            Clear
          </button>

          <button
            onClick={handleDeleteBoard}
            disabled={isDeleting}
            className="p-2 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-500 hover:bg-rose-500/20 disabled:opacity-50"
            title="Delete Board Permanently"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Horizontal Top Toolbox + Full-Width Stage */}
      <div className="relative z-10 flex flex-col gap-3">
        {/* Top Tools Palette */}
        <div className="relative z-20 glass-card px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
          {/* Drawing Tools */}
          <div className="flex items-center gap-1 overflow-x-auto py-0.5">
            {TOOLS.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setTool(t.id)}
                  title={t.label}
                  className={`px-2.5 py-2 rounded-xl transition-all shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold ${
                    active
                      ? t.id === 'pan'
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'bg-brand-primary text-white shadow-sm'
                      : 'text-ink-muted hover:text-ink-primary hover:bg-surface-muted/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden xl:inline">{t.label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>

          {/* Context-aware Style & Text Modification Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {(editingNode?.type === 'sticky' ||
              (!editingNode &&
                (tool === 'sticky' || selectedElement?.type === 'sticky'))) ? (
              <div className="flex items-center gap-1.5">
                {STICKY_COLORS.map((c) => {
                  const activeColor = editingNode
                    ? editingNode.color
                    : selectedElement?.type === 'sticky'
                      ? selectedElement.color
                      : stickyColor;
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setStickyColor(c.hex);
                        updateActiveColor(c.hex);
                      }}
                      title={`Sticky ${c.name}`}
                      className={`w-5 h-5 rounded-full border-2 transition-transform ${
                        activeColor === c.hex ? 'border-brand-primary scale-110' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {STROKE_COLORS.map((c) => {
                  const activeColor = editingNode
                    ? editingNode.color
                    : selectedElement
                      ? selectedElement.color
                      : strokeColor;
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setStrokeColor(c.hex);
                        updateActiveColor(c.hex);
                      }}
                      title={c.name}
                      className={`w-5 h-5 rounded-full border-2 transition-transform ${
                        activeColor === c.hex ? 'border-brand-primary scale-110' : 'border-glass-border'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
              </div>
            )}

            <div className="w-px h-5 bg-glass-border" />

            {/* Font Size when Sticky/Text active, else Stroke Width */}
            {editingNode ||
            selectedElement?.type === 'sticky' ||
            selectedElement?.type === 'text' ||
            tool === 'sticky' ||
            tool === 'text' ? (
              <div className="flex items-center gap-1">
                {[
                  { label: 'S', size: 14 },
                  { label: 'M', size: 18 },
                  { label: 'L', size: 24 },
                  { label: 'XL', size: 32 },
                ].map((opt) => {
                  const currentFs =
                    editingNode?.fontSize ??
                    selectedElement?.fontSize ??
                    (tool === 'sticky' || selectedElement?.type === 'sticky' ? 15 : 20);
                  const active = Math.abs(currentFs - opt.size) <= 2;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => updateActiveFontSize(opt.size)}
                      title={`Text size ${opt.size}px`}
                      className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-colors ${
                        active
                          ? 'bg-brand-primary/20 text-brand-primary ring-1 ring-brand-primary'
                          : 'text-ink-muted hover:text-ink-primary hover:bg-surface-muted/70'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-1">
                {[2, 4, 7].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setStrokeWidth(sz)}
                    title={`Stroke ${sz}px`}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      strokeWidth === sz ? 'bg-brand-primary/15 ring-1 ring-brand-primary' : ''
                    }`}
                  >
                    <span
                      className="rounded-full bg-ink-primary"
                      style={{ width: sz + 3, height: sz + 3 }}
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Quick Modify / Delete for Selected Element */}
            {selectedElement && !editingNode && (
              <>
                <div className="w-px h-5 bg-glass-border" />
                {(selectedElement.type === 'sticky' || selectedElement.type === 'text') && (
                  <button
                    type="button"
                    onClick={() => beginEditingElement(selectedElement)}
                    className="px-2.5 py-1 rounded-lg bg-brand-primary/15 text-brand-primary hover:bg-brand-primary/25 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Type className="w-3.5 h-3.5" /> Edit Text
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const next = elementsRef.current.filter((e) => e.id !== selectedElement.id);
                    setSelectedId(null);
                    applyLocalElements(next, { op: 'delete', ids: [selectedElement.id] });
                  }}
                  className="p-1.5 rounded-lg bg-rose-500/12 text-rose-500 hover:bg-rose-500/22"
                  title="Delete selected element"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Drawing Canvas Stage */}
        <div
          ref={stageWrapperRef}
          className={`relative w-full rounded-3xl border border-glass-border overflow-hidden overscroll-contain shadow-inner min-h-[70vh] h-[74vh] select-none ${
            paperDark ? 'bg-[#0f172a]' : 'bg-white'
          }`}
          style={{
            backgroundImage: paperDark
              ? 'radial-gradient(rgba(148,163,184,0.22) 1px, transparent 1px)'
              : 'radial-gradient(rgba(15,23,42,0.12) 1px, transparent 1px)',
            backgroundSize: `${22 * zoom}px ${22 * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
            boxShadow: followingUser ? `inset 0 0 0 3px ${followingUser.color}` : undefined,
          }}
        >
          {followingUser && (() => {
            const fvp = remoteViewports[followingUser.user_id] || followingUser.viewport;
            return (
              <div
                className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-white shadow-lg"
                style={{ backgroundColor: followingUser.color }}
              >
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>
                  Following {followingUser.initials}
                  {fvp ? ` • (${Math.round(fvp.center_x)}, ${Math.round(fvp.center_y)})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setFollowingUserId(null)}
                  className="px-2 py-0.5 rounded-full bg-black/25 hover:bg-black/40 text-[11px] font-bold cursor-pointer"
                >
                  Stop
                </button>
              </div>
            );
          })()}
          <svg
            ref={svgRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={panCursorStyle ? { cursor: panCursorStyle } : undefined}
            className={`w-full h-full touch-none ${
              tool === 'pan' || spacePressed
                ? ''
                : tool === 'select'
                  ? 'cursor-default'
                  : 'cursor-crosshair'
            }`}
          >
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {renderedElements.map((el) => {
                const isSelected = el.id === selectedId;
                const bounds = getElementBounds(el);

                return (
                  <g
                    key={el.id}
                    onDoubleClick={(ev) => {
                      ev.stopPropagation();
                      handleDoubleClickElement(el);
                    }}
                  >
                    {el.type === 'pencil' && el.points && (
                      <path
                        d={buildSmoothPath(el.points)}
                        fill="none"
                        stroke={el.color}
                        strokeWidth={el.strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {el.type === 'line' && (
                      <line
                        x1={el.x1 ?? 0}
                        y1={el.y1 ?? 0}
                        x2={el.x2 ?? 0}
                        y2={el.y2 ?? 0}
                        stroke={el.color}
                        strokeWidth={el.strokeWidth}
                        strokeLinecap="round"
                      />
                    )}

                    {el.type === 'arrow' && (() => {
                      const x1 = el.x1 ?? 0;
                      const y1 = el.y1 ?? 0;
                      const x2 = el.x2 ?? 0;
                      const y2 = el.y2 ?? 0;
                      const angle = Math.atan2(y2 - y1, x2 - x1);
                      const head = Math.max(12, el.strokeWidth * 4);
                      const p1x = x2 - head * Math.cos(angle - Math.PI / 6);
                      const p1y = y2 - head * Math.sin(angle - Math.PI / 6);
                      const p2x = x2 - head * Math.cos(angle + Math.PI / 6);
                      const p2y = y2 - head * Math.sin(angle + Math.PI / 6);
                      return (
                        <>
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke={el.color}
                            strokeWidth={el.strokeWidth}
                            strokeLinecap="round"
                          />
                          <polygon
                            points={`${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`}
                            fill={el.color}
                          />
                        </>
                      );
                    })()}

                    {el.type === 'rect' && (
                      <rect
                        x={el.x ?? 0}
                        y={el.y ?? 0}
                        width={el.width ?? 0}
                        height={el.height ?? 0}
                        rx={10}
                        fill="transparent"
                        stroke={el.color}
                        strokeWidth={el.strokeWidth}
                      />
                    )}

                    {el.type === 'circle' && (
                      <ellipse
                        cx={(el.x ?? 0) + (el.width ?? 0) / 2}
                        cy={(el.y ?? 0) + (el.height ?? 0) / 2}
                        rx={(el.width ?? 0) / 2}
                        ry={(el.height ?? 0) / 2}
                        fill="transparent"
                        stroke={el.color}
                        strokeWidth={el.strokeWidth}
                      />
                    )}

                    {el.type === 'diamond' && (() => {
                      const x = el.x ?? 0;
                      const y = el.y ?? 0;
                      const w = el.width ?? 0;
                      const h = el.height ?? 0;
                      return (
                        <polygon
                          points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`}
                          fill="transparent"
                          stroke={el.color}
                          strokeWidth={el.strokeWidth}
                          strokeLinejoin="round"
                        />
                      );
                    })()}

                    {el.type === 'sticky' && (
                      <g>
                        <rect
                          x={el.x ?? 0}
                          y={el.y ?? 0}
                          width={el.width ?? 210}
                          height={el.height ?? 175}
                          rx={14}
                          fill={el.color}
                          stroke="rgba(15,23,42,0.14)"
                          strokeWidth={1.5}
                        />
                        <foreignObject
                          x={(el.x ?? 0) + 12}
                          y={(el.y ?? 0) + 12}
                          width={(el.width ?? 210) - 24}
                          height={(el.height ?? 175) - 24}
                        >
                          <div
                            className="w-full h-full text-slate-900 font-semibold leading-snug whitespace-pre-wrap break-words overflow-hidden select-none"
                            style={{ fontSize: `${el.fontSize || 15}px` }}
                          >
                            {el.text || 'Double-click to edit'}
                          </div>
                        </foreignObject>
                      </g>
                    )}

                    {el.type === 'text' && (
                      <text
                        x={el.x ?? 0}
                        y={(el.y ?? 0) + (el.fontSize || 20)}
                        fill={el.color}
                        fontSize={el.fontSize || 20}
                        fontWeight={600}
                        className="font-sans select-none"
                      >
                        {(el.text || '').split('\n').map((line, i) => (
                          <tspan
                            key={i}
                            x={el.x ?? 0}
                            dy={i === 0 ? 0 : Math.round((el.fontSize || 20) * 1.35)}
                          >
                            {line}
                          </tspan>
                        ))}
                      </text>
                    )}

                    {isSelected && (
                      <rect
                        x={bounds.x - 4}
                        y={bounds.y - 4}
                        width={bounds.width + 8}
                        height={bounds.height + 8}
                        rx={8}
                        fill="none"
                        stroke="#6366f1"
                        strokeWidth={1.5 / zoom}
                        strokeDasharray="5 4"
                        pointerEvents="none"
                      />
                    )}
                  </g>
                );
              })}

              {/* Collaborator Live Cursors */}
              {Object.values(remoteCursors).map((cursor) => (
                <g
                  key={cursor.user_id}
                  transform={`translate(${cursor.x}, ${cursor.y})`}
                  pointerEvents="none"
                >
                  <polygon
                    points="0,0 0,16 5,12 11,16"
                    fill={cursor.color}
                    stroke="#ffffff"
                    strokeWidth={1}
                  />
                  <rect x={10} y={10} width={30} height={18} rx={6} fill={cursor.color} />
                  <text
                    x={25}
                    y={23}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={10}
                    fontWeight="bold"
                  >
                    {cursor.initials}
                  </text>
                </g>
              ))}
            </g>
          </svg>

          {/* Quick Floating Edit Pill above selected Sticky / Text */}
          {selectedElement &&
            (selectedElement.type === 'sticky' || selectedElement.type === 'text') &&
            !editingNode &&
            (() => {
              const b = getElementBounds(selectedElement);
              const left = Math.max(8, pan.x + b.x * zoom);
              const top = Math.max(8, pan.y + b.y * zoom - 40);
              return (
                <div
                  className="absolute z-20 flex items-center gap-1 px-2 py-1 rounded-xl bg-surface-card/95 backdrop-blur border border-glass-border shadow-md"
                  style={{ left, top }}
                >
                  <button
                    type="button"
                    onClick={() => beginEditingElement(selectedElement)}
                    className="px-2 py-0.5 rounded-lg bg-brand-primary text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Type className="w-3 h-3" /> Edit Text
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = elementsRef.current.filter((e) => e.id !== selectedElement.id);
                      setSelectedId(null);
                      applyLocalElements(next, { op: 'delete', ids: [selectedElement.id] });
                    }}
                    className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/15"
                    title="Delete"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })()}

          {/* Inline Sticky / Text Editor Overlay */}
          {editingNode && (
            <div
              className="absolute z-30 flex flex-col gap-1.5"
              style={{
                left: Math.max(8, pan.x + editingNode.x * zoom),
                top: Math.max(8, pan.y + editingNode.y * zoom),
                width: Math.max(220, editingNode.width * zoom),
                maxWidth: 'calc(100% - 16px)',
              }}
            >
              <textarea
                ref={textareaRef}
                autoFocus
                value={editingNode.text}
                rows={
                  editingNode.type === 'sticky'
                    ? 6
                    : Math.max(2, editingNode.text.split('\n').length + 1)
                }
                onChange={(e) =>
                  setEditingNode((prev) => (prev ? { ...prev, text: e.target.value } : null))
                }
                onBlur={handleTextareaBlur}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Escape') {
                    setEditingNode(null);
                  } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    commitEditingNode();
                  } else if (editingNode.type === 'text' && e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    commitEditingNode();
                  }
                }}
                placeholder={editingNode.type === 'sticky' ? 'Write sticky note...' : 'Type text...'}
                className={`w-full p-3 rounded-xl border-2 border-brand-primary shadow-xl focus:outline-none resize-y font-semibold leading-snug ${
                  editingNode.type === 'sticky'
                    ? 'text-slate-900'
                    : paperDark
                      ? 'bg-slate-900/95 text-white'
                      : 'bg-white/95 text-slate-900'
                }`}
                style={{
                  backgroundColor: editingNode.type === 'sticky' ? editingNode.color : undefined,
                  color: editingNode.type === 'text' ? editingNode.color : undefined,
                  fontSize: `${(editingNode.fontSize || (editingNode.type === 'sticky' ? 15 : 20)) * zoom}px`,
                  minHeight: editingNode.type === 'sticky' ? editingNode.height * zoom : undefined,
                }}
              />
              <div
                onMouseDown={(e) => e.preventDefault()}
                className="flex items-center justify-between gap-2 px-2 py-1 rounded-xl bg-surface-card/95 backdrop-blur border border-glass-border shadow-md text-[11px]"
              >
                <span className="text-ink-muted font-mono truncate">
                  {editingNode.type === 'sticky'
                    ? 'Ctrl+Enter or click outside to save'
                    : 'Enter to save • Shift+Enter newline'}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingNode(null)}
                    className="px-2 py-0.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-surface-muted/70 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={commitEditingNode}
                    className="px-2.5 py-0.5 rounded-lg bg-brand-primary text-white font-semibold inline-flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" /> Save
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bottom-Right Zoom Pill & Empty Hint */}
          {elements.length === 0 && !draftElement && !editingNode && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={`px-5 py-3 rounded-2xl border text-xs sm:text-sm font-mono ${
                  paperDark
                    ? 'bg-slate-900/70 border-white/10 text-slate-400'
                    : 'bg-slate-100/80 border-slate-200 text-slate-500'
                }`}
              >
                Pick a tool in the top toolbar to draw shapes, arrows, sticky notes, or text
              </div>
            </div>
          )}

          {(tool === 'pan' || spacePressed) && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 px-3 py-1.5 rounded-xl bg-amber-500/95 text-slate-950 text-xs font-semibold shadow-md inline-flex items-center gap-1.5">
              <Hand className="w-3.5 h-3.5" />
              <span>{isPanning ? 'Moving Canvas...' : 'Pan Mode • Drag to move'}</span>
            </div>
          )}

          <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-surface-card/90 backdrop-blur border border-glass-border shadow-md">
            <button
              onClick={() => {
                setFollowingUserId(null);
                setZoom((z) => Math.max(0.35, Number((z - 0.15).toFixed(2))));
              }}
              className="p-1.5 rounded-lg text-ink-primary hover:bg-surface-muted/70"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setFollowingUserId(null);
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="px-2 py-1 text-xs font-mono font-bold text-ink-primary hover:bg-surface-muted/70 rounded-lg"
              title="Reset View"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => {
                setFollowingUserId(null);
                setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))));
              }}
              className="p-1.5 rounded-lg text-ink-primary hover:bg-surface-muted/70"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Whiteboard;

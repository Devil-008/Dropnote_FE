import { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { noteApi, API_BASE_URL } from '../utils/api';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Copy,
  Check,
  Trash2,
  ArrowLeft,
  Loader2,
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  CheckSquare,
  Code,
  Quote,
  Undo2,
  Redo2,
  RemoveFormatting,
  Link2,
  Download,
  Lock,
  Eye,
  EyeOff,
  FileCode2,
  Printer,
  ChevronDown,
} from 'lucide-react';
import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { common, createLowlight } from 'lowlight';
import { useToastStore } from '../components/Toast';
import { useConfirmModalStore } from '../store/useConfirmModalStore';
import { downloadTextFile, htmlToMarkdown } from '../utils/noteExport';

const lowlight = createLowlight(common);

interface SlashCommandItem {
  id: string;
  label: string;
  keywords: string[];
  hint: string;
  action: (editor: Editor) => void;
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'h1',
    label: 'Heading 1',
    keywords: ['h1', 'heading', 'title'],
    hint: '/h1',
    action: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    id: 'h2',
    label: 'Heading 2',
    keywords: ['h2', 'subtitle', 'heading'],
    hint: '/h2',
    action: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'todo',
    label: 'Checklist / To-do',
    keywords: ['todo', 'task', 'check', 'checklist'],
    hint: '/todo',
    action: (ed) => ed.chain().focus().toggleTaskList().run(),
  },
  {
    id: 'bullet',
    label: 'Bullet List',
    keywords: ['bullet', 'list', 'ul'],
    hint: '/list',
    action: (ed) => ed.chain().focus().toggleBulletList().run(),
  },
  {
    id: 'ordered',
    label: 'Numbered List',
    keywords: ['number', 'ordered', 'ol'],
    hint: '/ol',
    action: (ed) => ed.chain().focus().toggleOrderedList().run(),
  },
  {
    id: 'code',
    label: 'Code Block',
    keywords: ['code', 'snippet', 'pre'],
    hint: '/code',
    action: (ed) => ed.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: 'quote',
    label: 'Blockquote',
    keywords: ['quote', 'blockquote'],
    hint: '/quote',
    action: (ed) => ed.chain().focus().toggleBlockquote().run(),
  },
];

const Notepad = () => {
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
    token ? sessionStorage.getItem(`note_access_${token}`) || '' : ''
  );

  const [error, setError] = useState('');
  const [initialHtml, setInitialHtml] = useState<string>('');
  const [presenceUsers, setPresenceUsers] = useState<
    { user_id: string; color: string; initials: string }[]
  >([]);
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [connected, setConnected] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    from: number;
    to: number;
    top: number;
    left: number;
    activeIndex: number;
  } | null>(null);

  const exportRef = useRef<HTMLDivElement | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const textRef = useRef<string>('');
  const appliedInitialRef = useRef(false);
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  const userId = useMemo(() => {
    const stored = sessionStorage.getItem('notepad_user_id');
    if (stored) return stored;
    const generated = 'user_' + Math.random().toString(36).substring(2, 9);
    sessionStorage.setItem('notepad_user_id', generated);
    return generated;
  }, []);

  const userColor = useMemo(() => {
    const stored = sessionStorage.getItem('notepad_user_color');
    if (stored) return stored;
    const colors = [
      '#38bdf8',
      '#f472b6',
      '#fb7185',
      '#34d399',
      '#fbbf24',
      '#a78bfa',
      '#2dd4bf',
      '#f87171',
    ];
    const generated = colors[Math.floor(Math.random() * colors.length)];
    sessionStorage.setItem('notepad_user_color', generated);
    return generated;
  }, []);

  const userInitials = useMemo(() => {
    const stored = sessionStorage.getItem('notepad_user_initials');
    if (stored) return stored;
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const generated =
      chars[Math.floor(Math.random() * 26)] + chars[Math.floor(Math.random() * 26)];
    sessionStorage.setItem('notepad_user_initials', generated);
    return generated;
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const updateSlashDetection = useCallback((ed: Editor) => {
    const { selection } = ed.state;
    if (!selection.empty) {
      setSlashState(null);
      return;
    }
    const { $from } = selection;
    const textBefore = $from.parent.textContent.slice(0, $from.parentOffset);
    const match = textBefore.match(/^\/([a-zA-Z0-9]*)$/);
    if (match && $from.parent.type.name === 'paragraph') {
      try {
        const coords = ed.view.coordsAtPos($from.pos);
        setSlashState((prev) => ({
          open: true,
          query: match[1].toLowerCase(),
          from: $from.start(),
          to: $from.pos,
          top: coords.bottom + 8,
          left: Math.min(coords.left, Math.max(16, window.innerWidth - 260)),
          activeIndex: prev?.open ? prev.activeIndex : 0,
        }));
      } catch {
        setSlashState(null);
      }
    } else {
      setSlashState(null);
    }
  }, []);

  const filteredSlashCommands = useMemo(() => {
    if (!slashState?.open) return [];
    const q = slashState.query;
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.keywords.some((kw) => kw.includes(q))
    );
  }, [slashState]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      CodeBlockLowlight.configure({
        lowlight,
      }),
    ],
    content: '',
    editorProps: {
      attributes: {
        'data-placeholder': 'Start typing your collaborative note here... (Type / for commands)',
      },
    },
    onUpdate: ({ editor: ed }) => {
      updateSlashDetection(ed);
      const html = ed.getHTML();
      if (html !== textRef.current) {
        textRef.current = html;
        if (socketRef.current && token) {
          socketRef.current.emit('note_update', {
            token,
            content: { html },
            access_token: accessTokenRef.current || undefined,
          });
        }
      }
    },
    onSelectionUpdate: ({ editor: ed }) => {
      updateSlashDetection(ed);
    },
  });

  const editorRef = useRef(editor);
  editorRef.current = editor;

  const runSlashCommand = useCallback(
    (cmd: SlashCommandItem) => {
      if (!editorRef.current || !slashState) return;
      editorRef.current
        .chain()
        .focus()
        .deleteRange({ from: slashState.from, to: slashState.to })
        .run();
      cmd.action(editorRef.current);
      setSlashState(null);
    },
    [slashState]
  );

  // Keyboard navigation when Slash Command menu is open
  useEffect(() => {
    if (!slashState?.open || filteredSlashCommands.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSlashState(null);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashState((prev) =>
          prev
            ? {
                ...prev,
                activeIndex: (prev.activeIndex + 1) % filteredSlashCommands.length,
              }
            : null
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashState((prev) =>
          prev
            ? {
                ...prev,
                activeIndex:
                  (prev.activeIndex - 1 + filteredSlashCommands.length) %
                  filteredSlashCommands.length,
              }
            : null
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen =
          filteredSlashCommands[slashState.activeIndex] || filteredSlashCommands[0];
        if (chosen) {
          runSlashCommand(chosen);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [slashState, filteredSlashCommands, runSlashCommand]);

  useEffect(() => {
    if (editor && !loading && !locked && !appliedInitialRef.current) {
      appliedInitialRef.current = true;
      textRef.current = initialHtml;
      if (initialHtml) {
        editor.commands.setContent(initialHtml, { emitUpdate: false });
      }
    }
  }, [editor, loading, locked, initialHtml]);

  // Fetch initial note state (checking passcode lock)
  useEffect(() => {
    if (!token) return;
    appliedInitialRef.current = false;
    setLoading(true);
    setError('');
    setLocked(false);

    const storedAccess = sessionStorage.getItem(`note_access_${token}`) || '';
    if (storedAccess !== accessToken) {
      setAccessToken(storedAccess);
    }

    noteApi
      .getNote(token, storedAccess || undefined)
      .then((res) => {
        const noteContent = res.data.content;
        const htmlValue =
          typeof noteContent === 'object' && noteContent !== null
            ? noteContent.html || ''
            : noteContent || '';
        setRequiresPassword(Boolean(res.data.requires_password));
        setInitialHtml(htmlValue);
        textRef.current = htmlValue;
        setLocked(false);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.response?.status === 401 && err?.response?.data?.locked) {
          setRequiresPassword(true);
          setLocked(true);
          setLoading(false);
        } else {
          setError('Note not found or has expired.');
          setLoading(false);
        }
      });
  }, [token]);

  // Connect WebSocket once note is loaded and unlocked
  useEffect(() => {
    if (!token || loading || locked || error) return;

    const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
    const newSocket = io(socketUrl);
    socketRef.current = newSocket;

    newSocket.on('connect', () => {
      setConnected(true);
      newSocket.emit('join_note', {
        token,
        user_id: userId,
        color: userColor,
        initials: userInitials,
        access_token: accessToken || undefined,
      });
    });

    newSocket.on('disconnect', () => {
      setConnected(false);
    });

    newSocket.on('note_error', (data: { error?: string; locked?: boolean }) => {
      if (data?.locked) {
        setLocked(true);
        setRequiresPassword(true);
      } else if (data?.error) {
        showToast(data.error, 'error');
      }
    });

    newSocket.on('note_broadcast', (data) => {
      const incomingHTML =
        typeof data.content === 'object' && data.content !== null
          ? data.content.html || ''
          : data.content || '';

      if (incomingHTML !== textRef.current) {
        textRef.current = incomingHTML;
        if (editorRef.current) {
          editorRef.current.commands.setContent(incomingHTML, { emitUpdate: false });
        }
      }
    });

    newSocket.on(
      'presence_update',
      (data: { users: { user_id: string; color: string; initials: string }[] }) => {
        setPresenceUsers(data.users);
      }
    );

    newSocket.on('note_deleted_broadcast', (data?: { reason?: string }) => {
      if (data?.reason === 'expired') {
        showToast('This note has expired.', 'info');
      } else {
        showToast('This note has been deleted by another user.', 'info');
      }
      navigate('/notes');
    });

    return () => {
      if (newSocket.connected) {
        newSocket.emit('leave_note', { token, user_id: userId });
      }
      newSocket.disconnect();
      socketRef.current = null;
      useConfirmModalStore.getState().clearActiveConnection('/notes');
    };
  }, [token, loading, locked, error, accessToken, userId, userColor, userInitials, navigate, showToast]);

  useEffect(() => {
    const { setActiveConnection, clearActiveConnection } = useConfirmModalStore.getState();
    if (connected && token && !loading && !locked && !error) {
      setActiveConnection({
        featureName: 'Live Notes',
        routePrefix: '/notes',
        roomCode: token,
        details: `You are currently joined in Live Note room #${token}.`,
      });
    } else {
      clearActiveConnection('/notes');
    }
    return () => clearActiveConnection('/notes');
  }, [connected, token, loading, locked, error]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !unlockPasscode.trim()) return;
    setUnlocking(true);
    setUnlockError('');
    try {
      const res = await noteApi.unlockNote(token, unlockPasscode.trim());
      const { access_token, content } = res.data;
      if (access_token) {
        sessionStorage.setItem(`note_access_${token}`, access_token);
        setAccessToken(access_token);
      }
      const htmlValue =
        typeof content === 'object' && content !== null ? content.html || '' : content || '';
      appliedInitialRef.current = false;
      setInitialHtml(htmlValue);
      textRef.current = htmlValue;
      setLocked(false);
      setUnlockPasscode('');
      showToast('Notepad unlocked!');
    } catch (err: any) {
      setUnlockError(err?.response?.data?.error || 'Incorrect passcode.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleCopy = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      showToast('Room ID copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy automatically.', 'error');
    }
  };

  const handleCopyUrl = async () => {
    if (!token) return;
    const shareUrl = `${window.location.origin}/notes/${token}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedUrl(true);
      showToast('Direct notepad URL copied!');
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      showToast('Could not copy URL automatically.', 'error');
    }
  };

  const handleExport = async (kind: 'md' | 'txt' | 'html' | 'copy-md' | 'print') => {
    setExportOpen(false);
    const currentHtml = editor?.getHTML() || initialHtml || '';
    const baseName = `DropNote-${token || 'note'}`;

    if (kind === 'print') {
      window.print();
      return;
    }

    if (kind === 'md') {
      const md = htmlToMarkdown(currentHtml);
      downloadTextFile(`${baseName}.md`, md, 'text/markdown;charset=utf-8');
      showToast('Exported as Markdown (.md)');
      return;
    }

    if (kind === 'txt') {
      const txt = editor?.getText() || '';
      downloadTextFile(`${baseName}.txt`, txt, 'text/plain;charset=utf-8');
      showToast('Exported as Plain Text (.txt)');
      return;
    }

    if (kind === 'html') {
      const fullHtml = `<!doctype html><html><head><meta charset="utf-8"><title>${baseName}</title><style>body{font-family:system-ui,sans-serif;max-width:780px;margin:40px auto;padding:0 20px;line-height:1.6;color:#0f172a}pre{background:#f1f5f9;padding:12px;border-radius:8px;overflow:auto}blockquote{border-left:3px solid #6366f1;padding-left:12px;color:#475569}</style></head><body>${currentHtml}</body></html>`;
      downloadTextFile(`${baseName}.html`, fullHtml, 'text/html;charset=utf-8');
      showToast('Exported as HTML (.html)');
      return;
    }

    if (kind === 'copy-md') {
      try {
        await navigator.clipboard.writeText(htmlToMarkdown(currentHtml));
        showToast('Markdown copied to clipboard!');
      } catch {
        showToast('Could not copy automatically.', 'error');
      }
    }
  };

  const handleDelete = () => {
    if (!token) return;
    openConfirm({
      title: 'Delete Live Notepad?',
      subtitle: `Room #${token}`,
      message:
        'Are you sure you want to delete this notepad? All content will be lost permanently for everyone.',
      confirmLabel: 'Delete Note',
      cancelLabel: 'Keep Note',
      variant: 'danger',
      icon: 'delete',
      onConfirm: async () => {
        setIsDeleting(true);
        try {
          await noteApi.deleteNote(token, accessToken || undefined);
          if (socketRef.current) {
            socketRef.current.emit('delete_note_broadcast', { token });
          }
          sessionStorage.removeItem(`note_access_${token}`);
          showToast('Notepad deleted.');
          navigate('/notes');
        } catch (err) {
          console.error('Failed to delete note:', err);
          showToast('Could not delete the note. Please try again.', 'error');
          setIsDeleting(false);
        }
      },
    });
  };

  if (loading) {
    return (
      <div className="pt-36 min-h-[70vh] flex flex-col items-center justify-center gap-4 text-ink-muted">
        <Loader2 className="w-10 h-10 animate-spin text-brand-primary" />
        <p className="text-base font-medium">Loading notepad session...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="pt-36 min-h-[70vh] flex flex-col items-center justify-center gap-6 max-w-md mx-auto text-center px-6">
        <div className="glass-card p-8 space-y-4">
          <h2 className="text-2xl font-display font-bold text-ink-primary">Note Not Found</h2>
          <p className="text-sm text-ink-muted">{error}</p>
          <button
            onClick={() => navigate('/notes')}
            className="liquid-button py-2.5 px-6 inline-flex items-center gap-2 text-sm"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Lobby
          </button>
        </div>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="pt-32 sm:pt-36 px-4 pb-16 max-w-md mx-auto min-h-[72vh] flex items-center justify-center">
        <motion.form
          onSubmit={handleUnlock}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card p-7 w-full space-y-5"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-brand-primary/15 border border-brand-primary/25 text-brand-primary flex items-center justify-center flex-shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-display font-bold text-ink-primary">
                Passcode Protected
              </h2>
              <p className="text-xs font-mono text-ink-muted">Room #{token}</p>
            </div>
          </div>

          <p className="text-sm text-ink-muted">
            Enter the room passcode set by the creator to read and edit this collaborative notepad.
          </p>

          {unlockError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs font-semibold text-center">
              {unlockError}
            </div>
          )}

          <div className="relative">
            <input
              type={showPasscode ? 'text' : 'password'}
              value={unlockPasscode}
              onChange={(e) => setUnlockPasscode(e.target.value)}
              placeholder="Enter room passcode"
              autoFocus
              className="w-full bg-glass-black border border-glass-border rounded-2xl pl-4 pr-11 py-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary"
            />
            <button
              type="button"
              onClick={() => setShowPasscode((prev) => !prev)}
              aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink-primary"
            >
              {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/notes')}
              className="flex-1 btn-secondary py-3 text-sm"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={unlocking || !unlockPasscode.trim()}
              className="flex-1 liquid-button py-3 text-sm disabled:opacity-50"
            >
              {unlocking ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Unlock Note'}
            </button>
          </div>
        </motion.form>
      </div>
    );
  }

  const toolbarBtn = (active: boolean) =>
    `p-2 rounded-xl transition-colors cursor-pointer ${
      active
        ? 'bg-brand-primary/18 text-brand-primary'
        : 'text-ink-secondary hover:bg-glass-white hover:text-ink-primary'
    }`;

  return (
    <div className="pt-24 sm:pt-28 px-3 sm:px-6 max-w-7xl mx-auto min-h-screen flex flex-col pb-6">
      {/* Header Toolbar */}
      <div className="no-print glass-card p-3.5 sm:p-4 mb-4 sm:mb-5 flex flex-col sm:flex-row items-center justify-between gap-3.5 relative z-30">
        <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => navigate('/notes')}
            className="p-2 hover:bg-glass-white rounded-xl text-ink-muted hover:text-ink-primary transition-colors"
            title="Back to Lobby"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="h-6 w-px bg-glass-border hidden sm:block" />

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono font-semibold text-ink-muted uppercase tracking-wider hidden sm:inline">
              Room:
            </span>
            <button
              type="button"
              onClick={handleCopy}
              title="Copy 6-digit Room ID"
              className="flex items-center gap-2 bg-glass-black border border-glass-border px-3 py-1.5 rounded-2xl hover:border-brand-primary transition-all group cursor-pointer"
            >
              <span className="font-mono text-base sm:text-lg font-bold text-brand-primary tracking-wider">
                {token}
              </span>
              {copied ? (
                <Check className="w-4 h-4 text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4 text-ink-muted group-hover:text-ink-primary" />
              )}
            </button>

            {requiresPassword && (
              <span
                title="Passcode Protected Room"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-brand-primary/12 border border-brand-primary/25 text-brand-primary text-[11px] font-mono font-semibold"
              >
                <Lock className="w-3 h-3" /> Locked
              </span>
            )}

            <button
              type="button"
              onClick={handleCopyUrl}
              title="Copy direct shareable URL"
              className="liquid-button px-3.5 py-1.5 text-xs"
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

            <div
              className={`w-3 h-3 rounded-full ml-1 pulse-green ${
                connected ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
              title={connected ? 'Connected to live session' : 'Disconnected'}
            />
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 sm:gap-3 w-full sm:w-auto">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-semibold text-ink-muted uppercase tracking-wider hidden md:inline">
              Online:
            </span>
            <div className="flex -space-x-2 overflow-hidden">
              <AnimatePresence>
                {presenceUsers.map((user) => (
                  <motion.div
                    initial={{ scale: 0, x: -10 }}
                    animate={{ scale: 1, x: 0 }}
                    exit={{ scale: 0, x: 10 }}
                    key={user.user_id}
                    className="h-8 w-8 rounded-full ring-2 ring-surface-card flex items-center justify-center text-[11px] font-bold text-slate-950 uppercase"
                    style={{ backgroundColor: user.color }}
                    title={`User: ${user.user_id} ${user.user_id === userId ? '(You)' : ''}`}
                  >
                    {user.initials}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Export Dropdown */}
          <div className="relative" ref={exportRef}>
            <button
              type="button"
              onClick={() => setExportOpen((prev) => !prev)}
              className="btn-secondary px-3 py-2 text-xs sm:text-sm flex items-center gap-1.5"
            >
              <Download className="w-4 h-4 text-brand-primary" />
              <span>Export</span>
              <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
            </button>

            <AnimatePresence>
              {exportOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 mt-2 w-52 rounded-2xl border border-glass-border shadow-2xl p-1.5 z-50"
                  style={{ backgroundColor: 'rgb(var(--bg-card-rgb))' }}
                >
                  <button
                    type="button"
                    onClick={() => handleExport('md')}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-ink-primary hover:bg-glass-white flex items-center gap-2"
                  >
                    <FileCode2 className="w-4 h-4 text-brand-primary" /> Download Markdown (.md)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('txt')}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-ink-primary hover:bg-glass-white flex items-center gap-2"
                  >
                    <Download className="w-4 h-4 text-brand-secondary" /> Download Text (.txt)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('html')}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-ink-primary hover:bg-glass-white flex items-center gap-2"
                  >
                    <Code className="w-4 h-4 text-emerald-500" /> Download HTML (.html)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('copy-md')}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-ink-primary hover:bg-glass-white flex items-center gap-2"
                  >
                    <Copy className="w-4 h-4 text-ink-muted" /> Copy as Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('print')}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-ink-primary hover:bg-glass-white flex items-center gap-2 border-t border-glass-border/60 mt-1 pt-2"
                  >
                    <Printer className="w-4 h-4 text-brand-primary" /> Print / Save as PDF
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="px-3.5 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/20 hover:border-rose-500/40 rounded-xl flex items-center gap-1.5 transition-all disabled:opacity-50 text-xs sm:text-sm font-semibold"
          >
            {isDeleting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Native React 19 Tiptap Editor Canvas */}
      <div className="tiptap-shell flex-grow relative">
        <div className="tiptap-toolbar">
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBold().run()}
            className={toolbarBtn(Boolean(editor?.isActive('bold')))}
            title="Bold"
            aria-label="Bold"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            className={toolbarBtn(Boolean(editor?.isActive('italic')))}
            title="Italic"
            aria-label="Italic"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleStrike().run()}
            className={toolbarBtn(Boolean(editor?.isActive('strike')))}
            title="Strikethrough"
            aria-label="Strikethrough"
          >
            <Strikethrough className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-glass-border mx-1" />

          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
            className={toolbarBtn(Boolean(editor?.isActive('heading', { level: 1 })))}
            title="Heading 1"
            aria-label="Heading 1"
          >
            <Heading1 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            className={toolbarBtn(Boolean(editor?.isActive('heading', { level: 2 })))}
            title="Heading 2"
            aria-label="Heading 2"
          >
            <Heading2 className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-glass-border mx-1" />

          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            className={toolbarBtn(Boolean(editor?.isActive('bulletList')))}
            title="Bullet List"
            aria-label="Bullet List"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            className={toolbarBtn(Boolean(editor?.isActive('orderedList')))}
            title="Numbered List"
            aria-label="Numbered List"
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleTaskList().run()}
            className={toolbarBtn(Boolean(editor?.isActive('taskList')))}
            title="Checklist / To-do"
            aria-label="Checklist"
          >
            <CheckSquare className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            className={toolbarBtn(Boolean(editor?.isActive('blockquote')))}
            title="Quote"
            aria-label="Quote"
          >
            <Quote className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
            className={toolbarBtn(Boolean(editor?.isActive('codeBlock')))}
            title="Syntax Code Block"
            aria-label="Code Block"
          >
            <Code className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-glass-border mx-1" />

          <button
            type="button"
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={!editor?.can().undo()}
            className={`${toolbarBtn(false)} disabled:opacity-35`}
            title="Undo"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={!editor?.can().redo()}
            className={`${toolbarBtn(false)} disabled:opacity-35`}
            title="Redo"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
            className={toolbarBtn(false)}
            title="Clear Formatting"
            aria-label="Clear Formatting"
          >
            <RemoveFormatting className="w-4 h-4" />
          </button>
        </div>

        <div
          className="tiptap-scroll"
          onClick={() => editor?.chain().focus().run()}
        >
          <EditorContent editor={editor} className="h-full" />
        </div>

        {/* Slash Command Menu */}
        {slashState?.open && filteredSlashCommands.length > 0 && (
          <div
            className="fixed z-50 w-60 rounded-2xl border border-glass-border shadow-2xl p-1.5"
            style={{
              top: slashState.top,
              left: slashState.left,
              backgroundColor: 'rgb(var(--bg-card-rgb))',
            }}
          >
            <div className="px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-ink-muted">
              Insert Block
            </div>
            {filteredSlashCommands.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  runSlashCommand(cmd);
                }}
                className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between text-xs font-semibold transition-colors ${
                  idx === slashState.activeIndex
                    ? 'bg-brand-primary/15 text-brand-primary'
                    : 'text-ink-primary hover:bg-glass-white'
                }`}
              >
                <span>{cmd.label}</span>
                <span className="font-mono text-[10px] text-ink-muted">{cmd.hint}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Notepad;

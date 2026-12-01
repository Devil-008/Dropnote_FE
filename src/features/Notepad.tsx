import { useEffect, useState, useRef, useMemo } from 'react';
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
  Code,
  Quote,
  Undo2,
  Redo2,
  RemoveFormatting,
  Link2,
} from 'lucide-react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useToastStore } from '../components/Toast';
import { useConfirmModalStore } from '../store/useConfirmModalStore';

const Notepad = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const showToast = useToastStore((s) => s.showToast);
  const openConfirm = useConfirmModalStore((s) => s.openConfirm);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [initialHtml, setInitialHtml] = useState<string>('');
  const [presenceUsers, setPresenceUsers] = useState<
    { user_id: string; color: string; initials: string }[]
  >([]);
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [connected, setConnected] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const textRef = useRef<string>('');
  const appliedInitialRef = useRef(false);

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

  const editor = useEditor({
    extensions: [StarterKit],
    content: '',
    editorProps: {
      attributes: {
        'data-placeholder': 'Start typing your collaborative note here...',
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      if (html !== textRef.current) {
        textRef.current = html;
        if (socketRef.current && token) {
          socketRef.current.emit('note_update', {
            token,
            content: { html },
          });
        }
      }
    },
  });

  const editorRef = useRef(editor);
  editorRef.current = editor;

  useEffect(() => {
    if (editor && !loading && !appliedInitialRef.current) {
      appliedInitialRef.current = true;
      textRef.current = initialHtml;
      if (initialHtml) {
        editor.commands.setContent(initialHtml, { emitUpdate: false });
      }
    }
  }, [editor, loading, initialHtml]);

  useEffect(() => {
    if (!token) return;
    appliedInitialRef.current = false;
    setLoading(true);
    setError('');

    noteApi
      .getNote(token)
      .then((res) => {
        const noteContent = res.data.content;
        const htmlValue =
          typeof noteContent === 'object' && noteContent !== null
            ? noteContent.html || ''
            : noteContent || '';
        setInitialHtml(htmlValue);
        textRef.current = htmlValue;
        setLoading(false);
      })
      .catch(() => {
        setError('Note not found or has expired.');
        setLoading(false);
      });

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
      });
    });

    newSocket.on('disconnect', () => {
      setConnected(false);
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
    };
  }, [token, userId, userColor, userInitials, navigate, showToast]);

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
          await noteApi.deleteNote(token);
          if (socketRef.current) {
            socketRef.current.emit('delete_note_broadcast', { token });
          }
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

  const toolbarBtn = (active: boolean) =>
    `p-2 rounded-xl transition-colors cursor-pointer ${
      active
        ? 'bg-brand-primary/18 text-brand-primary'
        : 'text-ink-secondary hover:bg-glass-white hover:text-ink-primary'
    }`;

  return (
    <div className="pt-24 sm:pt-28 px-3 sm:px-6 max-w-7xl mx-auto min-h-screen flex flex-col pb-6">
      {/* Header Toolbar */}
      <div className="glass-card p-3.5 sm:p-4 mb-4 sm:mb-5 flex flex-col sm:flex-row items-center justify-between gap-3.5">
        <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
          <button
            onClick={() => navigate('/notes')}
            className="p-2 hover:bg-glass-white rounded-xl text-ink-muted hover:text-ink-primary transition-colors"
            title="Back to Lobby"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="h-6 w-px bg-glass-border hidden sm:block" />

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-semibold text-ink-muted uppercase tracking-wider hidden sm:inline">
              Room:
            </span>
            <button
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

        <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto">
          <div className="flex items-center gap-2.5">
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

          <button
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
      <div className="tiptap-shell flex-grow">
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
            title="Code Block"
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
      </div>
    </div>
  );
};

export default Notepad;

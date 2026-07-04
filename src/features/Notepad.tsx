import { useEffect, useState, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { noteApi, API_BASE_URL } from '../utils/api';
import { motion, AnimatePresence } from 'framer-motion';
import { Copy, Check, Trash2, ArrowLeft, Loader2 } from 'lucide-react';
import { Editor } from 'primereact/editor';

const Notepad = () => {
    const { token } = useParams<{ token: string }>();
    const navigate = useNavigate();
    
    const [socket, setSocket] = useState<Socket | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [text, setText] = useState<string>('');
    const [presenceUsers, setPresenceUsers] = useState<{ user_id: string; color: string; initials: string }[]>([]);
    const [copied, setCopied] = useState(false);
    const [connected, setConnected] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    
    const quillRef = useRef<any>(null);
    const textRef = useRef<string>('');

    // Generate/fetch user identity for this session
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
        const colors = ['#38bdf8', '#f472b6', '#fb7185', '#34d399', '#fbbf24', '#a78bfa', '#2dd4bf', '#f87171'];
        const generated = colors[Math.floor(Math.random() * colors.length)];
        sessionStorage.setItem('notepad_user_color', generated);
        return generated;
    }, []);

    const userInitials = useMemo(() => {
        const stored = sessionStorage.getItem('notepad_user_initials');
        if (stored) return stored;
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const generated = chars[Math.floor(Math.random() * 26)] + chars[Math.floor(Math.random() * 26)];
        sessionStorage.setItem('notepad_user_initials', generated);
        return generated;
    }, []);

    useEffect(() => {
        if (!token) return;

        // 1. Fetch initial content
        noteApi.getNote(token)
            .then(res => {
                const noteContent = res.data.content;
                const htmlValue = typeof noteContent === 'object' && noteContent !== null ? (noteContent.html || '') : (noteContent || '');
                setText(htmlValue);
                textRef.current = htmlValue;
                setLoading(false);
            })
            .catch(() => {
                setError('Note not found or has expired.');
                setLoading(false);
            });

        // 2. Connect to WebSocket
        const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
        const newSocket = io(socketUrl);
        setSocket(newSocket);

        newSocket.on('connect', () => {
            console.log('Socket connected!');
            setConnected(true);
            // Join the note's room with identity
            newSocket.emit('join_note', { 
                token, 
                user_id: userId, 
                color: userColor, 
                initials: userInitials 
            });
        });

        newSocket.on('disconnect', () => {
            setConnected(false);
        });

        // 3. Listen for broadcasts
        newSocket.on('note_broadcast', (data) => {
            const incomingHTML = typeof data.content === 'object' && data.content !== null ? (data.content.html || '') : (data.content || '');
            
            // Only update if content is different to prevent cursor jumps
            if (incomingHTML !== textRef.current) {
                textRef.current = incomingHTML;
                setText(incomingHTML);
                
                // If we have direct access to the quill instance, set it paste-style to retain selection
                if (quillRef.current) {
                    const quill = quillRef.current;
                    const selection = quill.getSelection();
                    
                    // Simple update using dangerouslyPasteHTML
                    const currentSel = selection ? { index: selection.index, length: selection.length } : null;
                    quill.root.innerHTML = incomingHTML;
                    
                    if (currentSel) {
                        // Restore selection range
                        setTimeout(() => {
                            try {
                                quill.setSelection(currentSel.index, currentSel.length);
                            } catch (e) {
                                // Ignore selection restore errors if bounds changed
                            }
                        }, 0);
                    }
                }
            }
        });

        // 4. Listen for presence updates
        newSocket.on('presence_update', (data: { users: { user_id: string; color: string; initials: string }[] }) => {
            setPresenceUsers(data.users);
        });

        // 5. Listen for note deleted updates
        newSocket.on('note_deleted_broadcast', () => {
            alert('This note has been deleted by another user.');
            navigate('/notes');
        });

        return () => {
            if (newSocket) {
                newSocket.emit('leave_note', { token, user_id: userId });
                newSocket.disconnect();
            }
        };
    }, [token, userId, userColor, userInitials, navigate]);

    // Handle copying ID
    const handleCopy = () => {
        if (!token) return;
        navigator.clipboard.writeText(token);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    // Handle delete notepad
    const handleDelete = async () => {
        if (!token) return;
        if (!window.confirm("Are you sure you want to delete this notepad? All content will be lost permanently for everyone.")) {
            return;
        }

        setIsDeleting(true);
        try {
            await noteApi.deleteNote(token);
            if (socket) {
                socket.emit('delete_note_broadcast', { token });
            }
            navigate('/notes');
        } catch (error) {
            console.error("Failed to delete note:", error);
            alert("Could not delete the note. Please try again.");
            setIsDeleting(false);
        }
    };

    const handleTextChange = (e: any) => {
        const newValue = e.htmlValue || '';
        if (newValue !== textRef.current) {
            textRef.current = newValue;
            setText(newValue);
            
            if (socket && token) {
                socket.emit('note_update', {
                    token: token,
                    content: {
                        html: newValue
                    }
                });
            }
        }
    };

    if (loading) {
        return (
            <div className="pt-32 min-h-screen flex flex-col items-center justify-center gap-4 text-slate-400">
                <Loader2 className="w-10 h-10 animate-spin text-brand-primary" />
                <p className="text-lg font-medium">Loading notepad session...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="pt-32 min-h-screen flex flex-col items-center justify-center gap-6 max-w-md mx-auto text-center px-6">
                <div className="w-16 h-16 bg-rose-500/10 text-rose-500 rounded-full flex items-center justify-center text-3xl">⚠️</div>
                <div>
                    <h2 className="text-2xl font-bold text-white mb-2">Note Not Found</h2>
                    <p className="text-slate-400">{error}</p>
                </div>
                <button onClick={() => navigate('/notes')} className="liquid-button py-2.5 px-6 flex items-center gap-2">
                    <ArrowLeft className="w-4 h-4" /> Go back to Lobby
                </button>
            </div>
        );
    }

    return (
        <div className="pt-24 px-6 max-w-7xl mx-auto h-screen flex flex-col pb-6">
            {/* Header Component */}
            <div className="glass-card p-4 mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-4 w-full sm:w-auto">
                    <button 
                        onClick={() => navigate('/notes')}
                        className="p-2 hover:bg-glass-white/10 rounded-lg text-slate-400 hover:text-white transition-colors"
                        title="Back to Lobby"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    
                    <div className="h-6 w-px bg-glass-border hidden sm:block"></div>
                    
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Note ID:</span>
                        <div 
                            onClick={handleCopy}
                            className="flex items-center gap-2 bg-glass-black border border-glass-border px-3 py-1.5 rounded-lg cursor-pointer hover:border-brand-primary transition-all duration-300 group"
                        >
                            <span className="font-mono text-lg font-bold text-brand-primary tracking-wider">{token}</span>
                            {copied ? (
                                <Check className="w-4 h-4 text-emerald-400" />
                            ) : (
                                <Copy className="w-4 h-4 text-slate-400 group-hover:text-white group-hover:scale-105 transition-all" />
                            )}
                        </div>
                        
                        {/* Live status dot */}
                        <div 
                            className={`w-3.5 h-3.5 rounded-full ml-1 pulse-green ${connected ? 'bg-emerald-500' : 'bg-rose-500'}`} 
                            title={connected ? 'Connected to live session' : 'Disconnected from server'}
                        ></div>
                    </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto">
                    {/* Active users circles list */}
                    <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-widest hidden md:inline">Online Now:</span>
                        <div className="flex -space-x-2.5 overflow-hidden">
                            <AnimatePresence>
                                {presenceUsers.map((user) => (
                                    <motion.div 
                                        initial={{ scale: 0, x: -10 }}
                                        animate={{ scale: 1, x: 0 }}
                                        exit={{ scale: 0, x: 10 }}
                                        key={user.user_id} 
                                        className="inline-block h-9 w-9 rounded-full ring-2 ring-slate-900 flex items-center justify-center text-xs font-bold text-slate-950 uppercase transition-all duration-300"
                                        style={{ backgroundColor: user.color }}
                                        title={`User: ${user.user_id} ${user.user_id === userId ? '(You)' : ''}`}
                                    >
                                        {user.initials}
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>
                    </div>

                    <div className="h-6 w-px bg-glass-border hidden sm:block"></div>

                    {/* Delete note button */}
                    <button 
                        onClick={handleDelete}
                        disabled={isDeleting}
                        className="px-4 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 hover:border-rose-500/40 rounded-xl flex items-center gap-2 transition-all duration-300 disabled:opacity-50 text-sm font-medium"
                    >
                        {isDeleting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            <Trash2 className="w-4 h-4" />
                        )}
                        Delete Note
                    </button>
                </div>
            </div>

            {/* Editor Canvas */}
            <div className="fullscreen-editor-container flex-grow">
                <Editor 
                    value={text} 
                    onTextChange={handleTextChange} 
                    onLoad={(quill) => {
                        quillRef.current = quill;
                    }}
                    placeholder="Start typing your collaborative note here..."
                />
            </div>
        </div>
    );
};

export default Notepad;

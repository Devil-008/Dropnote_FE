import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Plus, LogIn, ArrowRight, Sparkles, Loader2 } from 'lucide-react';
import { noteApi } from '../utils/api';

const NoteLobby = () => {
    const navigate = useNavigate();
    const [joinToken, setJoinToken] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleCreateNote = async () => {
        setIsLoading(true);
        try {
            const res = await noteApi.createNote();
            const { token } = res.data;
            navigate(`/notes/${token}`);
        } catch (error) {
            console.error("Failed to create note:", error);
            alert("Could not create a new note. Please try again.");
            setIsLoading(false);
        }
    };

    const handleJoinNote = (e: React.FormEvent) => {
        e.preventDefault();
        if (joinToken.length === 6) {
            navigate(`/notes/${joinToken.trim()}`);
        }
    };

    return (
        <div className="pt-24 px-6 max-w-xl mx-auto min-h-[85vh] flex flex-col justify-center">
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="text-center mb-8"
            >
                <h1 className="text-4xl font-extrabold mb-3 tracking-tight text-white">Collaborative Spaces</h1>
                <p className="text-sm text-slate-400 font-mono">Create an instant note or enter a 6-digit code to join a workspace.</p>
            </motion.div>
            
            <motion.div 
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="glass-card p-8 flex flex-col gap-6 relative overflow-hidden rounded-[32px] border-glass-border"
            >
                {/* Glow Accent Circles */}
                <div className="absolute -top-12 -left-12 w-24 h-24 bg-brand-primary/20 rounded-full blur-2xl pointer-events-none" />
                <div className="absolute -bottom-12 -right-12 w-24 h-24 bg-brand-secondary/20 rounded-full blur-2xl pointer-events-none" />

                {/* Create Section */}
                <div className="flex flex-col gap-3.5">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary">
                            <Plus className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-white leading-none">New Notepad</h3>
                            <span className="text-[11px] text-slate-500 font-mono">Generates a unique 6-digit session ID</span>
                        </div>
                    </div>
                    
                    <button 
                        onClick={handleCreateNote}
                        disabled={isLoading}
                        className="w-full liquid-button py-3 text-sm font-bold tracking-wider uppercase disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {isLoading ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" /> Creating...
                            </>
                        ) : (
                            <>
                                <Sparkles className="w-4 h-4" /> Create Workspace
                            </>
                        )}
                    </button>
                </div>

                {/* Styled Divider */}
                <div className="relative flex py-1 items-center">
                    <div className="flex-grow border-t border-white/5"></div>
                    <span className="flex-shrink mx-4 text-slate-600 text-[10px] font-mono tracking-widest uppercase">OR</span>
                    <div className="flex-grow border-t border-white/5"></div>
                </div>

                {/* Join Section */}
                <div className="flex flex-col gap-3.5">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-brand-secondary/10 border border-brand-secondary/20 flex items-center justify-center text-brand-secondary">
                            <LogIn className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-white leading-none">Join Session</h3>
                            <span className="text-[11px] text-slate-500 font-mono">Connect using an active room code</span>
                        </div>
                    </div>

                    <form onSubmit={handleJoinNote} className="flex flex-col sm:flex-row gap-3">
                        <input 
                            type="text"
                            pattern="\d{6}"
                            value={joinToken}
                            onChange={(e) => {
                                const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                                setJoinToken(val);
                            }}
                            placeholder="e.g. 123456"
                            maxLength={6}
                            className="flex-grow text-center font-mono bg-slate-950/50 border border-white/10 rounded-2xl px-4 py-3 focus:outline-none focus:border-brand-secondary text-white text-lg tracking-widest placeholder:text-slate-700"
                        />
                        <button 
                            type="submit"
                            className="liquid-button bg-brand-secondary py-3 px-6 text-sm font-bold tracking-wider uppercase disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            style={{ background: 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)' }}
                            disabled={joinToken.length !== 6}
                        >
                            Join <ArrowRight className="w-4 h-4" />
                        </button>
                    </form>
                </div>
            </motion.div>
        </div>
    );
};

export default NoteLobby;

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { PenTool, LogIn, ArrowRight, Sparkles, Loader2, Lock, Eye, EyeOff } from 'lucide-react';
import { boardApi } from '../utils/api';
import { useToastStore } from '../components/Toast';
import { SixDigitCodeInput } from '../components/SixDigitCodeInput';

const BoardLobby = () => {
  const navigate = useNavigate();
  const showToast = useToastStore((s) => s.showToast);
  const [joinToken, setJoinToken] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleCreateBoard = async () => {
    setIsLoading(true);
    try {
      const cleanedPw = roomPassword.trim() || undefined;
      const res = await boardApi.createBoard(cleanedPw);
      const { token, access_token } = res.data;
      if (!token) {
        throw new Error('Server did not return a board code.');
      }
      if (access_token) {
        sessionStorage.setItem(`board_access_${token}`, access_token);
      }
      navigate(`/board/${token}`);
    } catch (error: any) {
      const msg =
        error?.response?.data?.error ||
        error?.message ||
        'Could not create a whiteboard. Please try again.';
      showToast(msg, 'error');
      setIsLoading(false);
    }
  };

  const handleJoinBoard = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinToken.length === 6) {
      navigate(`/board/${joinToken.trim()}`);
    }
  };

  return (
    <div className="pt-28 sm:pt-32 px-4 sm:px-6 pb-16 max-w-xl mx-auto min-h-[78vh] flex flex-col justify-center">
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="text-center mb-8"
      >
        <h1 className="text-3xl sm:text-4xl font-display font-extrabold mb-3 tracking-tight text-ink-primary">
          Instant Collaborative Whiteboard
        </h1>
        <p className="text-sm text-ink-muted font-mono">
          Draw shapes, sticky notes, arrows, text &amp; freehand together in real time, then export PNG or SVG in 1 click.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.08 }}
        className="glass-card p-6 sm:p-8 flex flex-col gap-6 relative overflow-hidden"
      >
        <div className="absolute -top-12 -left-12 w-24 h-24 bg-brand-primary/20 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -right-12 w-24 h-24 bg-brand-secondary/20 rounded-full blur-2xl pointer-events-none" />

        {/* Create Board */}
        <div className="flex flex-col gap-3.5 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand-primary/12 border border-brand-primary/25 flex items-center justify-center text-brand-primary flex-shrink-0">
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-display font-bold text-ink-primary leading-none">
                New Whiteboard
              </h3>
              <span className="text-xs text-ink-muted font-mono">
                Persists while open • Auto-deletes 30m after everyone leaves
              </span>
            </div>
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={roomPassword}
              onChange={(e) => setRoomPassword(e.target.value)}
              placeholder="Optional room passcode (leave blank for open board)"
              className="w-full bg-glass-black border border-glass-border rounded-2xl pl-10 pr-10 py-2.5 text-xs sm:text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide passcode' : 'Show passcode'}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink-primary"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button
            onClick={handleCreateBoard}
            disabled={isLoading}
            className="w-full liquid-button py-3.5 text-sm font-bold tracking-wider uppercase disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Creating Board...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" /> Create Whiteboard
              </>
            )}
          </button>
        </div>

        {/* Divider */}
        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-glass-border" />
          <span className="flex-shrink mx-4 text-ink-muted text-[10px] font-mono tracking-widest uppercase">
            OR
          </span>
          <div className="flex-grow border-t border-glass-border" />
        </div>

        {/* Join Board */}
        <div className="flex flex-col gap-3.5 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand-secondary/12 border border-brand-secondary/25 flex items-center justify-center text-brand-secondary flex-shrink-0">
              <LogIn className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-display font-bold text-ink-primary leading-none">
                Join Existing Board
              </h3>
              <span className="text-xs text-ink-muted font-mono">
                Enter an active 6-digit whiteboard code
              </span>
            </div>
          </div>

          <form onSubmit={handleJoinBoard} className="space-y-4">
            <SixDigitCodeInput value={joinToken} onChange={setJoinToken} size="md" />
            <button
              type="submit"
              disabled={joinToken.length !== 6}
              className="w-full liquid-button py-3.5 px-6 text-sm font-bold tracking-wider uppercase disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <span>Join Whiteboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
};

export default BoardLobby;

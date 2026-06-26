import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, X, Check, Lock, Clock, ShieldCheck, Copy, Send, Download } from 'lucide-react';
import { fileApi, API_BASE_URL } from '../utils/api';
import { useSearchParams, useNavigate } from 'react-router-dom';

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB

const FileUpload = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'send' | 'receive'>('send');
  const [receiveCode, setReceiveCode] = useState('');

  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [shareResult, setShareResult] = useState<{ url: string; token: string; expiresAt: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  useEffect(() => {
    const codeParam = searchParams.get('code');
    if (codeParam) {
      setActiveTab('receive');
      setReceiveCode(codeParam);
    }
  }, [searchParams]);

  useEffect(() => {
    let interval: any;
    if (uploadStatus === 'success' && shareResult?.expiresAt) {
      const expiryTime = new Date(shareResult.expiresAt).getTime();
      
      const updateTimer = () => {
        const now = new Date().getTime();
        const diff = Math.max(0, Math.floor((expiryTime - now) / 1000));
        setTimeLeft(diff);
        
        if (diff <= 0) {
          // File has expired, reset UI
          setUploadStatus('idle');
          setFile(null);
          setProgress(0);
          setShareResult(null);
          setTimeLeft(null);
          setPassword('');
        }
      };
      
      updateTimer(); // Initial call
      interval = setInterval(updateTimer, 1000);
    }
    
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [uploadStatus, shareResult]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setErrorMessage('');
    }
  };

  const startUpload = async () => {
    if (!file) return;

    setUploadStatus('uploading');
    setProgress(0);
    setErrorMessage('');

    try {
      console.log("Initializing upload for:", file.name);
      // 1. Init
      const initRes = await fileApi.initUpload({
        name: file.name,
        size: file.size,
        mime: file.type,
      });
      const { file_id } = initRes.data;
      console.log("Upload initialized, ID:", file_id);

      // 2. Upload Chunks
      const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
      console.log("Total chunks:", totalChunks);
      
      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, file.size);
        const chunk = file.slice(start, end);

        await fileApi.uploadChunk(file_id, i, chunk, () => {});
        const currentProgress = Math.round(((i + 1) / totalChunks) * 100);
        setProgress(currentProgress);
        console.log(`Uploaded chunk ${i+1}/${totalChunks} (${currentProgress}%)`);
      }

      // 3. Finalize - Hardcoded to 10 minutes max
      console.log("Finalizing upload...");
      const finalizeRes = await fileApi.finalizeUpload(file_id, {
        total_chunks: totalChunks,
        password: password || undefined,
        expires_in: 10, // Force 10 minutes
      });
      console.log("Upload finalized successfully");

      const token = finalizeRes.data.share_token;
      const shareUrl = `${window.location.origin}/share?code=${token}`;

      // Convert server UTC string to local Date object correctly for countdown
      const serverExpiresAt = finalizeRes.data.expires_at; 
      // Ensure 'Z' is appended so the browser treats it as UTC
      const expiresAtUTC = serverExpiresAt.endsWith('Z') ? serverExpiresAt : `${serverExpiresAt}Z`;

      setShareResult({
        url: shareUrl,
        token: token,
        expiresAt: expiresAtUTC
      });
      setUploadStatus('success');
    } catch (err: any) {
      console.error("Upload failed:", err);
      const msg = err.response?.data?.error || err.message || "An unexpected error occurred during upload.";
      setErrorMessage(msg);
      setUploadStatus('error');
    }
  };

  const copyToClipboard = () => {
    if (shareResult) {
      navigator.clipboard.writeText(shareResult.url);
      alert('Link copied to clipboard!');
    }
  };

  const handleReceive = () => {
    if (receiveCode.trim().length > 0) {
      navigate(`/s/${receiveCode.trim()}`);
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="pt-32 px-6 max-w-4xl mx-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-card overflow-hidden"
      >
        <div className="flex border-b border-glass-border">
          <button
            onClick={() => { setActiveTab('send'); setSearchParams({}); }}
            className={`flex-1 py-4 text-center font-bold text-lg flex items-center justify-center gap-2 transition-colors ${activeTab === 'send' ? 'bg-brand-primary/10 text-brand-primary border-b-2 border-brand-primary' : 'text-slate-400 hover:text-white'}`}
          >
            <Send className="w-5 h-5" /> Send
          </button>
          <button
            onClick={() => setActiveTab('receive')}
            className={`flex-1 py-4 text-center font-bold text-lg flex items-center justify-center gap-2 transition-colors ${activeTab === 'receive' ? 'bg-brand-secondary/10 text-brand-secondary border-b-2 border-brand-secondary' : 'text-slate-400 hover:text-white'}`}
          >
            <Download className="w-5 h-5" /> Receive
          </button>
        </div>

        <div className="p-8">
          <AnimatePresence mode="wait">
            {activeTab === 'send' ? (
              <motion.div
                key="send"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
              >
                {uploadStatus === 'idle' && (
                  <div className="space-y-8">
                    <div 
                      className="border-2 border-dashed border-glass-border rounded-2xl p-12 text-center hover:border-brand-primary transition-colors cursor-pointer"
                      onClick={() => document.getElementById('file-input')?.click()}
                    >
                      <input 
                        id="file-input" 
                        type="file" 
                        className="hidden" 
                        onChange={onFileChange} 
                      />
                      <Upload className="mx-auto mb-4 text-slate-400 w-12 h-12" />
                      <p className="text-xl font-medium">
                        {file ? file.name : 'Click or Drag & Drop to Upload'}
                      </p>
                      <p className="text-sm text-slate-500 mt-2">Maximum size: 1GB</p>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-sm font-medium flex items-center gap-2">
                          <Lock className="w-4 h-4" /> Password (Optional)
                        </label>
                        <input 
                          type="password" 
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Set a password"
                          className="w-full bg-glass-black border border-glass-border rounded-xl px-4 py-2 focus:outline-none focus:border-brand-primary"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium flex items-center gap-2">
                          <Clock className="w-4 h-4" /> Expiry Duration
                        </label>
                        <div className="w-full bg-glass-black border border-glass-border rounded-xl px-4 py-2 text-slate-400 flex items-center">
                          Fixed to 10 Minutes
                        </div>
                      </div>
                    </div>

                    <button 
                      disabled={!file}
                      onClick={startUpload}
                      className="w-full liquid-button py-4 text-lg disabled:opacity-50"
                    >
                      Securely Upload File
                    </button>
                  </div>
                )}

                {uploadStatus === 'uploading' && (
                  <div className="text-center py-12">
                    <div className="relative w-32 h-32 mx-auto mb-8">
                      <svg className="w-full h-full transform -rotate-90">
                        <circle 
                          cx="64" cy="64" r="60" stroke="currentColor" strokeWidth="8" fill="transparent"
                          className="text-glass-white"
                        />
                        <circle 
                          cx="64" cy="64" r="60" stroke="currentColor" strokeWidth="8" fill="transparent"
                          strokeDasharray={377}
                          strokeDashoffset={377 - (377 * progress) / 100}
                          className="text-brand-primary transition-all duration-300"
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center font-bold text-2xl">
                        {progress}%
                      </div>
                    </div>
                    <p className="text-xl">Uploading {file?.name}...</p>
                    <p className="text-slate-400 mt-2">Scanning for viruses in real-time</p>
                  </div>
                )}

                {uploadStatus === 'success' && shareResult && (
                  <div className="space-y-8 animate-in fade-in zoom-in duration-500">
                    <div className="flex items-center justify-center gap-4 text-emerald-400 mb-2">
                      <div className="w-12 h-12 bg-emerald-400/20 rounded-full flex items-center justify-center">
                        <Check />
                      </div>
                      <h3 className="text-2xl font-bold">File Ready to Share</h3>
                    </div>

                    {timeLeft !== null && (
                      <div className="text-center mb-8">
                        <p className="text-slate-400 text-sm flex items-center justify-center gap-2 mb-2">
                          <Clock className="w-4 h-4 text-rose-500" /> Auto-deletes in
                        </p>
                        <div className="text-4xl font-mono text-rose-500 font-bold bg-rose-500/10 py-2 px-6 rounded-xl inline-block border border-rose-500/20">
                          {formatTime(timeLeft)}
                        </div>
                      </div>
                    )}

                    <div className="text-center mb-8">
                      <p className="text-slate-400 mb-2">Your 6-Digit Share Code</p>
                      <div className="text-6xl font-extrabold tracking-widest text-brand-primary bg-glass-black py-4 rounded-2xl border border-brand-primary/30 inline-block px-12">
                        {shareResult.token}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="flex gap-2">
                        <input 
                          readOnly 
                          value={shareResult.url} 
                          className="flex-1 bg-glass-black border border-glass-border rounded-xl px-4 py-3 text-brand-primary font-mono text-sm"
                        />
                        <button 
                          onClick={copyToClipboard}
                          className="bg-glass-white hover:bg-glass-border p-3 rounded-xl transition-colors text-black"
                          title="Copy Link"
                        >
                          <Copy className="w-5 h-5" />
                        </button>
                      </div>
                      
                      <div className="flex items-center justify-between glass-card p-6">
                        <div>
                          <h4 className="font-bold mb-1 flex items-center gap-2">
                            <ShieldCheck className="text-emerald-400" /> Security Verified
                          </h4>
                          <p className="text-sm text-slate-400">Scan QR to receive directly.</p>
                        </div>
                        <div className="bg-white p-2 rounded-xl flex-shrink-0 border-4 border-white">
                          <img 
                            src={`${API_BASE_URL}/files/qrcodes/${shareResult.token}.png`} 
                            alt="QR Code" 
                            className="w-24 h-24 object-contain"
                            onError={(e) => {
                              // Fallback if the backend static route for qrcodes isn't exposed properly
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <button 
                      onClick={() => {
                        setUploadStatus('idle');
                        setFile(null);
                        setProgress(0);
                        setTimeLeft(null);
                        setPassword('');
                      }}
                      className="w-full bg-glass-white/10 hover:bg-glass-white/20 py-4 rounded-xl font-medium transition-all"
                    >
                      Upload Another File
                    </button>
                  </div>
                )}
                {uploadStatus === 'error' && (
                  <div className="text-center py-12 space-y-6">
                    <div className="w-16 h-16 bg-rose-500/20 rounded-full flex items-center justify-center mx-auto text-rose-500">
                      <X className="w-8 h-8" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold text-rose-500">Upload Failed</h3>
                      <p className="text-slate-400 mt-2">{errorMessage}</p>
                    </div>
                    <button 
                      onClick={() => setUploadStatus('idle')}
                      className="liquid-button bg-rose-500 hover:shadow-rose-500/50"
                    >
                      Try Again
                    </button>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="receive"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="py-12"
              >
                <div className="max-w-md mx-auto text-center space-y-8">
                  <div className="w-20 h-20 bg-brand-secondary/20 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Download className="w-10 h-10 text-brand-secondary" />
                  </div>
                  <h3 className="text-3xl font-bold mb-2">Receive File</h3>
                  <p className="text-slate-400 mb-8">Enter the 6-digit code to download the file.</p>
                  
                  <div className="space-y-6">
                    <input
                      type="text"
                      maxLength={6}
                      value={receiveCode}
                      onChange={(e) => setReceiveCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="000000"
                      className="w-full text-center text-5xl tracking-[0.5em] font-mono bg-black/50 border-2 border-glass-border rounded-2xl py-6 focus:outline-none focus:border-brand-secondary placeholder-slate-700 text-brand-secondary transition-colors"
                    />
                    <button
                      onClick={handleReceive}
                      disabled={receiveCode.length !== 6}
                      className="w-full liquid-button bg-brand-secondary py-4 text-lg disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{ background: receiveCode.length === 6 ? 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)' : '' }}
                    >
                      Retrieve File
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
};

export default FileUpload;

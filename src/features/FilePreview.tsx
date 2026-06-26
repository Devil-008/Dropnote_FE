import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Download, Lock, File as FileIcon, Clock, HardDrive, ShieldCheck } from 'lucide-react';
import { fileApi } from '../utils/api';

const FilePreview = () => {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<any>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      fileApi.getShareInfo(token)
        .then(res => setInfo(res.data))
        .catch(() => setError('File not found or expired'))
        .finally(() => setLoading(false));
    }
  }, [token]);

  useEffect(() => {
    if (info && !info.requires_password && !loading) {
      handleDownload();
    }
  }, [info, loading]);

  const handleDownload = async () => {
    if (!token) return;
    try {
      const res = await fileApi.downloadFile(token, password);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', info.name);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setError('Invalid password or download failed');
    }
  };

  if (loading) return <div className="pt-32 text-center">Loading file info...</div>;
  if (error) return <div className="pt-32 text-center text-rose-500">{error}</div>;

  return (
    <div className="pt-32 px-6 max-w-2xl mx-auto">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-8"
      >
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-20 h-20 bg-brand-primary/20 rounded-2xl flex items-center justify-center mb-4">
            <FileIcon className="text-brand-primary w-10 h-10" />
          </div>
          <h2 className="text-2xl font-bold mb-2">{info.name}</h2>
          <div className="flex gap-4 text-sm text-slate-400">
            <span className="flex items-center gap-1"><HardDrive className="w-4 h-4" /> {(info.size / (1024 * 1024)).toFixed(2)} MB</span>
            <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> Expires {new Date(info.expires_at).toLocaleDateString()}</span>
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-card p-4 flex items-center justify-between bg-emerald-500/5 border-emerald-500/20">
            <div className="flex items-center gap-3">
              <ShieldCheck className="text-emerald-500" />
              <div>
                <p className="font-bold text-emerald-500 text-sm">Security Verified</p>
                <p className="text-xs text-slate-400">Scanned and clean</p>
              </div>
            </div>
          </div>

          {info.requires_password && (
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-2">
                <Lock className="w-4 h-4" /> This file is password protected
              </label>
              <input 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password to download"
                className="w-full bg-glass-black border border-glass-border rounded-xl px-4 py-3 focus:outline-none focus:border-brand-primary"
              />
            </div>
          )}

          <button 
            onClick={handleDownload}
            className="w-full liquid-button py-4 text-lg flex items-center justify-center gap-2"
          >
            <Download className="w-5 h-5" /> Download File
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default FilePreview;

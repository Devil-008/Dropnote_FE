import axios from 'axios';

export const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'https://api.dropnote.tech/api';

const api = axios.create({
  baseURL: API_BASE_URL,
});

export const fileApi = {
  initUpload: (data: { name: string; size: number; mime: string }) => 
    api.post('/files/upload/init', data),
    
  uploadChunk: (fileId: string, index: number, chunk: Blob, onProgress: (progress: number) => void) => 
    api.post(`/files/upload/chunk/${fileId}?index=${index}`, chunk, {
      headers: { 'Content-Type': 'application/octet-stream' },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          onProgress(progressEvent.loaded / progressEvent.total);
        }
      }
    }),
    
  finalizeUpload: (fileId: string, data: { total_chunks: number; password?: string; expires_in?: number; max_downloads?: number }) => 
    api.post(`/files/upload/finalize/${fileId}`, data),
    
  getShareInfo: (token: string) => 
    api.get(`/files/info/${token}`),
    
  downloadFile: (token: string, password?: string) => 
    api.post(`/files/download/${token}`, { password }, { responseType: 'blob' }),
};

export const noteApi = {
  createNote: () => 
    api.post('/notes/'),
  
  getNote: (token: string) =>
    api.get(`/notes/${token}`),

  deleteNote: (token: string) =>
    api.delete(`/notes/${token}`),
};

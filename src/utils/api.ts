import axios from 'axios';

export const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'https://api.dropnote.tech/api';

const api = axios.create({
  baseURL: API_BASE_URL,
});

const ADMIN_TOKEN_KEY = 'dropnote_admin_token';

export function getAdminToken(): string | null {
  return sessionStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
  if (token) {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

function adminHeaders() {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const fileApi = {
  initUpload: (data: { name: string; size: number; mime: string }) =>
    api.post('/files/upload/init', data),

  uploadChunk: (
    fileId: string,
    index: number,
    chunk: Blob,
    onLoadedBytes: (loadedBytes: number) => void
  ) =>
    api.post(`/files/upload/chunk/${fileId}?index=${index}`, chunk, {
      headers: { 'Content-Type': 'application/octet-stream' },
      onUploadProgress: (progressEvent) => {
        onLoadedBytes(progressEvent.loaded);
      },
    }),

  finalizeUpload: (
    fileId: string,
    data: {
      total_chunks: number;
      password?: string;
      expires_in?: number;
      max_downloads?: number;
      is_e2ee?: boolean;
    }
  ) => api.post(`/files/upload/finalize/${fileId}`, data),

  finalizeBundle: (data: {
    items: { file_id: string; total_chunks: number }[];
    password?: string;
    expires_in?: number;
    max_downloads?: number;
    is_e2ee?: boolean;
  }) => api.post('/files/upload/finalize-bundle', data),

  getShareInfo: (token: string) => api.get(`/files/info/${token}`),

  downloadFile: (
    token: string,
    password?: string,
    onDownloadProgress?: (loadedBytes: number, totalBytes?: number) => void,
    fileIndex?: number
  ) =>
    api.post(
      `/files/download/${token}`,
      fileIndex !== undefined ? { password, file_index: fileIndex } : { password },
      {
        responseType: 'blob',
        onDownloadProgress: (progressEvent) => {
          onDownloadProgress?.(progressEvent.loaded, progressEvent.total);
        },
      }
    ),

  getR2Config: () => api.get('/files/r2/config'),

  initR2Upload: (data: { name: string; size: number; mime?: string; is_e2ee?: boolean }) =>
    api.post('/files/r2/init', data),

  signR2Parts: (data: { object_key: string; upload_id: string; part_numbers: number[] }) =>
    api.post('/files/r2/sign-parts', data),

  completeR2Upload: (data: {
    object_key: string;
    upload_id: string;
    parts: { part_number: number; etag: string }[];
    name: string;
    size: number;
    mime?: string;
    password?: string;
    expires_in?: number;
    max_downloads?: number;
    is_e2ee?: boolean;
  }) => api.post('/files/r2/complete', data),

  abortR2Upload: (data: { object_key: string; upload_id: string }) =>
    api.post('/files/r2/abort', data),

  requestR2DownloadUrl: (token: string, password?: string) =>
    api.post(`/files/download/${token}`, { password }),

  confirmR2Downloaded: (token: string) =>
    api.post(`/files/r2/download-complete/${token}`),
};

export const noteApi = {
  createNote: (password?: string) =>
    api.post('/notes/', password ? { password } : {}),

  getNote: (token: string, accessToken?: string) =>
    api.get(`/notes/${token}`, {
      headers: accessToken ? { 'X-Note-Access': accessToken } : undefined,
    }),

  unlockNote: (token: string, password: string) =>
    api.post(`/notes/${token}/unlock`, { password }),

  deleteNote: (token: string, accessToken?: string) =>
    api.delete(`/notes/${token}`, {
      headers: accessToken ? { 'X-Note-Access': accessToken } : undefined,
    }),
};

export const boardApi = {
  createBoard: (password?: string) =>
    api.post('/boards/', password ? { password } : {}),

  getBoard: (token: string, accessToken?: string) =>
    api.get(`/boards/${token}`, {
      headers: accessToken ? { 'X-Board-Access': accessToken } : undefined,
    }),

  unlockBoard: (token: string, password: string) =>
    api.post(`/boards/${token}/unlock`, { password }),

  deleteBoard: (token: string, accessToken?: string) =>
    api.delete(`/boards/${token}`, {
      headers: accessToken ? { 'X-Board-Access': accessToken } : undefined,
    }),
};

export const screenApi = {
  getIceServers: () => api.get('/health/ice'),
};

export const healthApi = {
  trackVisit: (visitor_id: string, path: string) =>
    api.post('/health/visit', { visitor_id, path }),
};

export const adminApi = {
  login: (email: string, password: string) =>
    api.post('/admin/auth', { email, password }),

  getDashboard: () =>
    api.get('/admin/dashboard', { headers: adminHeaders() }),

  getShares: (search = '') =>
    api.get('/admin/shares', { params: { search }, headers: adminHeaders() }),

  deleteShare: (shareId: string) =>
    api.delete(`/admin/shares/${shareId}`, { headers: adminHeaders() }),

  getNotes: (search = '') =>
    api.get('/admin/notes', { params: { search }, headers: adminHeaders() }),

  deleteNote: (token: string) =>
    api.delete(`/admin/notes/${token}`, { headers: adminHeaders() }),

  getScreens: (search = '') =>
    api.get('/admin/screens', { params: { search }, headers: adminHeaders() }),

  stopScreen: (token: string) =>
    api.delete(`/admin/screens/${token}`, { headers: adminHeaders() }),

  cleanStorage: (mode: 'expired' | 'orphans' | 'all' | 'r2_orphans' | 'r2_all') =>
    api.post('/admin/storage/clean', { mode }, { headers: adminHeaders() }),

  getLogs: () =>
    api.get('/admin/logs', { headers: adminHeaders() }),
};

import { create } from 'zustand';

interface FileState {
  isUploading: boolean;
  uploadProgress: number;
  files: any[];
  setUploading: (status: boolean) => void;
  setProgress: (progress: number) => void;
  setFiles: (files: any[]) => void;
}

export const useFileStore = create<FileState>((set) => ({
  isUploading: false,
  uploadProgress: 0,
  files: [],
  setUploading: (status) => set({ isUploading: status }),
  setProgress: (progress) => set({ uploadProgress: progress }),
  setFiles: (files) => set({ files }),
}));

import { create } from 'zustand';

interface ExitModalState {
  isOpen: boolean;
  workspaceName: string;
  openExitPrompt: (workspaceName: string) => void;
  closeExitPrompt: () => void;
}

export function getWorkspaceLabel(pathname: string): string | null {
  if (pathname.startsWith('/share') || pathname.startsWith('/s/')) {
    return 'File Sharing';
  }
  if (pathname.startsWith('/notes')) {
    return 'Live Notes';
  }
  if (pathname.startsWith('/screen')) {
    return 'Screen Share';
  }
  return null;
}

export const useExitModalStore = create<ExitModalState>((set) => ({
  isOpen: false,
  workspaceName: '',
  openExitPrompt: (workspaceName) => set({ isOpen: true, workspaceName }),
  closeExitPrompt: () => set({ isOpen: false, workspaceName: '' }),
}));

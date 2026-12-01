import { create } from 'zustand';

export interface ConfirmModalOptions {
  title: string;
  subtitle?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  icon?: 'exit' | 'delete' | 'warning';
  onConfirm: () => void | Promise<void>;
}

interface ConfirmModalState {
  isOpen: boolean;
  options: ConfirmModalOptions | null;
  openConfirm: (options: ConfirmModalOptions) => void;
  closeConfirm: () => void;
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

export const useConfirmModalStore = create<ConfirmModalState>((set) => ({
  isOpen: false,
  options: null,
  openConfirm: (options) => set({ isOpen: true, options }),
  closeConfirm: () => set({ isOpen: false, options: null }),
}));

export function openWorkspaceExitConfirm(
  workspaceName: string,
  onConfirmExit: () => void
) {
  useConfirmModalStore.getState().openConfirm({
    title: `Exit ${workspaceName}?`,
    subtitle: 'Confirm navigation to Home',
    message: `You are currently inside ${workspaceName}. Leaving now will close your active workspace view and return to the Home page.`,
    confirmLabel: 'Exit to Home',
    cancelLabel: 'Stay Here',
    variant: 'primary',
    icon: 'exit',
    onConfirm: onConfirmExit,
  });
}

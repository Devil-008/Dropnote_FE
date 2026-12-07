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

export interface ActiveConnectionInfo {
  featureName: string;
  routePrefix: string;
  roomCode?: string;
  details: string;
}

interface ConfirmModalState {
  isOpen: boolean;
  options: ConfirmModalOptions | null;
  activeConnection: ActiveConnectionInfo | null;
  openConfirm: (options: ConfirmModalOptions) => void;
  closeConfirm: () => void;
  setActiveConnection: (info: ActiveConnectionInfo | null) => void;
  clearActiveConnection: (routePrefix?: string) => void;
}

export function getWorkspaceLabel(pathname: string): string | null {
  if (pathname.startsWith('/share') || pathname.startsWith('/s/')) {
    return 'File Sharing';
  }
  if (pathname.startsWith('/notes')) {
    return 'Live Notes';
  }
  if (pathname.startsWith('/board')) {
    return 'Whiteboard';
  }
  if (pathname.startsWith('/screen')) {
    return 'Screen Share';
  }
  if (pathname.startsWith('/remote')) {
    return 'Remote PC';
  }
  return null;
}

export const useConfirmModalStore = create<ConfirmModalState>((set) => ({
  isOpen: false,
  options: null,
  activeConnection: null,
  openConfirm: (options) => set({ isOpen: true, options }),
  closeConfirm: () => set({ isOpen: false, options: null }),
  setActiveConnection: (info) => set({ activeConnection: info }),
  clearActiveConnection: (routePrefix) =>
    set((state) => {
      if (!routePrefix || state.activeConnection?.routePrefix === routePrefix) {
        return { activeConnection: null };
      }
      return state;
    }),
}));

export function openConnectionSwitchConfirm(
  activeConnection: ActiveConnectionInfo,
  targetLabel: string,
  onConfirmSwitch: () => void
) {
  useConfirmModalStore.getState().openConfirm({
    title: `Switch to ${targetLabel}?`,
    subtitle: activeConnection.roomCode
      ? `Active ${activeConnection.featureName} (#${activeConnection.roomCode})`
      : `Active ${activeConnection.featureName}`,
    message: `${activeConnection.details} Switching now will disconnect your active session.`,
    confirmLabel: 'Disconnect & Switch',
    cancelLabel: 'Stay Connected',
    variant: 'danger',
    icon: 'warning',
    onConfirm: () => {
      useConfirmModalStore.getState().setActiveConnection(null);
      onConfirmSwitch();
    },
  });
}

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

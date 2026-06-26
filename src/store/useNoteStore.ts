import { create } from 'zustand';

interface NoteState {
  content: string;
  usersOnline: number;
  isSaving: boolean;
  setContent: (content: string) => void;
  setUsersOnline: (count: number) => void;
  setSaving: (status: boolean) => void;
}

export const useNoteStore = create<NoteState>((set) => ({
  content: '',
  usersOnline: 0,
  isSaving: false,
  setContent: (content) => set({ content }),
  setUsersOnline: (count) => set({ usersOnline: count }),
  setSaving: (status) => set({ isSaving: status }),
}));

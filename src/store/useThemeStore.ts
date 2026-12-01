import { create } from 'zustand';

export type ThemeId =
  | 'tron-lavender'
  | 'midnight-indigo'
  | 'emerald-cyber'
  | 'sunset-amber'
  | 'arctic-frost';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  isDark: boolean;
  swatches: [string, string, string];
}

export const THEMES: ThemeDefinition[] = [
  {
    id: 'tron-lavender',
    name: 'Tron Lavender',
    tagline: 'Soft pastel glass & crisp ink',
    isDark: false,
    swatches: ['#d9d5ff', '#6366f1', '#10b981'],
  },
  {
    id: 'arctic-frost',
    name: 'Arctic Frost',
    tagline: 'Airy ice white & sky blue',
    isDark: false,
    swatches: ['#e0f2fe', '#0284c7', '#06b6d4'],
  },
  {
    id: 'midnight-indigo',
    name: 'Midnight Indigo',
    tagline: 'Obsidian dark & neon violet',
    isDark: true,
    swatches: ['#090d1a', '#6366f1', '#ec4899'],
  },
  {
    id: 'emerald-cyber',
    name: 'Emerald Cyber',
    tagline: 'Deep charcoal & mint teal',
    isDark: true,
    swatches: ['#061210', '#10b981', '#06b6d4'],
  },
  {
    id: 'sunset-amber',
    name: 'Sunset Amber',
    tagline: 'Warm espresso & rose gold',
    isDark: true,
    swatches: ['#140a0e', '#f59e0b', '#f43f5e'],
  },
];

const STORAGE_KEY = 'dropnote-theme';
export const DEFAULT_THEME: ThemeId = 'tron-lavender';

function getInitialTheme(): ThemeId {
  if (typeof window === 'undefined') return DEFAULT_THEME;
  const saved = window.localStorage.getItem(STORAGE_KEY) as ThemeId | null;
  if (saved && THEMES.some((t) => t.id === saved)) {
    return saved;
  }
  return DEFAULT_THEME;
}

export function applyThemeToDom(themeId: ThemeId) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', themeId);
  const def = THEMES.find((t) => t.id === themeId);
  if (def?.isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

interface ThemeState {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  initTheme: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: getInitialTheme(),
  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, theme);
    }
    applyThemeToDom(theme);
    set({ theme });
  },
  initTheme: () => {
    applyThemeToDom(get().theme);
  },
}));

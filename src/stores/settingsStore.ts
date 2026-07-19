import { create } from 'zustand';
import type { Settings, ThemeName } from '../types';
import { loadSettings, saveSettings } from '../services/storage';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'forge-dark',
  fontSize: 13,
  fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Consolas, monospace",
  tabSize: 2,
  wordWrap: false,
  minimap: true,
  autoSave: false,
  autoRefreshPreview: false,
  formatOnSave: false,
  assistant: { baseUrl: '', apiKey: '', model: 'claude-opus-4-8' },
};

interface SettingsStore {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  updateAssistant: (patch: Partial<Settings['assistant']>) => void;
  reset: () => void;
}

function initial(): Settings {
  const stored = loadSettings();
  if (!stored) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    assistant: { ...DEFAULT_SETTINGS.assistant, ...(stored.assistant ?? {}) },
  };
}

export const useSettings = create<SettingsStore>((set, get) => ({
  settings: initial(),
  update: (patch) => {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    saveSettings(settings);
    applyTheme(settings.theme);
  },
  updateAssistant: (patch) => {
    const settings = {
      ...get().settings,
      assistant: { ...get().settings.assistant, ...patch },
    };
    set({ settings });
    saveSettings(settings);
  },
  reset: () => {
    set({ settings: DEFAULT_SETTINGS });
    saveSettings(DEFAULT_SETTINGS);
    applyTheme(DEFAULT_SETTINGS.theme);
  },
}));

export function applyTheme(theme: ThemeName): void {
  document.documentElement.dataset.theme = theme;
}

export const MONACO_THEME_BY_APP_THEME: Record<ThemeName, string> = {
  'forge-dark': 'forge-dark',
  midnight: 'forge-midnight',
  light: 'forge-light',
};

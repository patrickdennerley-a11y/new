import { create } from 'zustand';
import type { ToastItem } from '../types';
import { makeId } from '../services/vfs';

export type ActivityView = 'explorer' | 'search' | 'scm' | 'extensions';
export type PanelTab = 'terminal' | 'problems' | 'output' | 'debug';

export interface ContextMenuItem {
  label?: string;
  icon?: string;
  danger?: boolean;
  separator?: boolean;
  disabled?: boolean;
  action?: () => void;
}

interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

interface PromptRequest {
  title: string;
  message?: string;
  placeholder?: string;
  initialValue?: string;
  selectRange?: [number, number];
  validate?: (value: string) => string | null;
  resolve: (value: string | null) => void;
}

interface UiStore {
  activityView: ActivityView;
  sidebarVisible: boolean;
  sidebarWidth: number;
  panelVisible: boolean;
  panelHeight: number;
  activePanelTab: PanelTab;
  assistantVisible: boolean;
  assistantWidth: number;

  quickOpenVisible: boolean;
  commandPaletteVisible: boolean;
  goToLineVisible: boolean;
  shortcutsVisible: boolean;

  toasts: ToastItem[];
  contextMenu: { x: number; y: number; items: ContextMenuItem[] } | null;
  confirmRequest: ConfirmRequest | null;
  promptRequest: PromptRequest | null;

  setActivityView: (view: ActivityView) => void;
  toggleSidebar: () => void;
  setSidebarWidth: (w: number) => void;
  setPanelVisible: (v: boolean) => void;
  togglePanel: () => void;
  setPanelHeight: (h: number) => void;
  setActivePanelTab: (tab: PanelTab) => void;
  showPanelTab: (tab: PanelTab) => void;
  toggleAssistant: () => void;
  setAssistantWidth: (w: number) => void;

  setQuickOpen: (v: boolean) => void;
  setCommandPalette: (v: boolean) => void;
  setGoToLine: (v: boolean) => void;
  setShortcuts: (v: boolean) => void;
  closeAllOverlays: () => void;

  toast: (kind: ToastItem['kind'], message: string) => void;
  dismissToast: (id: string) => void;
  openContextMenu: (x: number, y: number, items: ContextMenuItem[]) => void;
  closeContextMenu: () => void;

  confirm: (opts: Omit<ConfirmRequest, 'resolve'>) => Promise<boolean>;
  resolveConfirm: (ok: boolean) => void;
  prompt: (opts: Omit<PromptRequest, 'resolve'>) => Promise<string | null>;
  resolvePrompt: (value: string | null) => void;
}

export const useUi = create<UiStore>((set, get) => ({
  activityView: 'explorer',
  sidebarVisible: true,
  sidebarWidth: 250,
  panelVisible: true,
  panelHeight: 220,
  activePanelTab: 'terminal',
  assistantVisible: true,
  assistantWidth: 330,

  quickOpenVisible: false,
  commandPaletteVisible: false,
  goToLineVisible: false,
  shortcutsVisible: false,

  toasts: [],
  contextMenu: null,
  confirmRequest: null,
  promptRequest: null,

  setActivityView: (view) => {
    if (get().activityView === view && get().sidebarVisible) {
      set({ sidebarVisible: false });
    } else {
      set({ activityView: view, sidebarVisible: true });
    }
  },
  toggleSidebar: () => set((s) => ({ sidebarVisible: !s.sidebarVisible })),
  setSidebarWidth: (w) => set({ sidebarWidth: Math.min(Math.max(w, 160), 600) }),
  setPanelVisible: (v) => set({ panelVisible: v }),
  togglePanel: () => set((s) => ({ panelVisible: !s.panelVisible })),
  setPanelHeight: (h) => set({ panelHeight: Math.min(Math.max(h, 80), window.innerHeight - 200) }),
  setActivePanelTab: (tab) => set({ activePanelTab: tab }),
  showPanelTab: (tab) => set({ activePanelTab: tab, panelVisible: true }),
  toggleAssistant: () => set((s) => ({ assistantVisible: !s.assistantVisible })),
  setAssistantWidth: (w) => set({ assistantWidth: Math.min(Math.max(w, 240), 640) }),

  setQuickOpen: (v) => set({ quickOpenVisible: v, commandPaletteVisible: false, goToLineVisible: false }),
  setCommandPalette: (v) => set({ commandPaletteVisible: v, quickOpenVisible: false, goToLineVisible: false }),
  setGoToLine: (v) => set({ goToLineVisible: v, quickOpenVisible: false, commandPaletteVisible: false }),
  setShortcuts: (v) => set({ shortcutsVisible: v }),
  closeAllOverlays: () =>
    set({
      quickOpenVisible: false,
      commandPaletteVisible: false,
      goToLineVisible: false,
      shortcutsVisible: false,
      contextMenu: null,
    }),

  toast: (kind, message) => {
    const id = makeId('t');
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, kind, message }] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, kind === 'error' ? 7000 : 4000);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  openContextMenu: (x, y, items) => set({ contextMenu: { x, y, items } }),
  closeContextMenu: () => set({ contextMenu: null }),

  confirm: (opts) =>
    new Promise<boolean>((resolve) => {
      set({ confirmRequest: { ...opts, resolve } });
    }),
  resolveConfirm: (ok) => {
    const req = get().confirmRequest;
    set({ confirmRequest: null });
    req?.resolve(ok);
  },
  prompt: (opts) =>
    new Promise<string | null>((resolve) => {
      set({ promptRequest: { ...opts, resolve } });
    }),
  resolvePrompt: (value) => {
    const req = get().promptRequest;
    set({ promptRequest: null });
    req?.resolve(value);
  },
}));

export const toast = (kind: ToastItem['kind'], message: string) =>
  useUi.getState().toast(kind, message);
export const confirmDialog = (opts: { title: string; message: string; confirmLabel?: string; danger?: boolean }) =>
  useUi.getState().confirm(opts);
export const promptDialog = (opts: {
  title: string;
  message?: string;
  placeholder?: string;
  initialValue?: string;
  selectRange?: [number, number];
  validate?: (value: string) => string | null;
}) => useUi.getState().prompt(opts);

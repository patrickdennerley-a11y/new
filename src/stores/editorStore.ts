import { create } from 'zustand';
import type { DiffPayload, EditorGroup, NodeId, SplitDirection, Tab, TabKind } from '../types';
import { makeId } from '../services/vfs';

export interface PendingReveal {
  fileId: NodeId;
  line: number;
  column: number;
}

interface EditorStore {
  groups: EditorGroup[];
  layout: SplitDirection;
  activeGroupId: string;
  /** Unsaved buffer contents, fileId -> text. Entry exists only while file is open. */
  buffers: Record<NodeId, string>;
  /** Manual language override per file. */
  languageOverrides: Record<NodeId, string>;
  recentlyClosed: NodeId[];
  /** One-shot request to move the cursor after opening a file. */
  pendingReveal: PendingReveal | null;
  /** Live cursor position of the focused editor (status bar display). */
  cursor: { line: number; column: number };

  setActiveGroup: (groupId: string) => void;
  openTab: (kind: TabKind, opts?: { fileId?: NodeId; diff?: DiffPayload; groupId?: string }) => void;
  activateTab: (groupId: string, tabId: string) => void;
  closeTab: (groupId: string, tabId: string) => void;
  closeTabsForFiles: (fileIds: NodeId[]) => void;
  reopenClosedTab: () => NodeId | null;
  splitEditor: (direction: SplitDirection) => void;
  moveActiveTabToOtherGroup: () => void;

  setBuffer: (fileId: NodeId, content: string) => void;
  clearBuffer: (fileId: NodeId) => void;
  setBuffers: (buffers: Record<NodeId, string>) => void;
  setLanguageOverride: (fileId: NodeId, language: string | null) => void;
  setPendingReveal: (reveal: PendingReveal | null) => void;
  setCursor: (line: number, column: number) => void;
  resetForProject: () => void;
}

function makeGroup(): EditorGroup {
  return { id: makeId('g'), tabs: [], activeTabId: null };
}

const initialGroup = makeGroup();

export const useEditor = create<EditorStore>((set, get) => ({
  groups: [initialGroup],
  layout: 'row',
  activeGroupId: initialGroup.id,
  buffers: {},
  languageOverrides: {},
  recentlyClosed: [],
  pendingReveal: null,
  cursor: { line: 1, column: 1 },

  setActiveGroup: (groupId) => set({ activeGroupId: groupId }),

  openTab: (kind, opts = {}) => {
    const state = get();
    const groupId = opts.groupId ?? state.activeGroupId;
    const groups = state.groups.map((g) => ({ ...g, tabs: [...g.tabs] }));
    const group = groups.find((g) => g.id === groupId) ?? groups[0];

    // Reuse an existing tab in the target group when possible.
    let existing: Tab | undefined;
    if (kind === 'file' && opts.fileId) {
      existing = group.tabs.find((t) => t.kind === 'file' && t.fileId === opts.fileId);
    } else if (kind !== 'file' && kind !== 'diff') {
      existing = group.tabs.find((t) => t.kind === kind);
    } else if (kind === 'diff' && opts.diff) {
      existing = group.tabs.find((t) => t.kind === 'diff' && t.diff?.path === opts.diff?.path);
    }
    if (existing) {
      if (kind === 'diff' && opts.diff) existing.diff = opts.diff; // refresh contents
      group.activeTabId = existing.id;
      set({ groups, activeGroupId: group.id });
      return;
    }
    const tab: Tab = { id: makeId('tab'), kind, fileId: opts.fileId, diff: opts.diff };
    group.tabs.push(tab);
    group.activeTabId = tab.id;
    set({ groups, activeGroupId: group.id });
  },

  activateTab: (groupId, tabId) =>
    set((s) => ({
      activeGroupId: groupId,
      groups: s.groups.map((g) => (g.id === groupId ? { ...g, activeTabId: tabId } : g)),
    })),

  closeTab: (groupId, tabId) => {
    const state = get();
    let groups = state.groups.map((g) => ({ ...g, tabs: [...g.tabs] }));
    const group = groups.find((g) => g.id === groupId);
    if (!group) return;
    const idx = group.tabs.findIndex((t) => t.id === tabId);
    if (idx < 0) return;
    const [closed] = group.tabs.splice(idx, 1);
    if (group.activeTabId === tabId) {
      const next = group.tabs[Math.min(idx, group.tabs.length - 1)];
      group.activeTabId = next ? next.id : null;
    }
    let recentlyClosed = state.recentlyClosed;
    if (closed.kind === 'file' && closed.fileId) {
      const stillOpen = groups.some((g) => g.tabs.some((t) => t.fileId === closed.fileId));
      if (!stillOpen) {
        recentlyClosed = [...recentlyClosed.slice(-19), closed.fileId];
      }
    }
    // Collapse an empty second group.
    let activeGroupId = state.activeGroupId;
    if (groups.length > 1 && group.tabs.length === 0) {
      groups = groups.filter((g) => g.id !== group.id);
      if (activeGroupId === group.id) activeGroupId = groups[0].id;
    }
    // Drop buffers for files no longer open anywhere.
    const buffers = { ...state.buffers };
    if (closed.kind === 'file' && closed.fileId) {
      const stillOpen = groups.some((g) => g.tabs.some((t) => t.fileId === closed.fileId));
      if (!stillOpen) delete buffers[closed.fileId];
    }
    set({ groups, activeGroupId, recentlyClosed, buffers });
  },

  closeTabsForFiles: (fileIds) => {
    const idSet = new Set(fileIds);
    const state = get();
    let groups = state.groups.map((g) => {
      const tabs = g.tabs.filter((t) => !(t.kind === 'file' && t.fileId && idSet.has(t.fileId)));
      const activeTabId = tabs.some((t) => t.id === g.activeTabId)
        ? g.activeTabId
        : (tabs[tabs.length - 1]?.id ?? null);
      return { ...g, tabs, activeTabId };
    });
    let activeGroupId = state.activeGroupId;
    if (groups.length > 1) {
      const nonEmpty = groups.filter((g) => g.tabs.length > 0);
      if (nonEmpty.length > 0 && nonEmpty.length < groups.length) {
        groups = nonEmpty;
        if (!groups.some((g) => g.id === activeGroupId)) activeGroupId = groups[0].id;
      }
    }
    const buffers = { ...state.buffers };
    for (const id of fileIds) delete buffers[id];
    set({ groups, activeGroupId, buffers });
  },

  reopenClosedTab: () => {
    const state = get();
    const recentlyClosed = [...state.recentlyClosed];
    const fileId = recentlyClosed.pop();
    if (!fileId) return null;
    set({ recentlyClosed });
    return fileId;
  },

  splitEditor: (direction) => {
    const state = get();
    if (state.groups.length >= 2) {
      set({ layout: direction });
      return;
    }
    const source = state.groups.find((g) => g.id === state.activeGroupId) ?? state.groups[0];
    const activeTab = source.tabs.find((t) => t.id === source.activeTabId);
    const newGroup = makeGroup();
    if (activeTab && activeTab.kind === 'file' && activeTab.fileId) {
      const copy: Tab = { id: makeId('tab'), kind: 'file', fileId: activeTab.fileId };
      newGroup.tabs.push(copy);
      newGroup.activeTabId = copy.id;
    }
    set({
      groups: [...state.groups, newGroup],
      layout: direction,
      activeGroupId: newGroup.id,
    });
  },

  moveActiveTabToOtherGroup: () => {
    const state = get();
    if (state.groups.length < 2) return;
    const from = state.groups.find((g) => g.id === state.activeGroupId);
    const to = state.groups.find((g) => g.id !== state.activeGroupId);
    if (!from || !to || !from.activeTabId) return;
    const tab = from.tabs.find((t) => t.id === from.activeTabId);
    if (!tab) return;
    const groups = state.groups.map((g) => {
      if (g.id === from.id) {
        const tabs = g.tabs.filter((t) => t.id !== tab.id);
        return { ...g, tabs, activeTabId: tabs[tabs.length - 1]?.id ?? null };
      }
      if (g.id === to.id) {
        const dupe = tab.fileId ? g.tabs.find((t) => t.fileId === tab.fileId) : undefined;
        if (dupe) return { ...g, activeTabId: dupe.id };
        return { ...g, tabs: [...g.tabs, tab], activeTabId: tab.id };
      }
      return g;
    }).filter((g) => g.tabs.length > 0 || state.groups.length === 1);
    set({ groups, activeGroupId: to.id });
  },

  setBuffer: (fileId, content) =>
    set((s) => ({ buffers: { ...s.buffers, [fileId]: content } })),
  clearBuffer: (fileId) =>
    set((s) => {
      const buffers = { ...s.buffers };
      delete buffers[fileId];
      return { buffers };
    }),
  setBuffers: (buffers) => set({ buffers }),
  setLanguageOverride: (fileId, language) =>
    set((s) => {
      const languageOverrides = { ...s.languageOverrides };
      if (language === null) delete languageOverrides[fileId];
      else languageOverrides[fileId] = language;
      return { languageOverrides };
    }),
  setPendingReveal: (reveal) => set({ pendingReveal: reveal }),
  setCursor: (line, column) => set({ cursor: { line, column } }),
  resetForProject: () => {
    const g = makeGroup();
    set({
      groups: [g],
      activeGroupId: g.id,
      buffers: {},
      languageOverrides: {},
      recentlyClosed: [],
      pendingReveal: null,
    });
  },
}));

export function activeTabOf(groups: EditorGroup[], activeGroupId: string): Tab | null {
  const group = groups.find((g) => g.id === activeGroupId);
  if (!group) return null;
  return group.tabs.find((t) => t.id === group.activeTabId) ?? null;
}

/** The focused file id, if the active tab is a file. */
export function activeFileId(): NodeId | null {
  const s = useEditor.getState();
  const tab = activeTabOf(s.groups, s.activeGroupId);
  return tab?.kind === 'file' ? (tab.fileId ?? null) : null;
}

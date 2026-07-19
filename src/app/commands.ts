/**
 * Command registry + keyboard shortcuts. Every palette entry and keybinding
 * maps to a command here; menus reuse the same commands.
 */
import type { CommandDef } from '../types';
import { useUi } from '../stores/uiStore';
import { useEditor, activeTabOf } from '../stores/editorStore';
import { usePreview } from '../stores/previewStore';
import * as actions from './actions';
import { activeProject, useWorkspace } from '../stores/workspaceStore';
import { useSettings } from '../stores/settingsStore';

export const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Display helper: renders "Mod" as ⌘ on macOS, Ctrl elsewhere. */
export function formatShortcut(spec: string): string {
  return spec
    .replace(/Mod/g, isMac ? '⌘' : 'Ctrl')
    .replace(/Shift/g, isMac ? '⇧' : 'Shift')
    .replace(/Alt/g, isMac ? '⌥' : 'Alt')
    .replace(/(?<=[⌘⇧⌥])\+/g, isMac ? '' : '+');
}

/** Editor-scoped Monaco actions the shell needs to trigger. */
export interface EditorBridge {
  focusEditor: () => void;
  runEditorAction: (actionId: string) => void;
  formatDocument: () => Promise<void>;
  getSelectionText: () => string | null;
}

let editorBridge: EditorBridge | null = null;
export function registerEditorBridge(bridge: EditorBridge): void {
  editorBridge = bridge;
}
export function runEditorAction(actionId: string): void {
  editorBridge?.runEditorAction(actionId);
}
export function getEditorSelection(): string | null {
  return editorBridge?.getSelectionText() ?? null;
}
export async function formatActiveDocument(): Promise<void> {
  await editorBridge?.formatDocument();
}

interface CommandSpec extends Omit<CommandDef, 'shortcut'> {
  /** Keybinding spec like "Mod+S" (Mod = Cmd on macOS / Ctrl elsewhere). */
  key?: string;
}

function hasProject(): boolean {
  return activeProject() !== null;
}

export const COMMANDS: CommandSpec[] = [
  // --- File ---
  {
    id: 'file.newFile', title: 'New File', category: 'File', key: 'Mod+Alt+N',
    run: () => void actions.createFileInteractive(null), enabled: hasProject,
  },
  {
    id: 'file.newFolder', title: 'New Folder', category: 'File', key: 'Mod+Alt+Shift+N',
    run: () => void actions.createFolderInteractive(null), enabled: hasProject,
  },
  {
    id: 'file.save', title: 'Save', category: 'File', key: 'Mod+S',
    run: () => {
      const { formatOnSave } = useSettings.getState().settings;
      if (formatOnSave && editorBridge) {
        void editorBridge.formatDocument().finally(() => actions.saveFile());
      } else {
        actions.saveFile();
      }
    },
  },
  {
    id: 'file.saveAll', title: 'Save All', category: 'File', key: 'Mod+Alt+S',
    run: () => actions.saveAllFiles(),
  },
  {
    id: 'file.closeTab', title: 'Close Tab', category: 'File', key: 'Mod+W',
    run: () => {
      const s = useEditor.getState();
      const tab = activeTabOf(s.groups, s.activeGroupId);
      if (tab) s.closeTab(s.activeGroupId, tab.id);
    },
  },
  {
    id: 'file.reopenClosedTab', title: 'Reopen Closed Tab', category: 'File', key: 'Mod+Shift+T',
    run: () => {
      const fileId = useEditor.getState().reopenClosedTab();
      if (fileId) actions.openFile(fileId);
    },
  },
  {
    id: 'project.new', title: 'New Project (with example files)', category: 'Project',
    run: () => void actions.createProjectInteractive(true),
  },
  {
    id: 'project.newEmpty', title: 'New Empty Project', category: 'Project',
    run: () => void actions.createProjectInteractive(false),
  },
  {
    id: 'project.export', title: 'Export Project as ZIP', category: 'Project',
    run: () => void actions.exportActiveProject(), enabled: hasProject,
  },
  {
    id: 'project.import', title: 'Import Project from ZIP…', category: 'Project',
    run: () => document.getElementById('zip-import-input')?.click(),
  },
  {
    id: 'project.importFolder', title: 'Import Project from Folder…', category: 'Project',
    run: () => document.getElementById('folder-import-input')?.click(),
  },

  // --- Edit ---
  { id: 'edit.undo', title: 'Undo', category: 'Edit', key: 'Mod+Z', run: () => runEditorAction('undo') },
  { id: 'edit.redo', title: 'Redo', category: 'Edit', key: 'Mod+Shift+Z', run: () => runEditorAction('redo') },
  { id: 'edit.find', title: 'Find', category: 'Edit', key: 'Mod+F', run: () => runEditorAction('actions.find') },
  {
    id: 'edit.replace', title: 'Replace', category: 'Edit', key: 'Mod+Alt+F',
    run: () => runEditorAction('editor.action.startFindReplaceAction'),
  },
  {
    id: 'edit.formatDocument', title: 'Format Document', category: 'Edit', key: 'Shift+Alt+F',
    run: () => runEditorAction('editor.action.formatDocument'),
  },
  {
    id: 'edit.toggleComment', title: 'Toggle Line Comment', category: 'Edit', key: 'Mod+/',
    run: () => runEditorAction('editor.action.commentLine'),
  },

  // --- Selection ---
  { id: 'selection.selectAll', title: 'Select All', category: 'Selection', run: () => runEditorAction('editor.action.selectAll') },
  { id: 'selection.expand', title: 'Expand Selection', category: 'Selection', run: () => runEditorAction('editor.action.smartSelect.expand') },
  { id: 'selection.copyLineDown', title: 'Copy Line Down', category: 'Selection', key: 'Shift+Alt+D', run: () => runEditorAction('editor.action.copyLinesDownAction') },
  { id: 'selection.moveLineUp', title: 'Move Line Up', category: 'Selection', run: () => runEditorAction('editor.action.moveLinesUpAction') },
  { id: 'selection.moveLineDown', title: 'Move Line Down', category: 'Selection', run: () => runEditorAction('editor.action.moveLinesDownAction') },

  // --- View / navigation ---
  {
    id: 'view.commandPalette', title: 'Command Palette', category: 'View', key: 'Mod+Shift+P',
    run: () => useUi.getState().setCommandPalette(true),
  },
  {
    id: 'view.quickOpen', title: 'Go to File (Quick Open)', category: 'View', key: 'Mod+P',
    run: () => useUi.getState().setQuickOpen(true),
  },
  {
    id: 'view.goToLine', title: 'Go to Line…', category: 'View', key: 'Mod+G',
    run: () => useUi.getState().setGoToLine(true),
  },
  {
    id: 'view.explorer', title: 'Show Explorer', category: 'View', key: 'Mod+Shift+E',
    run: () => useUi.getState().setActivityView('explorer'),
  },
  {
    id: 'view.search', title: 'Search in Files', category: 'View', key: 'Mod+Shift+F',
    run: () => useUi.getState().setActivityView('search'),
  },
  {
    id: 'view.scm', title: 'Show Source Control', category: 'View', run: () => useUi.getState().setActivityView('scm'),
  },
  {
    id: 'view.toggleSidebar', title: 'Toggle Sidebar', category: 'View', key: 'Mod+B',
    run: () => useUi.getState().toggleSidebar(),
  },
  {
    id: 'view.togglePanel', title: 'Toggle Bottom Panel', category: 'View', key: 'Mod+J',
    run: () => useUi.getState().togglePanel(),
  },
  {
    id: 'view.toggleTerminal', title: 'Toggle Terminal', category: 'View', key: 'Ctrl+`',
    run: () => {
      const ui = useUi.getState();
      if (ui.panelVisible && ui.activePanelTab === 'terminal') ui.setPanelVisible(false);
      else ui.showPanelTab('terminal');
    },
  },
  {
    id: 'view.toggleAssistant', title: 'Toggle Assistant Panel', category: 'View', key: 'Mod+Shift+A',
    run: () => useUi.getState().toggleAssistant(),
  },
  {
    id: 'view.splitRight', title: 'Split Editor Right', category: 'View', key: 'Mod+\\',
    run: () => useEditor.getState().splitEditor('row'),
  },
  {
    id: 'view.splitDown', title: 'Split Editor Down', category: 'View',
    run: () => useEditor.getState().splitEditor('column'),
  },
  {
    id: 'view.moveTabToOtherGroup', title: 'Move Tab to Other Editor Group', category: 'View',
    run: () => useEditor.getState().moveActiveTabToOtherGroup(),
    enabled: () => useEditor.getState().groups.length > 1,
  },
  {
    id: 'view.settings', title: 'Open Settings', category: 'View', key: 'Mod+,',
    run: () => useEditor.getState().openTab('settings'),
  },
  {
    id: 'view.shortcuts', title: 'Keyboard Shortcuts Reference', category: 'Help', key: 'Mod+K Mod+S',
    run: () => useUi.getState().setShortcuts(true),
  },

  // --- Run ---
  {
    id: 'run.project', title: 'Run Project (build web preview)', category: 'Run', key: 'Mod+Shift+B',
    run: () => actions.runProject(), enabled: hasProject,
  },
  {
    id: 'run.togglePreview', title: 'Toggle Preview Panel', category: 'Run', key: 'Mod+Shift+V',
    run: () => {
      const p = usePreview.getState();
      if (!p.visible && p.html === null && p.failure === null) {
        actions.runProject();
      } else {
        p.setVisible(!p.visible);
      }
    },
  },
  {
    id: 'run.reloadPreview', title: 'Reload Preview', category: 'Run',
    run: () => actions.runProject(false), enabled: () => usePreview.getState().html !== null,
  },
  {
    id: 'run.openPreviewWindow', title: 'Open Preview in New Window', category: 'Run',
    run: () => actions.openPreviewInNewWindow(), enabled: () => usePreview.getState().html !== null,
  },

  // --- Workspace / misc ---
  {
    id: 'workspace.reset', title: 'Reset Workspace (delete everything)', category: 'Workspace',
    run: () => void actions.resetWorkspace(),
  },
];

export function commandById(id: string): CommandSpec | undefined {
  return COMMANDS.find((c) => c.id === id);
}

export function paletteCommands(): CommandDef[] {
  return COMMANDS.map((c) => ({
    id: c.id,
    title: c.title,
    category: c.category,
    shortcut: c.key ? formatShortcut(c.key) : undefined,
    run: c.run,
    enabled: c.enabled,
  }));
}

/* ------------------------------------------------------------------ */
/* Keyboard handling                                                   */
/* ------------------------------------------------------------------ */

interface ParsedKey {
  key: string;
  mod: boolean;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
}

function parseSpec(spec: string): ParsedKey {
  const parts = spec.split('+');
  const key = parts[parts.length - 1].toLowerCase();
  return {
    key,
    mod: parts.includes('Mod'),
    ctrl: parts.includes('Ctrl'),
    shift: parts.includes('Shift'),
    alt: parts.includes('Alt'),
  };
}

function matches(e: KeyboardEvent, spec: string): boolean {
  // Chord support: "Mod+K Mod+S" — only the first chord is matched here;
  // the second press is tracked by the handler below.
  const p = parseSpec(spec);
  const eventKey = e.key.toLowerCase() === 'dead' ? '' : e.key.toLowerCase();
  const modPressed = isMac ? e.metaKey : e.ctrlKey;
  if (p.mod && !modPressed) return false;
  if (!p.mod && modPressed && !p.ctrl) return false;
  if (p.ctrl && !e.ctrlKey) return false;
  if (p.shift !== e.shiftKey) return false;
  if (p.alt !== e.altKey) return false;
  return eventKey === p.key;
}

let pendingChord: string | null = null;
let chordTimer: number | null = null;

/**
 * Global keydown handler. Returns true when the event was handled.
 * Monaco has its own keybindings for editor-scope commands; this handler
 * covers app-level shortcuts and works when focus is outside the editor.
 */
export function handleGlobalKeydown(e: KeyboardEvent): boolean {
  // Pure modifier presses never match and must not clear a pending chord
  // (the user holds/re-presses Ctrl between the two chord keys).
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return false;
  // Second key of a pending chord?
  if (pendingChord) {
    const chordCmd = COMMANDS.find(
      (c) => c.key?.includes(' ') && c.key.split(' ')[0] === pendingChord && matches(e, c.key.split(' ')[1]),
    );
    pendingChord = null;
    if (chordTimer !== null) window.clearTimeout(chordTimer);
    if (chordCmd) {
      e.preventDefault();
      e.stopPropagation();
      chordCmd.run();
      return true;
    }
  }

  for (const cmd of COMMANDS) {
    if (!cmd.key) continue;
    if (cmd.key.includes(' ')) {
      // Chord: match its first part.
      if (matches(e, cmd.key.split(' ')[0])) {
        e.preventDefault();
        pendingChord = cmd.key.split(' ')[0];
        if (chordTimer !== null) window.clearTimeout(chordTimer);
        chordTimer = window.setTimeout(() => { pendingChord = null; }, 1500);
        return true;
      }
      continue;
    }
    if (matches(e, cmd.key)) {
      if (cmd.enabled && !cmd.enabled()) return false;
      // Let Monaco handle editor-scope keys when it has focus, except
      // app-level ones that must always win.
      const target = e.target as HTMLElement | null;
      const inMonaco = Boolean(target?.closest?.('.monaco-editor'));
      const editorScoped = ['edit.undo', 'edit.redo', 'edit.find', 'edit.replace', 'edit.toggleComment', 'edit.formatDocument', 'selection.copyLineDown'];
      if (inMonaco && editorScoped.includes(cmd.id)) return false;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (inInput && ['edit.undo', 'edit.redo', 'edit.find'].includes(cmd.id)) return false;
      e.preventDefault();
      e.stopPropagation();
      cmd.run();
      return true;
    }
  }
  return false;
}

/** Data for the searchable shortcuts reference dialog. */
export function shortcutReference(): { title: string; category: string; keys: string }[] {
  return COMMANDS.filter((c) => c.key).map((c) => ({
    title: c.title,
    category: c.category,
    keys: c.key!.split(' ').map(formatShortcut).join(' '),
  }));
}

export function projectSwitcherEntries(): { id: string; name: string; active: boolean }[] {
  const ws = useWorkspace.getState();
  return ws.projects.map((p) => ({ id: p.id, name: p.name, active: p.id === ws.activeProjectId }));
}

/**
 * Application actions: orchestration between stores and services.
 * Components and commands call into this module instead of mutating
 * multiple stores themselves.
 */
import type { FileNode, NodeId, PersistedWorkspace } from '../types';
import * as vfs from '../services/vfs';
import { VfsError } from '../services/vfs';
import { createSeedProject, createEmptyProject } from '../services/seed';
import {
  clearSettingsStorage,
  clearWorkspaceStorage,
  loadWorkspace,
  saveWorkspace,
  WORKSPACE_VERSION,
} from '../services/storage';
import { buildPreview } from '../services/preview';
import { baseContentFor, computeChanges, createCommit, nodesFromSnapshot, snapshotFiles } from '../services/history';
import { downloadBlob, exportProjectZip, importProjectZip, ImportError } from '../services/zip';
import { languageForFilename } from '../services/language';
import { activeProject, useWorkspace } from '../stores/workspaceStore';
import { activeFileId, useEditor } from '../stores/editorStore';
import { usePreview } from '../stores/previewStore';
import { useSettings } from '../stores/settingsStore';
import { confirmDialog, promptDialog, toast, useUi } from '../stores/uiStore';
import { logDebug, logOutput, useConsole } from '../stores/consoleStore';
import { disposeAllFileModels, disposeFileModels } from '../services/monacoSetup';

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

let saveTimer: number | null = null;
let quotaWarned = false;

function buildPersisted(): PersistedWorkspace {
  const ws = useWorkspace.getState();
  const ed = useEditor.getState();
  // Persist only dirty buffers so refresh never loses unsaved work.
  const buffers: Record<string, string> = {};
  const project = activeProject();
  if (project) {
    for (const [fileId, content] of Object.entries(ed.buffers)) {
      const node = project.nodes[fileId];
      if (node && node.type === 'file' && node.content !== content) {
        buffers[`${project.id}:${fileId}`] = content;
      }
    }
  }
  return {
    version: WORKSPACE_VERSION,
    activeProjectId: ws.activeProjectId,
    projects: ws.projects,
    buffers,
    ui: { expandedFolders: ws.expandedFolders },
  };
}

export function schedulePersist(): void {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    saveTimer = null;
    if (!useWorkspace.getState().loaded) return;
    const result = await saveWorkspace(buildPersisted());
    if (!result.ok) {
      if (result.quota && !quotaWarned) {
        quotaWarned = true;
        toast('error', 'Storage limit reached — recent changes may not persist. Export your project as a ZIP to keep your work safe.');
      } else if (!result.quota) {
        console.error('Workspace save failed:', result.error);
      }
    } else {
      quotaWarned = false;
    }
  }, 600);
}

export async function persistNow(): Promise<void> {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!useWorkspace.getState().loaded) return;
  await saveWorkspace(buildPersisted());
}

let initStarted = false;

export async function initWorkspace(): Promise<void> {
  // Guard against double-invocation (React StrictMode mounts effects twice).
  if (initStarted) return;
  initStarted = true;
  const ws = useWorkspace.getState();
  const result = await loadWorkspace();
  if (result.status === 'ok' && result.workspace.projects.length > 0) {
    const { workspace } = result;
    ws.setWorkspace(workspace.projects, workspace.activeProjectId ?? workspace.projects[0].id);
    if (workspace.ui?.expandedFolders) ws.setExpandedAll(workspace.ui.expandedFolders);
    // Restore unsaved buffers for the active project.
    const project = activeProject();
    if (project) {
      const buffers: Record<string, string> = {};
      let restored = 0;
      for (const [key, content] of Object.entries(workspace.buffers)) {
        const [pid, fileId] = key.split(':');
        if (pid === project.id && project.nodes[fileId]?.type === 'file') {
          buffers[fileId] = content;
          restored += 1;
        }
      }
      if (restored > 0) {
        useEditor.getState().setBuffers(buffers);
        // Re-open tabs for restored dirty files so the work is visible.
        for (const fileId of Object.keys(buffers)) {
          useEditor.getState().openTab('file', { fileId });
        }
        toast('info', `Restored ${restored} file${restored === 1 ? '' : 's'} with unsaved changes.`);
      }
    }
  } else {
    if (result.status === 'corrupt') {
      toast('error', `Stored workspace could not be read (${result.error}). A backup of the raw data was kept; starting with a fresh workspace.`);
    }
    const seed = createSeedProject();
    ws.setWorkspace([seed], seed.id);
    // Expand the src folder and open the readme-ish entry by default.
    const src = Object.values(seed.nodes).find((n) => n.type === 'folder' && n.name === 'src');
    if (src) ws.setExpanded([src.id]);
    const index = Object.values(seed.nodes).find((n) => n.type === 'file' && n.name === 'index.html');
    if (index) useEditor.getState().openTab('file', { fileId: index.id });
  }
  ws.setLoaded(true);
  schedulePersist();
}

/* ------------------------------------------------------------------ */
/* File operations                                                     */
/* ------------------------------------------------------------------ */

function withVfs(fn: () => void): boolean {
  try {
    fn();
    schedulePersist();
    return true;
  } catch (e) {
    if (e instanceof VfsError) toast('error', e.message);
    else {
      console.error(e);
      toast('error', `Unexpected error: ${String(e)}`);
    }
    return false;
  }
}

export function openFile(fileId: NodeId, position?: { line: number; column: number }): void {
  const project = activeProject();
  if (!project) return;
  const node = project.nodes[fileId];
  if (!node || node.type !== 'file') {
    toast('warning', 'That file no longer exists.');
    useEditor.getState().closeTabsForFiles([fileId]);
    return;
  }
  useEditor.getState().openTab('file', { fileId });
  if (position) {
    useEditor.getState().setPendingReveal({ fileId, line: position.line, column: position.column });
  }
}

export function isDirty(fileId: NodeId): boolean {
  const project = activeProject();
  if (!project) return false;
  const node = project.nodes[fileId];
  if (!node || node.type !== 'file') return false;
  const buffer = useEditor.getState().buffers[fileId];
  return buffer !== undefined && buffer !== node.content;
}

export function dirtyFileIds(): NodeId[] {
  const project = activeProject();
  if (!project) return [];
  return Object.entries(useEditor.getState().buffers)
    .filter(([fileId, content]) => {
      const node = project.nodes[fileId];
      return node?.type === 'file' && node.content !== content;
    })
    .map(([fileId]) => fileId);
}

export function saveFile(fileId?: NodeId | null): void {
  const target = fileId ?? activeFileId();
  if (!target) return;
  const project = activeProject();
  if (!project) return;
  const node = project.nodes[target];
  if (!node || node.type !== 'file') return;
  const buffer = useEditor.getState().buffers[target];
  if (buffer === undefined || buffer === node.content) return;
  const nodes = { ...project.nodes, [target]: { ...node, content: buffer } };
  useWorkspace.getState().setNodes(nodes);
  schedulePersist();
}

export function saveAllFiles(): void {
  const project = activeProject();
  if (!project) return;
  const buffers = useEditor.getState().buffers;
  let nodes = project.nodes;
  let count = 0;
  for (const [fileId, content] of Object.entries(buffers)) {
    const node = nodes[fileId];
    if (node?.type === 'file' && node.content !== content) {
      nodes = { ...nodes, [fileId]: { ...node, content } };
      count += 1;
    }
  }
  if (count > 0) {
    useWorkspace.getState().setNodes(nodes);
    schedulePersist();
    toast('success', `Saved ${count} file${count === 1 ? '' : 's'}.`);
  }
}

export async function createFileInteractive(parentId: NodeId | null): Promise<void> {
  const project = activeProject();
  if (!project) return;
  const name = await promptDialog({
    title: 'New File',
    placeholder: 'filename.ext',
    validate: (v) => {
      const err = vfs.validateName(v);
      if (err) return err;
      if (vfs.hasChildNamed(project.nodes, parentId, v.trim())) {
        return `An item named "${v.trim()}" already exists here.`;
      }
      return null;
    },
  });
  if (!name) return;
  withVfs(() => {
    const { nodes, node } = vfs.createFile(activeProject()!.nodes, parentId, name);
    useWorkspace.getState().setNodes(nodes);
    if (parentId) expandFolder(parentId);
    openFile(node.id);
  });
}

export async function createFolderInteractive(parentId: NodeId | null): Promise<void> {
  const project = activeProject();
  if (!project) return;
  const name = await promptDialog({
    title: 'New Folder',
    placeholder: 'folder name',
    validate: (v) => {
      const err = vfs.validateName(v);
      if (err) return err;
      if (vfs.hasChildNamed(project.nodes, parentId, v.trim())) {
        return `An item named "${v.trim()}" already exists here.`;
      }
      return null;
    },
  });
  if (!name) return;
  withVfs(() => {
    const { nodes, node } = vfs.createFolder(activeProject()!.nodes, parentId, name);
    useWorkspace.getState().setNodes(nodes);
    if (parentId) expandFolder(parentId);
    expandFolder(node.id);
  });
}

function expandFolder(folderId: NodeId): void {
  const ws = useWorkspace.getState();
  const pid = ws.activeProjectId;
  if (!pid) return;
  const current = ws.expandedFolders[pid] ?? [];
  if (!current.includes(folderId)) ws.setExpanded([...current, folderId]);
}

export async function renameInteractive(nodeId: NodeId): Promise<void> {
  const project = activeProject();
  if (!project) return;
  const node = project.nodes[nodeId];
  if (!node) return;
  const dot = node.name.lastIndexOf('.');
  const name = await promptDialog({
    title: `Rename ${node.type === 'file' ? 'File' : 'Folder'}`,
    initialValue: node.name,
    selectRange: [0, node.type === 'file' && dot > 0 ? dot : node.name.length],
    validate: (v) => {
      const err = vfs.validateName(v);
      if (err) return err;
      if (vfs.hasChildNamed(project.nodes, node.parentId, v.trim(), nodeId)) {
        return `An item named "${v.trim()}" already exists here.`;
      }
      return null;
    },
  });
  if (!name || name.trim() === node.name) return;
  withVfs(() => {
    useWorkspace.getState().setNodes(vfs.renameNode(activeProject()!.nodes, nodeId, name));
  });
}

export async function deleteInteractive(nodeId: NodeId): Promise<void> {
  const project = activeProject();
  if (!project) return;
  const node = project.nodes[nodeId];
  if (!node) return;
  const descendants = node.type === 'folder' ? vfs.collectDescendants(project.nodes, nodeId) : [];
  const fileCount =
    (node.type === 'file' ? 1 : 0) +
    descendants.filter((id) => project.nodes[id]?.type === 'file').length;
  const affectedIds = [nodeId, ...descendants];
  const dirtyAffected = affectedIds.filter((id) => isDirty(id));
  const message =
    node.type === 'file'
      ? `Delete "${node.name}"?${dirtyAffected.length > 0 ? ' It has unsaved changes that will be lost.' : ''}`
      : `Delete folder "${node.name}" and its ${fileCount} file${fileCount === 1 ? '' : 's'}?${
          dirtyAffected.length > 0 ? ` ${dirtyAffected.length} open file${dirtyAffected.length === 1 ? ' has' : 's have'} unsaved changes that will be lost.` : ''
        }`;
  const ok = await confirmDialog({ title: 'Confirm Delete', message, confirmLabel: 'Delete', danger: true });
  if (!ok) return;
  withVfs(() => {
    const { nodes, removedIds } = vfs.deleteNode(activeProject()!.nodes, nodeId);
    useEditor.getState().closeTabsForFiles(removedIds);
    useWorkspace.getState().setNodes(nodes);
    disposeFileModels(removedIds);
    toast('info', `Deleted ${node.type === 'file' ? node.name : `folder ${node.name}`}.`);
  });
}

export function duplicateNodeAction(nodeId: NodeId): void {
  withVfs(() => {
    const { nodes, newId } = vfs.duplicateNode(activeProject()!.nodes, nodeId);
    useWorkspace.getState().setNodes(nodes);
    const node = nodes[newId];
    if (node?.type === 'file') openFile(newId);
  });
}

export function moveNodeAction(nodeId: NodeId, newParentId: NodeId | null): void {
  withVfs(() => {
    useWorkspace.getState().setNodes(vfs.moveNode(activeProject()!.nodes, nodeId, newParentId));
    if (newParentId) expandFolder(newParentId);
  });
}

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

async function warnUnsaved(actionLabel: string): Promise<boolean> {
  const dirty = dirtyFileIds();
  if (dirty.length === 0) return true;
  return confirmDialog({
    title: 'Unsaved Changes',
    message: `${dirty.length} file${dirty.length === 1 ? ' has' : 's have'} unsaved changes. ${actionLabel} without saving? (Unsaved edits stay in this project's buffers and are kept in storage.)`,
    confirmLabel: 'Continue',
  });
}

export function switchProject(projectId: string): void {
  const ws = useWorkspace.getState();
  if (ws.activeProjectId === projectId) return;
  // Buffers belong to the previous project; save them into persistence first.
  void persistNow();
  ws.setActiveProject(projectId);
  useEditor.getState().resetForProject();
  usePreview.getState().reset();
  disposeAllFileModels();
  schedulePersist();
  const project = activeProject();
  if (project) logOutput(`Opened project "${project.name}".`);
}

export async function createProjectInteractive(seeded: boolean): Promise<void> {
  const name = await promptDialog({
    title: seeded ? 'New Project (with example files)' : 'New Empty Project',
    placeholder: 'project name',
    validate: (v) => {
      if (!v.trim()) return 'Name cannot be empty.';
      if (useWorkspace.getState().projects.some((p) => p.name.toLowerCase() === v.trim().toLowerCase())) {
        return 'A project with that name already exists.';
      }
      return null;
    },
  });
  if (!name) return;
  void persistNow();
  const project = seeded ? createSeedProject(name.trim()) : createEmptyProject(name.trim());
  useWorkspace.getState().addProject(project);
  useEditor.getState().resetForProject();
  usePreview.getState().reset();
  disposeAllFileModels();
  schedulePersist();
  toast('success', `Created project "${project.name}".`);
}

export async function deleteProjectInteractive(projectId: string): Promise<void> {
  const ws = useWorkspace.getState();
  const project = ws.projects.find((p) => p.id === projectId);
  if (!project) return;
  if (ws.projects.length === 1) {
    toast('warning', 'Cannot delete the only project. Create another project first, or use Settings → Reset workspace.');
    return;
  }
  const ok = await confirmDialog({
    title: 'Delete Project',
    message: `Permanently delete project "${project.name}" and all of its files and local history? This cannot be undone.`,
    confirmLabel: 'Delete Project',
    danger: true,
  });
  if (!ok) return;
  const wasActive = ws.activeProjectId === projectId;
  ws.removeProject(projectId);
  if (wasActive) {
    useEditor.getState().resetForProject();
    usePreview.getState().reset();
    disposeAllFileModels();
  }
  schedulePersist();
  toast('info', `Deleted project "${project.name}".`);
}

export async function renameProjectInteractive(projectId: string): Promise<void> {
  const ws = useWorkspace.getState();
  const project = ws.projects.find((p) => p.id === projectId);
  if (!project) return;
  const name = await promptDialog({
    title: 'Rename Project',
    initialValue: project.name,
    validate: (v) => (v.trim() ? null : 'Name cannot be empty.'),
  });
  if (!name || name.trim() === project.name) return;
  ws.renameProject(projectId, name.trim());
  schedulePersist();
}

/* ------------------------------------------------------------------ */
/* ZIP export / import                                                 */
/* ------------------------------------------------------------------ */

export async function exportActiveProject(): Promise<void> {
  const project = activeProject();
  if (!project) return;
  try {
    const buffers = useEditor.getState().buffers;
    const blob = await exportProjectZip(project, (fileId, saved) => buffers[fileId] ?? saved);
    downloadBlob(blob, `${project.name}.zip`);
    logOutput(`Exported project "${project.name}" as ZIP (${(blob.size / 1024).toFixed(1)} KB).`);
    toast('success', `Exported ${project.name}.zip`);
  } catch (e) {
    toast('error', `Export failed: ${String(e)}`);
  }
}

export async function importProjectFromZip(file: File): Promise<void> {
  const baseName = file.name.replace(/\.zip$/i, '') || 'imported-project';
  let name = baseName;
  let i = 2;
  while (useWorkspace.getState().projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    name = `${baseName}-${i++}`;
  }
  try {
    const { project, skippedBinary } = await importProjectZip(await file.arrayBuffer(), name);
    void persistNow();
    useWorkspace.getState().addProject(project);
    useEditor.getState().resetForProject();
    usePreview.getState().reset();
    disposeAllFileModels();
    schedulePersist();
    toast('success', `Imported project "${name}" (${vfs.allFiles(project.nodes).length} files).`);
    if (skippedBinary.length > 0) {
      toast('warning', `${skippedBinary.length} binary file${skippedBinary.length === 1 ? ' was' : 's were'} skipped (Forge IDE stores text files only).`);
    }
  } catch (e) {
    if (e instanceof ImportError) toast('error', `Import failed: ${e.message}`);
    else toast('error', `Import failed: ${String(e)}`);
  }
}

export async function importProjectFromFolder(files: FileList): Promise<void> {
  const list = Array.from(files);
  if (list.length === 0) return;
  const first = list[0].webkitRelativePath || list[0].name;
  const rootName = first.includes('/') ? first.split('/')[0] : 'imported-folder';
  let name = rootName;
  let i = 2;
  while (useWorkspace.getState().projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    name = `${rootName}-${i++}`;
  }
  try {
    let nodes: Record<NodeId, import('../types').FSNode> = {};
    let skipped = 0;
    for (const f of list.slice(0, 2000)) {
      const rel = (f.webkitRelativePath || f.name).split('/').slice(1); // drop root folder
      if (rel.length === 0) continue;
      if (f.size > 5 * 1024 * 1024) { skipped += 1; continue; }
      const fileName = rel.pop() as string;
      if (vfs.validateName(fileName) !== null) { skipped += 1; continue; }
      let text: string;
      try {
        text = await f.text();
      } catch {
        skipped += 1;
        continue;
      }
      if (text.includes('\0')) { skipped += 1; continue; } // binary
      const ensured = vfs.ensureFolderPath(nodes, rel);
      nodes = ensured.nodes;
      if (vfs.hasChildNamed(nodes, ensured.parentId, fileName)) continue;
      nodes = vfs.createFile(nodes, ensured.parentId, fileName, text).nodes;
    }
    if (Object.keys(nodes).length === 0) {
      toast('error', 'No importable text files were found in that folder.');
      return;
    }
    const now = Date.now();
    const project = {
      id: vfs.makeId('p'), name, nodes, commits: [], createdAt: now, updatedAt: now,
    };
    void persistNow();
    useWorkspace.getState().addProject(project);
    useEditor.getState().resetForProject();
    usePreview.getState().reset();
    disposeAllFileModels();
    schedulePersist();
    toast('success', `Imported folder as project "${name}".`);
    if (skipped > 0) toast('warning', `${skipped} file${skipped === 1 ? ' was' : 's were'} skipped (binary or too large).`);
  } catch (e) {
    toast('error', `Folder import failed: ${String(e)}`);
  }
}

/* ------------------------------------------------------------------ */
/* Run / preview                                                       */
/* ------------------------------------------------------------------ */

export function runProject(openPreview = true): boolean {
  const project = activeProject();
  if (!project) return false;
  const buffers = useEditor.getState().buffers;
  const result = buildPreview(project.nodes, (fileId, saved) => buffers[fileId] ?? saved);
  const preview = usePreview.getState();
  if (!result.ok) {
    preview.setFailure(result.reason);
    if (openPreview) preview.setVisible(true);
    logOutput(`Run failed: ${result.reason}`);
    useUi.getState().showPanelTab('output');
    return false;
  }
  useConsole.getState().clearDebug();
  preview.setBuild(result.html, result.entryPath);
  if (openPreview) preview.setVisible(true);
  logOutput(
    `Built preview from ${result.entryPath} (${result.inlined.length} local asset${result.inlined.length === 1 ? '' : 's'} inlined${
      result.missing.length > 0 ? `; MISSING: ${result.missing.join(', ')}` : ''
    }).`,
  );
  if (result.missing.length > 0) {
    toast('warning', `Preview built, but ${result.missing.length} referenced file${result.missing.length === 1 ? ' was' : 's were'} not found: ${result.missing.join(', ')}`);
  }
  return true;
}

/** Called by the preview iframe message bridge. */
export function handlePreviewMessage(data: unknown): void {
  if (!data || typeof data !== 'object') return;
  const msg = data as { __forgePreview?: boolean; type?: string; level?: string; text?: string; source?: string };
  if (!msg.__forgePreview) return;
  if (msg.type === 'console' && msg.text !== undefined) {
    const level = (['log', 'info', 'warn', 'error', 'debug'].includes(msg.level ?? '') ? msg.level : 'log') as
      'log' | 'info' | 'warn' | 'error' | 'debug';
    logDebug(level, msg.text, msg.source);
  } else if (msg.type === 'runtime-error' && msg.text !== undefined) {
    logDebug('error', msg.text, msg.source);
    useUi.getState().showPanelTab('debug');
  }
}

export function openPreviewInNewWindow(): void {
  const { html } = usePreview.getState();
  if (!html) {
    toast('warning', 'Run the project first to build a preview.');
    return;
  }
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win) toast('error', 'The browser blocked the popup window.');
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

let autoRefreshTimer: number | null = null;
/** Debounced auto-refresh, used when the setting is enabled and a buffer changes. */
export function maybeAutoRefreshPreview(): void {
  const { autoRefreshPreview } = useSettings.getState().settings;
  const { html, visible } = usePreview.getState();
  if (!autoRefreshPreview || !visible || html === null) return;
  if (autoRefreshTimer !== null) window.clearTimeout(autoRefreshTimer);
  autoRefreshTimer = window.setTimeout(() => {
    autoRefreshTimer = null;
    runProject(false);
  }, 700);
}

/* ------------------------------------------------------------------ */
/* Local history (source control)                                      */
/* ------------------------------------------------------------------ */

export function commitChanges(message: string): boolean {
  const project = activeProject();
  if (!project) return false;
  const buffers = useEditor.getState().buffers;
  const contentFor = (fileId: NodeId, saved: string) => buffers[fileId] ?? saved;
  const changes = computeChanges(project.nodes, project.commits, contentFor);
  if (changes.length === 0) {
    toast('info', 'No changes to commit.');
    return false;
  }
  const staged = useWorkspace.getState().stagedPaths;
  if (staged.length > 0) {
    // Partial commit: staged files take their current content; everything else
    // keeps the content from the last commit (or is excluded if new+unstaged).
    const head = project.commits[project.commits.length - 1];
    const baseMap = new Map<string, string>((head?.files ?? []).map((f) => [f.path, f.content]));
    const current = snapshotFiles(project.nodes, contentFor);
    const files: { path: string; content: string }[] = [];
    const currentByPath = new Map(current.map((f) => [f.path, f.content]));
    const stagedSet = new Set(staged);
    const allPaths = new Set([...baseMap.keys(), ...currentByPath.keys()]);
    for (const path of allPaths) {
      if (stagedSet.has(path)) {
        const content = currentByPath.get(path);
        if (content !== undefined) files.push({ path, content }); // staged delete → omit
      } else if (baseMap.has(path)) {
        files.push({ path, content: baseMap.get(path)! });
      }
    }
    const commit = createCommit(message, files.sort((a, b) => a.path.localeCompare(b.path)));
    useWorkspace.getState().setCommits([...project.commits, commit]);
    useWorkspace.getState().unstageAll();
  } else {
    const commit = createCommit(message, snapshotFiles(project.nodes, contentFor));
    useWorkspace.getState().setCommits([...project.commits, commit]);
  }
  schedulePersist();
  logOutput(`Committed to local history: "${message.trim() || 'Untitled commit'}".`);
  toast('success', 'Committed to local history.');
  return true;
}

export async function restoreCommit(commitId: string): Promise<void> {
  const project = activeProject();
  if (!project) return;
  const commit = project.commits.find((c) => c.id === commitId);
  if (!commit) return;
  const ok = await confirmDialog({
    title: 'Restore Snapshot',
    message: `Replace the current files with the snapshot "${commit.message}" from ${new Date(commit.timestamp).toLocaleString()}? Current files (including unsaved changes) will be overwritten. A safety commit of the current state will be created first.`,
    confirmLabel: 'Restore',
    danger: true,
  });
  if (!ok) return;
  const buffers = useEditor.getState().buffers;
  const contentFor = (fileId: NodeId, saved: string) => buffers[fileId] ?? saved;
  // Safety snapshot so nothing is silently lost.
  const safety = createCommit(`Before restore of "${commit.message}"`, snapshotFiles(project.nodes, contentFor));
  const nodes = nodesFromSnapshot(commit.files);
  useEditor.getState().resetForProject();
  disposeAllFileModels();
  useWorkspace.getState().setCommits([...project.commits, safety]);
  useWorkspace.getState().setNodes(nodes);
  useWorkspace.getState().unstageAll();
  schedulePersist();
  toast('success', `Restored snapshot "${commit.message}".`);
}

export function openDiffForPath(path: string): void {
  const project = activeProject();
  if (!project) return;
  const buffers = useEditor.getState().buffers;
  const node = vfs.findByPath(project.nodes, path);
  const current =
    node && node.type === 'file' ? (buffers[node.id] ?? node.content) : '';
  const base = baseContentFor(project.commits, path) ?? '';
  useEditor.getState().openTab('diff', {
    diff: {
      title: `${path.split('/').pop()} (diff)`,
      path,
      language: languageForFilename(path.split('/').pop() ?? ''),
      original: base,
      modified: current,
    },
  });
}

/* ------------------------------------------------------------------ */
/* Assistant proposal application                                      */
/* ------------------------------------------------------------------ */

export function applyProposal(proposal: {
  path: string;
  fileId?: NodeId;
  proposed: string;
  createsFile?: boolean;
}): boolean {
  const project = activeProject();
  if (!project) return false;
  if (proposal.createsFile) {
    try {
      const segments = proposal.path.split('/').filter(Boolean);
      const name = segments.pop();
      if (!name) throw new VfsError('Invalid path.');
      let nodes = project.nodes;
      const existing = vfs.findByPath(nodes, proposal.path);
      if (existing && existing.type === 'file') {
        nodes = { ...nodes, [existing.id]: { ...(nodes[existing.id] as FileNode), content: proposal.proposed } };
        useWorkspace.getState().setNodes(nodes);
        openFile(existing.id);
      } else {
        const ensured = vfs.ensureFolderPath(nodes, segments);
        const created = vfs.createFile(ensured.nodes, ensured.parentId, name, proposal.proposed);
        useWorkspace.getState().setNodes(created.nodes);
        openFile(created.node.id);
      }
      schedulePersist();
      toast('success', `Created ${proposal.path}`);
      return true;
    } catch (e) {
      toast('error', e instanceof VfsError ? e.message : String(e));
      return false;
    }
  }
  if (!proposal.fileId || !project.nodes[proposal.fileId]) {
    toast('error', 'The target file no longer exists.');
    return false;
  }
  // Apply into the editor buffer (not saved) so the user can still undo/inspect.
  useEditor.getState().setBuffer(proposal.fileId, proposal.proposed);
  useEditor.getState().openTab('file', { fileId: proposal.fileId });
  toast('success', `Applied changes to ${proposal.path} (unsaved — review and save).`);
  schedulePersist();
  return true;
}

/* ------------------------------------------------------------------ */
/* Reset                                                               */
/* ------------------------------------------------------------------ */

export async function resetWorkspace(): Promise<void> {
  const ok = await confirmDialog({
    title: 'Reset Workspace',
    message:
      'This deletes ALL projects, files, local history, unsaved buffers and settings, and restores the seeded example project. This cannot be undone. Consider exporting your projects first.',
    confirmLabel: 'Reset Everything',
    danger: true,
  });
  if (!ok) return;
  await clearWorkspaceStorage();
  clearSettingsStorage();
  window.location.reload();
}

export { warnUnsaved };

/** Core shared types for Forge IDE. */

export type NodeId = string;

export interface FileNode {
  id: NodeId;
  type: 'file';
  name: string;
  parentId: NodeId | null;
  /** Last saved content. Unsaved edits live in editor buffers. */
  content: string;
}

export interface FolderNode {
  id: NodeId;
  type: 'folder';
  name: string;
  parentId: NodeId | null;
}

export type FSNode = FileNode | FolderNode;

export interface Project {
  id: string;
  name: string;
  nodes: Record<NodeId, FSNode>;
  commits: Commit[];
  createdAt: number;
  updatedAt: number;
}

export interface ProjectMeta {
  id: string;
  name: string;
  updatedAt: number;
}

export interface CommitFile {
  path: string;
  content: string;
}

export interface Commit {
  id: string;
  message: string;
  timestamp: number;
  files: CommitFile[];
}

export type FileStatus = 'added' | 'modified' | 'deleted';

export interface ScmChange {
  path: string;
  status: FileStatus;
  fileId?: NodeId; // absent for deleted files
}

export type TabKind = 'file' | 'settings' | 'diff' | 'preview' | 'shortcuts';

export interface DiffPayload {
  title: string;
  path: string;
  language: string;
  original: string;
  modified: string;
}

export interface Tab {
  id: string;
  kind: TabKind;
  fileId?: NodeId;
  diff?: DiffPayload;
}

export interface EditorGroup {
  id: string;
  tabs: Tab[];
  activeTabId: string | null;
}

export type SplitDirection = 'row' | 'column';

export type ThemeName = 'forge-dark' | 'midnight' | 'light';

export interface AssistantConfig {
  /** Anthropic-compatible Messages API base URL, e.g. https://api.anthropic.com */
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface Settings {
  theme: ThemeName;
  fontSize: number;
  fontFamily: string;
  tabSize: number;
  wordWrap: boolean;
  minimap: boolean;
  autoSave: boolean;
  autoRefreshPreview: boolean;
  formatOnSave: boolean;
  assistant: AssistantConfig;
}

export interface SearchOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
}

export interface SearchMatch {
  line: number; // 1-based
  column: number; // 1-based
  length: number;
  lineText: string;
}

export interface SearchFileResult {
  fileId: NodeId;
  path: string;
  matches: SearchMatch[];
}

export interface AssistantProposal {
  /** Target path (may be a new file for generated tests). */
  path: string;
  fileId?: NodeId;
  language: string;
  original: string;
  proposed: string;
  /** Whether accepting creates a new file. */
  createsFile?: boolean;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  demo?: boolean;
  attachment?: { label: string; content: string };
  proposal?: AssistantProposal;
  timestamp: number;
}

export interface ConsoleEntry {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error' | 'debug';
  text: string;
  source?: string; // e.g. "src/main.js:12"
  timestamp: number;
}

export interface OutputEntry {
  id: string;
  text: string;
  timestamp: number;
}

export interface ToastItem {
  id: string;
  kind: 'info' | 'success' | 'error' | 'warning';
  message: string;
}

export interface CommandDef {
  id: string;
  title: string;
  category: string;
  shortcut?: string; // display string, platform-adjusted
  run: () => void;
  /** Hide from palette when not applicable. */
  enabled?: () => boolean;
}

/** Serialized workspace snapshot persisted to storage. */
export interface PersistedWorkspace {
  version: number;
  activeProjectId: string | null;
  projects: Project[];
  /** Unsaved editor buffers keyed by `projectId:fileId` so refresh never loses work. */
  buffers: Record<string, string>;
  ui?: {
    expandedFolders?: Record<string, string[]>; // projectId -> folder ids
  };
}

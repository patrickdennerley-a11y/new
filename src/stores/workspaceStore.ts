import { create } from 'zustand';
import type { Commit, FSNode, NodeId, Project } from '../types';

interface WorkspaceStore {
  loaded: boolean;
  projects: Project[];
  activeProjectId: string | null;
  /** Explorer expanded-folder state, per project. */
  expandedFolders: Record<string, string[]>;
  /** SCM staged paths for the active project (not persisted). */
  stagedPaths: string[];

  setLoaded: (v: boolean) => void;
  setWorkspace: (projects: Project[], activeProjectId: string | null) => void;
  setActiveProject: (id: string) => void;
  addProject: (project: Project, activate?: boolean) => void;
  removeProject: (id: string) => void;
  renameProject: (id: string, name: string) => void;
  /** Replace the active project's node map (all VFS mutations go through here). */
  setNodes: (nodes: Record<NodeId, FSNode>) => void;
  setCommits: (commits: Commit[]) => void;
  toggleFolder: (folderId: string) => void;
  setExpanded: (folderIds: string[]) => void;
  setExpandedAll: (map: Record<string, string[]>) => void;
  toggleStaged: (path: string) => void;
  stageAll: (paths: string[]) => void;
  unstageAll: () => void;
}

export const useWorkspace = create<WorkspaceStore>((set, get) => ({
  loaded: false,
  projects: [],
  activeProjectId: null,
  expandedFolders: {},
  stagedPaths: [],

  setLoaded: (v) => set({ loaded: v }),
  setWorkspace: (projects, activeProjectId) => set({ projects, activeProjectId }),
  setActiveProject: (id) => set({ activeProjectId: id, stagedPaths: [] }),
  addProject: (project, activate = true) =>
    set((s) => ({
      projects: [...s.projects, project],
      ...(activate ? { activeProjectId: project.id, stagedPaths: [] } : {}),
    })),
  removeProject: (id) =>
    set((s) => {
      const projects = s.projects.filter((p) => p.id !== id);
      const activeProjectId =
        s.activeProjectId === id ? (projects[0]?.id ?? null) : s.activeProjectId;
      return { projects, activeProjectId };
    }),
  renameProject: (id, name) =>
    set((s) => ({
      projects: s.projects.map((p) => (p.id === id ? { ...p, name, updatedAt: Date.now() } : p)),
    })),
  setNodes: (nodes) => {
    const { activeProjectId } = get();
    if (!activeProjectId) return;
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === activeProjectId ? { ...p, nodes, updatedAt: Date.now() } : p,
      ),
    }));
  },
  setCommits: (commits) => {
    const { activeProjectId } = get();
    if (!activeProjectId) return;
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === activeProjectId ? { ...p, commits, updatedAt: Date.now() } : p,
      ),
    }));
  },
  toggleFolder: (folderId) =>
    set((s) => {
      const pid = s.activeProjectId;
      if (!pid) return s;
      const current = s.expandedFolders[pid] ?? [];
      const next = current.includes(folderId)
        ? current.filter((f) => f !== folderId)
        : [...current, folderId];
      return { expandedFolders: { ...s.expandedFolders, [pid]: next } };
    }),
  setExpanded: (folderIds) =>
    set((s) => {
      const pid = s.activeProjectId;
      if (!pid) return s;
      return { expandedFolders: { ...s.expandedFolders, [pid]: folderIds } };
    }),
  setExpandedAll: (map) => set({ expandedFolders: map }),
  toggleStaged: (path) =>
    set((s) => ({
      stagedPaths: s.stagedPaths.includes(path)
        ? s.stagedPaths.filter((p) => p !== path)
        : [...s.stagedPaths, path],
    })),
  stageAll: (paths) => set({ stagedPaths: paths }),
  unstageAll: () => set({ stagedPaths: [] }),
}));

export function activeProject(): Project | null {
  const { projects, activeProjectId } = useWorkspace.getState();
  return projects.find((p) => p.id === activeProjectId) ?? null;
}

export function useActiveProject(): Project | null {
  return useWorkspace((s) => s.projects.find((p) => p.id === s.activeProjectId) ?? null);
}

import { useMemo, useRef, useState } from 'react';
import {
  ChevronRight, ChevronDown, FilePlus, FolderPlus, Folder, FolderOpen,
  ChevronsDownUp, FileCode, FileText, FileJson, File as FileIcon, Braces, Package,
} from 'lucide-react';
import type { FSNode, NodeId, Project } from '../../types';
import { childrenOf, getPath, sortNodes } from '../../services/vfs';
import { useActiveProject, useWorkspace } from '../../stores/workspaceStore';
import { useEditor } from '../../stores/editorStore';
import { useUi, type ContextMenuItem } from '../../stores/uiStore';
import * as actions from '../../app/actions';
import { toast } from '../../stores/uiStore';

function iconForFile(name: string) {
  const lower = name.toLowerCase();
  if (/\.(html?|xml|svg)$/.test(lower)) return <FileCode size={15} className="fi fi-html" aria-hidden />;
  if (/\.(css|scss|less)$/.test(lower)) return <Braces size={15} className="fi fi-css" aria-hidden />;
  if (/\.(jsx?|mjs|cjs)$/.test(lower)) return <FileCode size={15} className="fi fi-js" aria-hidden />;
  if (/\.(tsx?)$/.test(lower)) return <FileCode size={15} className="fi fi-ts" aria-hidden />;
  if (/\.json$/.test(lower)) return <FileJson size={15} className="fi fi-json" aria-hidden />;
  if (/\.(md|markdown|txt)$/.test(lower)) return <FileText size={15} className="fi fi-md" aria-hidden />;
  if (/\.py$/.test(lower)) return <FileCode size={15} className="fi fi-py" aria-hidden />;
  return <FileIcon size={15} className="fi" aria-hidden />;
}

export function Explorer() {
  const project = useActiveProject();
  const projects = useWorkspace((s) => s.projects);
  const expandedMap = useWorkspace((s) => s.expandedFolders);
  const dirtyBuffers = useEditor((s) => s.buffers);
  const [dragOverId, setDragOverId] = useState<NodeId | 'root' | null>(null);
  const dragNodeId = useRef<NodeId | null>(null);

  const expanded = useMemo(
    () => new Set(project ? (expandedMap[project.id] ?? []) : []),
    [project, expandedMap],
  );

  if (!project) {
    return (
      <div className="sidebar-empty">
        <p>No project open.</p>
        <button type="button" className="btn btn-primary" onClick={() => void actions.createProjectInteractive(true)}>
          Create a project
        </button>
      </div>
    );
  }

  const isNodeDirty = (n: FSNode): boolean => {
    if (n.type !== 'file') return false;
    const buf = dirtyBuffers[n.id];
    return buf !== undefined && buf !== n.content;
  };

  const contextItemsFor = (node: FSNode | null): ContextMenuItem[] => {
    const parentForCreate = node === null ? null : node.type === 'folder' ? node.id : node.parentId;
    const base: ContextMenuItem[] = [
      { label: 'New File…', action: () => void actions.createFileInteractive(parentForCreate) },
      { label: 'New Folder…', action: () => void actions.createFolderInteractive(parentForCreate) },
    ];
    if (!node) return base;
    return [
      ...(node.type === 'file'
        ? [
            { label: 'Open', action: () => actions.openFile(node.id) },
            {
              label: 'Open to the Side',
              action: () => {
                useEditor.getState().splitEditor('row');
                actions.openFile(node.id);
              },
            },
            { separator: true },
          ]
        : []),
      ...base,
      { separator: true },
      { label: 'Rename…', action: () => void actions.renameInteractive(node.id) },
      { label: 'Duplicate', action: () => actions.duplicateNodeAction(node.id) },
      {
        label: 'Copy Path',
        action: () => {
          const path = getPath(useWorkspace.getState().projects.find((p) => p.id === project.id)!.nodes, node.id);
          void navigator.clipboard.writeText(path).then(
            () => toast('info', `Copied: ${path}`),
            () => toast('error', 'Clipboard unavailable.'),
          );
        },
      },
      { separator: true },
      { label: 'Delete…', danger: true, action: () => void actions.deleteInteractive(node.id) },
    ];
  };

  const onDropTo = (targetFolderId: NodeId | null) => {
    const id = dragNodeId.current;
    dragNodeId.current = null;
    setDragOverId(null);
    if (!id) return;
    actions.moveNodeAction(id, targetFolderId);
  };

  const renderNode = (node: FSNode, depth: number): React.ReactNode => {
    const isExpanded = expanded.has(node.id);
    const pad = 8 + depth * 12;
    if (node.type === 'folder') {
      const kids = sortNodes(childrenOf(project.nodes, node.id));
      return (
        <div key={node.id}>
          <div
            className={`tree-row${dragOverId === node.id ? ' drag-over' : ''}`}
            style={{ paddingLeft: pad }}
            role="treeitem"
            aria-expanded={isExpanded}
            tabIndex={0}
            draggable
            onDragStart={(e) => {
              dragNodeId.current = node.id;
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              if (dragNodeId.current && dragNodeId.current !== node.id) {
                e.preventDefault();
                setDragOverId(node.id);
              }
            }}
            onDragLeave={() => setDragOverId((cur) => (cur === node.id ? null : cur))}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onDropTo(node.id);
            }}
            onClick={() => useWorkspace.getState().toggleFolder(node.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                useWorkspace.getState().toggleFolder(node.id);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              useUi.getState().openContextMenu(e.clientX, e.clientY, contextItemsFor(node));
            }}
            title={node.name}
          >
            {isExpanded ? <ChevronDown size={14} className="tree-chevron" aria-hidden /> : <ChevronRight size={14} className="tree-chevron" aria-hidden />}
            {isExpanded ? <FolderOpen size={15} className="fi fi-folder" aria-hidden /> : <Folder size={15} className="fi fi-folder" aria-hidden />}
            <span className="tree-label">{node.name}</span>
          </div>
          {isExpanded && kids.map((k) => renderNode(k, depth + 1))}
        </div>
      );
    }
    const dirty = isNodeDirty(node);
    return (
      <div
        key={node.id}
        className="tree-row tree-file"
        style={{ paddingLeft: pad + 14 }}
        role="treeitem"
        aria-selected={false}
        tabIndex={0}
        draggable
        onDragStart={(e) => {
          dragNodeId.current = node.id;
          e.dataTransfer.effectAllowed = 'move';
        }}
        onClick={() => actions.openFile(node.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') actions.openFile(node.id);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          useUi.getState().openContextMenu(e.clientX, e.clientY, contextItemsFor(node));
        }}
        title={getPath(project.nodes, node.id)}
      >
        {iconForFile(node.name)}
        <span className="tree-label">{node.name}</span>
        {dirty && <span className="dirty-dot" title="Unsaved changes" aria-label="Unsaved changes" />}
      </div>
    );
  };

  const roots = sortNodes(childrenOf(project.nodes, null));

  return (
    <div className="explorer">
      <div className="sidebar-header">
        <span className="sidebar-title">Explorer</span>
        <div className="sidebar-header-actions">
          <button type="button" className="icon-btn" title="New File" aria-label="New file"
            onClick={() => void actions.createFileInteractive(null)}>
            <FilePlus size={15} />
          </button>
          <button type="button" className="icon-btn" title="New Folder" aria-label="New folder"
            onClick={() => void actions.createFolderInteractive(null)}>
            <FolderPlus size={15} />
          </button>
          <button type="button" className="icon-btn" title="Collapse All" aria-label="Collapse all folders"
            onClick={() => useWorkspace.getState().setExpanded([])}>
            <ChevronsDownUp size={15} />
          </button>
        </div>
      </div>

      <div className="project-switcher">
        <Package size={14} aria-hidden />
        <select
          aria-label="Switch project"
          value={project.id}
          onChange={(e) => {
            if (e.target.value === '__new__') {
              void actions.createProjectInteractive(true);
            } else if (e.target.value === '__import__') {
              document.getElementById('zip-import-input')?.click();
            } else {
              actions.switchProject(e.target.value);
            }
          }}
        >
          {projects.map((p: Project) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
          <option disabled>──────────</option>
          <option value="__new__">＋ New project…</option>
          <option value="__import__">⇪ Import ZIP…</option>
        </select>
        <button
          type="button" className="icon-btn" title="Project actions" aria-label="Project actions"
          onClick={(e) => {
            const rect = (e.target as HTMLElement).getBoundingClientRect();
            useUi.getState().openContextMenu(rect.left, rect.bottom + 4, [
              { label: 'Rename Project…', action: () => void actions.renameProjectInteractive(project.id) },
              { label: 'Export as ZIP', action: () => void actions.exportActiveProject() },
              { separator: true },
              { label: 'Delete Project…', danger: true, action: () => void actions.deleteProjectInteractive(project.id) },
            ]);
          }}
        >
          ⋯
        </button>
      </div>

      <div
        className={`tree${dragOverId === 'root' ? ' drag-over-root' : ''}`}
        role="tree"
        aria-label="Project files"
        onContextMenu={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault();
            useUi.getState().openContextMenu(e.clientX, e.clientY, contextItemsFor(null));
          }
        }}
        onDragOver={(e) => {
          if (dragNodeId.current && e.target === e.currentTarget) {
            e.preventDefault();
            setDragOverId('root');
          }
        }}
        onDragLeave={(e) => {
          if (e.target === e.currentTarget) setDragOverId((cur) => (cur === 'root' ? null : cur));
        }}
        onDrop={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault();
            onDropTo(null);
          }
        }}
      >
        {roots.length === 0 ? (
          <div className="tree-empty">
            <p>This project is empty.</p>
            <button type="button" className="btn" onClick={() => void actions.createFileInteractive(null)}>
              New file
            </button>
          </div>
        ) : (
          roots.map((n) => renderNode(n, 0))
        )}
      </div>
    </div>
  );
}

import { X, FileText, Settings as SettingsIcon, FileDiff, MonitorPlay, Flame } from 'lucide-react';
import type { EditorGroup, FSNode, Tab } from '../../types';
import { useActiveProject } from '../../stores/workspaceStore';
import { useEditor } from '../../stores/editorStore';
import { useUi } from '../../stores/uiStore';
import { FileEditor } from './FileEditor';
import { DiffView } from './DiffView';
import { SettingsView } from '../settings/SettingsView';
import { PreviewFrame } from '../preview/PreviewFrame';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { formatShortcut } from '../../app/commands';

export function EditorArea() {
  const groups = useEditor((s) => s.groups);
  const layout = useEditor((s) => s.layout);

  return (
    <div className={`editor-area layout-${groups.length > 1 ? layout : 'single'}`}>
      {groups.map((group) => (
        <EditorGroupView key={group.id} group={group} />
      ))}
    </div>
  );
}

function EditorGroupView({ group }: { group: EditorGroup }) {
  const activeGroupId = useEditor((s) => s.activeGroupId);
  const isFocused = activeGroupId === group.id;
  const activeTab = group.tabs.find((t) => t.id === group.activeTabId) ?? null;

  return (
    <div
      className={`editor-group${isFocused ? ' focused' : ''}`}
      onMouseDown={() => {
        if (!isFocused) useEditor.getState().setActiveGroup(group.id);
      }}
    >
      <TabBar group={group} />
      <div className="editor-content">
        <ErrorBoundary label="the editor">
          {activeTab ? <TabContent tab={activeTab} groupId={group.id} isFocusedGroup={isFocused} /> : <EmptyEditor />}
        </ErrorBoundary>
      </div>
    </div>
  );
}

function TabContent({ tab, groupId, isFocusedGroup }: { tab: Tab; groupId: string; isFocusedGroup: boolean }) {
  const project = useActiveProject();
  switch (tab.kind) {
    case 'file': {
      const node = tab.fileId ? project?.nodes[tab.fileId] : undefined;
      if (!node || node.type !== 'file') {
        return (
          <div className="preview-message" role="note">
            <p>This file no longer exists in the project.</p>
            <button type="button" className="btn"
              onClick={() => useEditor.getState().closeTab(groupId, tab.id)}>
              Close tab
            </button>
          </div>
        );
      }
      return <FileEditor file={node} groupId={groupId} isFocusedGroup={isFocusedGroup} />;
    }
    case 'diff':
      return tab.diff ? <DiffView diff={tab.diff} /> : null;
    case 'settings':
      return <SettingsView />;
    case 'preview':
      return <PreviewFrame />;
    default:
      return null;
  }
}

function tabTitle(tab: Tab, projectNodes: Record<string, FSNode>): string {
  switch (tab.kind) {
    case 'file':
      return (tab.fileId && projectNodes[tab.fileId]?.name) || '(deleted)';
    case 'settings':
      return 'Settings';
    case 'diff':
      return tab.diff?.title ?? 'Diff';
    case 'preview':
      return 'Preview';
    default:
      return 'Tab';
  }
}

function TabIcon({ tab }: { tab: Tab }) {
  switch (tab.kind) {
    case 'settings':
      return <SettingsIcon size={13} aria-hidden />;
    case 'diff':
      return <FileDiff size={13} aria-hidden />;
    case 'preview':
      return <MonitorPlay size={13} aria-hidden />;
    default:
      return <FileText size={13} aria-hidden />;
  }
}

function TabBar({ group }: { group: EditorGroup }) {
  const project = useActiveProject();
  const buffers = useEditor((s) => s.buffers);
  const nodes = project?.nodes ?? {};

  const isDirtyTab = (tab: Tab): boolean => {
    if (tab.kind !== 'file' || !tab.fileId) return false;
    const node = nodes[tab.fileId];
    if (!node || node.type !== 'file') return false;
    const buf = buffers[tab.fileId];
    return buf !== undefined && buf !== node.content;
  };

  return (
    <div className="tab-bar" role="tablist" aria-label="Open editors">
      {group.tabs.map((tab) => {
        const active = tab.id === group.activeTabId;
        const dirty = isDirtyTab(tab);
        const title = tabTitle(tab, nodes);
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={active}
            tabIndex={0}
            className={`tab${active ? ' active' : ''}${dirty ? ' dirty' : ''}`}
            title={title}
            onClick={() => useEditor.getState().activateTab(group.id, tab.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') useEditor.getState().activateTab(group.id, tab.id);
            }}
            onAuxClick={(e) => {
              if (e.button === 1) useEditor.getState().closeTab(group.id, tab.id);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              useUi.getState().openContextMenu(e.clientX, e.clientY, [
                { label: 'Close', action: () => useEditor.getState().closeTab(group.id, tab.id) },
                {
                  label: 'Close Others',
                  disabled: group.tabs.length < 2,
                  action: () => {
                    for (const t of group.tabs.filter((t) => t.id !== tab.id)) {
                      useEditor.getState().closeTab(group.id, t.id);
                    }
                  },
                },
                {
                  label: 'Close All',
                  action: () => {
                    for (const t of [...group.tabs]) useEditor.getState().closeTab(group.id, t.id);
                  },
                },
              ]);
            }}
          >
            <TabIcon tab={tab} />
            <span className="tab-label">{title}</span>
            <button
              type="button"
              className="tab-close icon-btn"
              aria-label={`Close ${title}${dirty ? ' (unsaved changes)' : ''}`}
              title={dirty ? 'Close (unsaved changes)' : 'Close'}
              onClick={(e) => {
                e.stopPropagation();
                useEditor.getState().closeTab(group.id, tab.id);
              }}
            >
              {dirty ? <span className="dirty-dot" /> : <X size={13} />}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function EmptyEditor() {
  const shortcuts = [
    { label: 'Quick open file', keys: formatShortcut('Mod+P') },
    { label: 'Command palette', keys: formatShortcut('Mod+Shift+P') },
    { label: 'Search in files', keys: formatShortcut('Mod+Shift+F') },
    { label: 'Run project', keys: formatShortcut('Mod+Shift+B') },
    { label: 'Toggle terminal', keys: 'Ctrl+`' },
  ];
  return (
    <div className="empty-editor">
      <Flame size={40} className="empty-logo" aria-hidden />
      <h2>Forge IDE</h2>
      <p className="muted">Open a file from the Explorer, or:</p>
      <dl className="empty-shortcuts">
        {shortcuts.map((s) => (
          <div key={s.label} className="empty-shortcut-row">
            <dt>{s.label}</dt>
            <dd><kbd>{s.keys}</kbd></dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

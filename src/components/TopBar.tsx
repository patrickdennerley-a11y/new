import { useEffect, useRef, useState } from 'react';
import { Flame, Play, PanelRight, Command } from 'lucide-react';
import { commandById, formatShortcut } from '../app/commands';
import { useActiveProject } from '../stores/workspaceStore';
import { useUi } from '../stores/uiStore';

interface MenuEntry {
  commandId?: string;
  label?: string;
  separator?: boolean;
  action?: () => void;
}

interface MenuDef {
  name: string;
  entries: MenuEntry[];
}

const MENUS: MenuDef[] = [
  {
    name: 'File',
    entries: [
      { commandId: 'file.newFile' },
      { commandId: 'file.newFolder' },
      { separator: true },
      { commandId: 'project.new' },
      { commandId: 'project.newEmpty' },
      { separator: true },
      { commandId: 'file.save' },
      { commandId: 'file.saveAll' },
      { separator: true },
      { commandId: 'project.import' },
      { commandId: 'project.importFolder' },
      { commandId: 'project.export' },
      { separator: true },
      { commandId: 'file.closeTab' },
      { commandId: 'file.reopenClosedTab' },
    ],
  },
  {
    name: 'Edit',
    entries: [
      { commandId: 'edit.undo' },
      { commandId: 'edit.redo' },
      { separator: true },
      { commandId: 'edit.find' },
      { commandId: 'edit.replace' },
      { commandId: 'view.search' },
      { separator: true },
      { commandId: 'edit.toggleComment' },
      { commandId: 'edit.formatDocument' },
    ],
  },
  {
    name: 'Selection',
    entries: [
      { commandId: 'selection.selectAll' },
      { commandId: 'selection.expand' },
      { separator: true },
      { commandId: 'selection.copyLineDown' },
      { commandId: 'selection.moveLineUp' },
      { commandId: 'selection.moveLineDown' },
    ],
  },
  {
    name: 'View',
    entries: [
      { commandId: 'view.commandPalette' },
      { commandId: 'view.quickOpen' },
      { commandId: 'view.goToLine' },
      { separator: true },
      { commandId: 'view.explorer' },
      { commandId: 'view.search' },
      { commandId: 'view.scm' },
      { separator: true },
      { commandId: 'view.toggleSidebar' },
      { commandId: 'view.togglePanel' },
      { commandId: 'view.toggleTerminal' },
      { commandId: 'view.toggleAssistant' },
      { separator: true },
      { commandId: 'view.splitRight' },
      { commandId: 'view.splitDown' },
      { commandId: 'view.moveTabToOtherGroup' },
      { separator: true },
      { commandId: 'view.settings' },
    ],
  },
  {
    name: 'Run',
    entries: [
      { commandId: 'run.project' },
      { commandId: 'run.togglePreview' },
      { commandId: 'run.reloadPreview' },
      { commandId: 'run.openPreviewWindow' },
    ],
  },
  {
    name: 'Help',
    entries: [
      { commandId: 'view.shortcuts' },
      { separator: true },
      {
        label: 'About Forge IDE',
        action: () =>
          useUi.getState().toast(
            'info',
            'Forge IDE — an in-browser code workspace. Projects live in your browser storage; nothing is uploaded.',
          ),
      },
    ],
  },
];

export function TopBar() {
  const project = useActiveProject();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const runCommand = (id: string) => {
    setOpenMenu(null);
    commandById(id)?.run();
  };

  return (
    <header className="topbar">
      <div className="topbar-brand" title="Forge IDE">
        <Flame size={16} className="brand-icon" aria-hidden />
        <span className="brand-name">Forge IDE</span>
        {project && <span className="brand-project" title={`Active project: ${project.name}`}>— {project.name}</span>}
      </div>

      <nav className="menubar" ref={barRef} aria-label="Application menu">
        {MENUS.map((menu) => (
          <div key={menu.name} className="menu-wrap">
            <button
              type="button"
              className={`menu-btn${openMenu === menu.name ? ' open' : ''}`}
              aria-haspopup="menu"
              aria-expanded={openMenu === menu.name}
              onClick={() => setOpenMenu(openMenu === menu.name ? null : menu.name)}
              onMouseEnter={() => { if (openMenu && openMenu !== menu.name) setOpenMenu(menu.name); }}
            >
              {menu.name}
            </button>
            {openMenu === menu.name && (
              <div className="menu-dropdown" role="menu">
                {menu.entries.map((entry, i) => {
                  if (entry.separator) return <div key={i} className="context-menu-separator" role="separator" />;
                  if (entry.commandId) {
                    const cmd = commandById(entry.commandId);
                    if (!cmd) return null;
                    const disabled = cmd.enabled ? !cmd.enabled() : false;
                    return (
                      <button
                        key={entry.commandId}
                        type="button"
                        role="menuitem"
                        className="context-menu-item menu-item"
                        disabled={disabled}
                        onClick={() => runCommand(entry.commandId!)}
                      >
                        <span>{cmd.title}</span>
                        {cmd.key && <span className="menu-shortcut">{cmd.key.split(' ').map(formatShortcut).join(' ')}</span>}
                      </button>
                    );
                  }
                  return (
                    <button key={i} type="button" role="menuitem" className="context-menu-item menu-item"
                      onClick={() => { setOpenMenu(null); entry.action?.(); }}>
                      <span>{entry.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </nav>

      <div className="topbar-actions">
        <button
          type="button"
          className="topbar-action"
          title={`Command Palette (${formatShortcut('Mod+Shift+P')})`}
          onClick={() => useUi.getState().setCommandPalette(true)}
        >
          <Command size={14} aria-hidden />
          <span>Commands</span>
        </button>
        <button
          type="button"
          className="topbar-action topbar-run"
          title={`Run project (${formatShortcut('Mod+Shift+B')})`}
          onClick={() => commandById('run.project')?.run()}
        >
          <Play size={14} aria-hidden />
          <span>Run</span>
        </button>
        <button
          type="button"
          className="topbar-action"
          title={`Toggle preview (${formatShortcut('Mod+Shift+V')})`}
          onClick={() => commandById('run.togglePreview')?.run()}
        >
          <PanelRight size={14} aria-hidden />
          <span>Preview</span>
        </button>
      </div>
    </header>
  );
}

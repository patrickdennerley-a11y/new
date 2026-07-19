import { Puzzle, Code2, Palette, TerminalSquare, GitBranch, Bot } from 'lucide-react';

/**
 * Honest extensions view: this build has no extension marketplace, so this
 * panel documents the built-in capabilities instead of faking one.
 */
const BUILT_INS = [
  { icon: Code2, name: 'Language Support', detail: 'HTML, CSS, JavaScript, TypeScript, JSON, Markdown, Python, XML, YAML, shell, SQL, plain text.' },
  { icon: Palette, name: 'Themes', detail: 'Forge Dark, Midnight and Light — switch in Settings.' },
  { icon: TerminalSquare, name: 'Virtual Terminal', detail: 'Workspace shell with ls, cat, mkdir, rm, echo, open, run and more.' },
  { icon: GitBranch, name: 'Local Version History', detail: 'Snapshot commits, diffs and restore, stored in your browser.' },
  { icon: Bot, name: 'Coding Assistant', detail: 'Chat panel with demo mode; connect an Anthropic-compatible API in Settings.' },
];

export function ExtensionsPanel() {
  return (
    <div className="extensions-panel">
      <div className="sidebar-header">
        <span className="sidebar-title">Extensions</span>
      </div>
      <div className="extensions-note">
        <Puzzle size={15} aria-hidden />
        <p>
          Forge IDE does not support installable third-party extensions — there is no
          marketplace in this local build. The capabilities below are built in.
        </p>
      </div>
      <div className="extensions-list">
        {BUILT_INS.map(({ icon: Icon, name, detail }) => (
          <div key={name} className="extension-card">
            <Icon size={18} className="extension-icon" aria-hidden />
            <div>
              <div className="extension-name">{name} <span className="badge badge-muted">built-in</span></div>
              <div className="extension-detail">{detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

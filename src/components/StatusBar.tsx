import { GitBranch, AlertCircle, AlertTriangle, Zap, ZapOff } from 'lucide-react';
import { useConsole } from '../stores/consoleStore';
import { useEditor, activeTabOf } from '../stores/editorStore';
import { useActiveProject } from '../stores/workspaceStore';
import { useSettings } from '../stores/settingsStore';
import { usePreview } from '../stores/previewStore';
import { useUi } from '../stores/uiStore';
import { languageForFilename, languageLabel, LANGUAGE_CHOICES } from '../services/language';
import type { ContextMenuItem } from '../stores/uiStore';

export function StatusBar() {
  const project = useActiveProject();
  const problems = useConsole((s) => s.problems);
  const cursor = useEditor((s) => s.cursor);
  const groups = useEditor((s) => s.groups);
  const activeGroupId = useEditor((s) => s.activeGroupId);
  const languageOverrides = useEditor((s) => s.languageOverrides);
  const settings = useSettings((s) => s.settings);
  const previewHtml = usePreview((s) => s.html);
  const previewVisible = usePreview((s) => s.visible);

  const activeTab = activeTabOf(groups, activeGroupId);
  const activeNode =
    activeTab?.kind === 'file' && activeTab.fileId ? project?.nodes[activeTab.fileId] : undefined;
  const language =
    activeNode?.type === 'file'
      ? (languageOverrides[activeNode.id] ?? languageForFilename(activeNode.name))
      : null;

  const errors = problems.filter((p) => p.severity === 'error').length;
  const warnings = problems.filter((p) => p.severity === 'warning').length;
  const commits = project?.commits.length ?? 0;

  const pickLanguage = (e: React.MouseEvent) => {
    if (!activeNode || activeNode.type !== 'file') return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const items: ContextMenuItem[] = [
      {
        label: `Auto-detect (${languageLabel(languageForFilename(activeNode.name))})`,
        action: () => useEditor.getState().setLanguageOverride(activeNode.id, null),
      },
      { separator: true },
      ...LANGUAGE_CHOICES.map((l) => ({
        label: l.label,
        action: () => useEditor.getState().setLanguageOverride(activeNode.id, l.id),
      })),
    ];
    useUi.getState().openContextMenu(rect.left, rect.top - 8 - items.length * 24, items);
  };

  const pickTabSize = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    useUi.getState().openContextMenu(rect.left, rect.top - 100, [2, 4, 8].map((n) => ({
      label: `Spaces: ${n}`,
      action: () => useSettings.getState().update({ tabSize: n }),
    })));
  };

  return (
    <footer className="status-bar" role="status" aria-label="Status bar">
      <div className="status-left">
        <button
          type="button"
          className="status-item status-branch"
          title={`Local version history — ${commits} snapshot${commits === 1 ? '' : 's'}. Click to open Source Control. (Not Git.)`}
          onClick={() => useUi.getState().setActivityView('scm')}
        >
          <GitBranch size={12} aria-hidden />
          local·history{commits > 0 ? ` (${commits})` : ''}
        </button>
        <button
          type="button"
          className="status-item"
          title={`${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'} in open files. Click to open Problems.`}
          onClick={() => useUi.getState().showPanelTab('problems')}
        >
          <AlertCircle size={12} className={errors > 0 ? 'sev-error' : ''} aria-hidden /> {errors}
          <AlertTriangle size={12} className={warnings > 0 ? 'sev-warning' : ''} aria-hidden /> {warnings}
        </button>
      </div>
      <div className="status-right">
        {activeNode && (
          <>
            <button
              type="button"
              className="status-item"
              title="Go to line (click)"
              onClick={() => useUi.getState().setGoToLine(true)}
            >
              Ln {cursor.line}, Col {cursor.column}
            </button>
            <button type="button" className="status-item" title="Change indentation" onClick={pickTabSize}>
              Spaces: {settings.tabSize}
            </button>
            <span className="status-item status-static" title="Files are stored as UTF-8 text in browser storage">
              UTF-8
            </span>
            {language && (
              <button type="button" className="status-item" title="Change language mode" onClick={pickLanguage}>
                {languageLabel(language)}
                {activeNode.type === 'file' && languageOverrides[activeNode.id] ? ' (manual)' : ''}
              </button>
            )}
          </>
        )}
        <button
          type="button"
          className="status-item"
          title={
            previewHtml
              ? `Web preview built${previewVisible ? ' and visible' : ' (hidden)'} — click to toggle`
              : 'Web preview not built yet — click to run'
          }
          onClick={() => {
            const p = usePreview.getState();
            if (p.html === null) {
              import('../app/actions').then((a) => a.runProject());
            } else {
              p.setVisible(!p.visible);
            }
          }}
        >
          {previewHtml ? <Zap size={12} className="status-ok" aria-hidden /> : <ZapOff size={12} aria-hidden />}
          {previewHtml ? 'preview ready' : 'preview idle'}
        </button>
      </div>
    </footer>
  );
}

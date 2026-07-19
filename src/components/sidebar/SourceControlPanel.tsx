import { useMemo, useState } from 'react';
import { Check, History, Plus, Minus, RotateCcw, FileDiff } from 'lucide-react';
import { computeChanges } from '../../services/history';
import { useActiveProject, useWorkspace } from '../../stores/workspaceStore';
import { useEditor } from '../../stores/editorStore';
import { commitChanges, openDiffForPath, restoreCommit } from '../../app/actions';

const STATUS_LABEL = { added: 'A', modified: 'M', deleted: 'D' } as const;

export function SourceControlPanel() {
  const project = useActiveProject();
  const buffers = useEditor((s) => s.buffers);
  const stagedPaths = useWorkspace((s) => s.stagedPaths);
  const [message, setMessage] = useState('');

  const changes = useMemo(() => {
    if (!project) return [];
    return computeChanges(project.nodes, project.commits, (fileId, saved) => buffers[fileId] ?? saved);
  }, [project, buffers]);

  if (!project) {
    return <div className="sidebar-empty"><p>No project open.</p></div>;
  }

  const staged = changes.filter((c) => stagedPaths.includes(c.path));
  const unstaged = changes.filter((c) => !stagedPaths.includes(c.path));
  const commits = [...project.commits].reverse();

  const doCommit = () => {
    if (commitChanges(message)) setMessage('');
  };

  return (
    <div className="scm-panel">
      <div className="sidebar-header">
        <span className="sidebar-title">Source Control</span>
        <span className="scm-note" title="Snapshots are stored inside this browser workspace. This is not Git.">
          local history
        </span>
      </div>

      <div className="scm-commit-box">
        <textarea
          className="text-input scm-message"
          placeholder={changes.length > 0 ? 'Commit message' : 'No changes to commit'}
          aria-label="Commit message"
          rows={2}
          value={message}
          disabled={changes.length === 0}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) doCommit();
          }}
        />
        <button
          type="button"
          className="btn btn-primary scm-commit-btn"
          disabled={changes.length === 0}
          title={
            staged.length > 0
              ? `Commit ${staged.length} staged change${staged.length === 1 ? '' : 's'} to local history`
              : 'Commit all changes to local history'
          }
          onClick={doCommit}
        >
          <Check size={14} aria-hidden />
          {staged.length > 0 ? `Commit ${staged.length} staged` : 'Commit all'}
        </button>
      </div>

      {changes.length === 0 ? (
        <p className="scm-empty">No changes since the last snapshot.</p>
      ) : (
        <div className="scm-changes">
          {staged.length > 0 && (
            <>
              <div className="scm-section-title">
                Staged ({staged.length})
                <button type="button" className="icon-btn" title="Unstage all" aria-label="Unstage all"
                  onClick={() => useWorkspace.getState().unstageAll()}>
                  <Minus size={13} />
                </button>
              </div>
              {staged.map((c) => (
                <ChangeRow key={c.path} path={c.path} status={c.status} staged onToggle={() => useWorkspace.getState().toggleStaged(c.path)} />
              ))}
            </>
          )}
          <div className="scm-section-title">
            Changes ({unstaged.length})
            {unstaged.length > 0 && (
              <button type="button" className="icon-btn" title="Stage all changes" aria-label="Stage all changes"
                onClick={() => useWorkspace.getState().stageAll(changes.map((c) => c.path))}>
                <Plus size={13} />
              </button>
            )}
          </div>
          {unstaged.map((c) => (
            <ChangeRow key={c.path} path={c.path} status={c.status} staged={false} onToggle={() => useWorkspace.getState().toggleStaged(c.path)} />
          ))}
        </div>
      )}

      <div className="scm-history">
        <div className="scm-section-title">
          <History size={13} aria-hidden /> Snapshots ({commits.length})
        </div>
        {commits.length === 0 && (
          <p className="scm-empty">No snapshots yet. Commit to create the first one.</p>
        )}
        {commits.map((c) => (
          <div key={c.id} className="scm-commit-row" title={new Date(c.timestamp).toLocaleString()}>
            <div className="scm-commit-info">
              <span className="scm-commit-msg">{c.message}</span>
              <span className="scm-commit-meta">
                {new Date(c.timestamp).toLocaleString()} · {c.files.length} file{c.files.length === 1 ? '' : 's'}
              </span>
            </div>
            <button type="button" className="icon-btn" title={`Restore snapshot "${c.message}"`}
              aria-label={`Restore snapshot ${c.message}`}
              onClick={() => void restoreCommit(c.id)}>
              <RotateCcw size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function ChangeRow({ path, status, staged, onToggle }: {
  path: string;
  status: 'added' | 'modified' | 'deleted';
  staged: boolean;
  onToggle: () => void;
}) {
  return (
    <div className={`scm-change-row status-${status}`}>
      <button
        type="button"
        className="scm-change-main"
        title={`Show diff for ${path}`}
        onClick={() => openDiffForPath(path)}
      >
        <FileDiff size={13} aria-hidden />
        <span className="scm-change-path">{path}</span>
        <span className={`scm-status scm-status-${status}`} title={status}>{STATUS_LABEL[status]}</span>
      </button>
      <button type="button" className="icon-btn" title={staged ? 'Unstage' : 'Stage'}
        aria-label={`${staged ? 'Unstage' : 'Stage'} ${path}`} onClick={onToggle}>
        {staged ? <Minus size={13} /> : <Plus size={13} />}
      </button>
    </div>
  );
}

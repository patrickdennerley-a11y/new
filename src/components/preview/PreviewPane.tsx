import { RefreshCw, ExternalLink, X, PanelTop } from 'lucide-react';
import { usePreview } from '../../stores/previewStore';
import { useEditor } from '../../stores/editorStore';
import { useSettings } from '../../stores/settingsStore';
import { openPreviewInNewWindow, runProject } from '../../app/actions';
import { PreviewFrame } from './PreviewFrame';

/** Side-by-side preview pane shown to the right of the editor. */
export function PreviewPane() {
  const entryPath = usePreview((s) => s.entryPath);
  const lastBuiltAt = usePreview((s) => s.lastBuiltAt);
  const html = usePreview((s) => s.html);
  const autoRefresh = useSettings((s) => s.settings.autoRefreshPreview);

  return (
    <div className="preview-pane" role="region" aria-label="Preview">
      <div className="preview-toolbar">
        <span className="preview-title" title={entryPath ?? undefined}>
          Preview{entryPath ? ` — ${entryPath}` : ''}
        </span>
        {autoRefresh && <span className="badge badge-muted" title="Auto-refresh is enabled in Settings">auto</span>}
        <div className="preview-actions">
          <button type="button" className="icon-btn" title="Rebuild and reload" aria-label="Reload preview"
            onClick={() => runProject(false)}>
            <RefreshCw size={14} />
          </button>
          <button type="button" className="icon-btn" title="Open preview as an editor tab" aria-label="Open preview as editor tab"
            onClick={() => {
              useEditor.getState().openTab('preview');
              usePreview.getState().setVisible(false);
            }}>
            <PanelTop size={14} />
          </button>
          <button type="button" className="icon-btn" title="Open in new window" aria-label="Open preview in new window"
            disabled={html === null}
            onClick={openPreviewInNewWindow}>
            <ExternalLink size={14} />
          </button>
          <button type="button" className="icon-btn" title="Close preview" aria-label="Close preview"
            onClick={() => usePreview.getState().setVisible(false)}>
            <X size={14} />
          </button>
        </div>
      </div>
      <div className="preview-body">
        <PreviewFrame />
      </div>
      {lastBuiltAt && (
        <div className="preview-statusline">built {new Date(lastBuiltAt).toLocaleTimeString()}</div>
      )}
    </div>
  );
}

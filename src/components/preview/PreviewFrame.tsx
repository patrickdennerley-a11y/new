import { useMemo } from 'react';
import { MonitorX } from 'lucide-react';
import { usePreview } from '../../stores/previewStore';

/**
 * Sandboxed iframe rendering the assembled preview document. Console output
 * and runtime errors are forwarded to the IDE via postMessage (bridge is
 * injected by the preview builder; the App-level listener routes messages).
 */
export function PreviewFrame() {
  const html = usePreview((s) => s.html);
  const failure = usePreview((s) => s.failure);
  const buildCount = usePreview((s) => s.buildCount);

  const frame = useMemo(() => {
    if (html === null) return null;
    return (
      <iframe
        key={buildCount}
        className="preview-iframe"
        title="Project preview"
        sandbox="allow-scripts allow-modals allow-forms allow-popups"
        srcDoc={html}
      />
    );
  }, [html, buildCount]);

  if (failure) {
    return (
      <div className="preview-message" role="note">
        <MonitorX size={26} aria-hidden />
        <p>{failure}</p>
      </div>
    );
  }
  if (html === null) {
    return (
      <div className="preview-message">
        <p>No preview yet. Press <strong>Run</strong> to build the project.</p>
      </div>
    );
  }
  return frame;
}

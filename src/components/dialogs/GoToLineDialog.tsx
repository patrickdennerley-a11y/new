import { useEffect, useRef, useState } from 'react';
import { useUi } from '../../stores/uiStore';
import { activeFileId, useEditor } from '../../stores/editorStore';

export function GoToLineDialog() {
  const visible = useUi((s) => s.goToLineVisible);
  const setVisible = useUi((s) => s.setGoToLine);
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (visible) {
      setValue('');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [visible]);

  if (!visible) return null;

  const go = () => {
    const match = value.trim().match(/^(\d+)(?::(\d+))?$/);
    const fileId = activeFileId();
    setVisible(false);
    if (!match || !fileId) return;
    useEditor.getState().setPendingReveal({
      fileId,
      line: Math.max(1, parseInt(match[1], 10)),
      column: match[2] ? Math.max(1, parseInt(match[2], 10)) : 1,
    });
  };

  return (
    <div className="modal-backdrop palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setVisible(false); }}>
      <div className="palette palette-small" role="dialog" aria-modal="true" aria-label="Go to line">
        <input
          ref={inputRef}
          type="text"
          className="palette-input"
          placeholder="Go to line (e.g. 42 or 42:7)"
          aria-label="Line number"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') go();
            if (e.key === 'Escape') setVisible(false);
          }}
        />
      </div>
    </div>
  );
}

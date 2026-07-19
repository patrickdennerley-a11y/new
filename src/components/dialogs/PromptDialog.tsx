import { useEffect, useRef, useState } from 'react';
import { useUi } from '../../stores/uiStore';

export function PromptDialogHost() {
  const request = useUi((s) => s.promptRequest);
  const resolve = useUi((s) => s.resolvePrompt);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!request) return;
    setValue(request.initialValue ?? '');
    setError(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      if (request.selectRange) el.setSelectionRange(request.selectRange[0], request.selectRange[1]);
      else el.select();
    });
  }, [request]);

  if (!request) return null;

  const submit = () => {
    const err = request.validate?.(value) ?? null;
    if (err) {
      setError(err);
      return;
    }
    resolve(value.trim());
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) resolve(null); }}>
      <div className="modal dialog-prompt" role="dialog" aria-modal="true" aria-labelledby="prompt-title">
        <h2 id="prompt-title">{request.title}</h2>
        {request.message && <p className="dialog-message">{request.message}</p>}
        <input
          ref={inputRef}
          type="text"
          className="text-input"
          value={value}
          placeholder={request.placeholder}
          aria-label={request.title}
          aria-invalid={Boolean(error)}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(request.validate?.(e.target.value) ?? null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
            if (e.key === 'Escape') resolve(null);
          }}
        />
        {error && <p className="dialog-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={() => resolve(null)}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={Boolean(request.validate?.(value))}>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { useUi } from '../../stores/uiStore';

export function ConfirmDialogHost() {
  const request = useUi((s) => s.confirmRequest);
  const resolve = useUi((s) => s.resolveConfirm);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (request) confirmRef.current?.focus();
  }, [request]);

  if (!request) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) resolve(false); }}>
      <div className="modal dialog-confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title"
        onKeyDown={(e) => { if (e.key === 'Escape') resolve(false); }}>
        <h2 id="confirm-title">{request.title}</h2>
        <p className="dialog-message">{request.message}</p>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={() => resolve(false)}>
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn ${request.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => resolve(true)}
          >
            {request.confirmLabel ?? 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}

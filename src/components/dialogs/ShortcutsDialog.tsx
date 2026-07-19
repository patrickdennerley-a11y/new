import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { shortcutReference } from '../../app/commands';
import { useUi } from '../../stores/uiStore';

export function ShortcutsDialog() {
  const visible = useUi((s) => s.shortcutsVisible);
  const setVisible = useUi((s) => s.setShortcuts);
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const all = shortcutReference();
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.keys.toLowerCase().includes(q),
    );
  }, [query]);

  if (!visible) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setVisible(false); }}>
      <div className="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title"
        onKeyDown={(e) => { if (e.key === 'Escape') setVisible(false); }}>
        <div className="modal-header">
          <h2 id="shortcuts-title">Keyboard Shortcuts</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => setVisible(false)}>
            <X size={16} />
          </button>
        </div>
        <input
          type="text"
          className="text-input"
          placeholder="Search shortcuts…"
          aria-label="Search shortcuts"
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="shortcuts-table-wrap">
          <table className="shortcuts-table">
            <thead>
              <tr>
                <th>Command</th>
                <th>Category</th>
                <th>Keys</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.category}-${r.title}`}>
                  <td>{r.title}</td>
                  <td>{r.category}</td>
                  <td><kbd>{r.keys}</kbd></td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={3} className="muted">No shortcuts match “{query}”.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

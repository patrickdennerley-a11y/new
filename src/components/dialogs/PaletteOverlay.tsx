import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface PaletteItem {
  id: string;
  label: string;
  detail?: string;
  hint?: string;
  disabled?: boolean;
}

interface Props {
  placeholder: string;
  items: (query: string) => PaletteItem[];
  onPick: (id: string) => void;
  onClose: () => void;
  prefix?: ReactNode;
  emptyText?: string;
}

/** Shared list-with-filter overlay used by the command palette and quick open. */
export function PaletteOverlay({ placeholder, items, onPick, onClose, prefix, emptyText }: Props) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => items(query), [items, query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.children[index] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const pick = (i: number) => {
    const item = filtered[i];
    if (item && !item.disabled) {
      onClose();
      onPick(item.id);
    }
  };

  return (
    <div className="modal-backdrop palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={placeholder}>
        <div className="palette-input-row">
          {prefix}
          <input
            ref={inputRef}
            type="text"
            className="palette-input"
            placeholder={placeholder}
            aria-label={placeholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, filtered.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                pick(index);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
          />
        </div>
        <div className="palette-list" ref={listRef} role="listbox">
          {filtered.length === 0 && (
            <div className="palette-empty">{emptyText ?? 'No matching results'}</div>
          )}
          {filtered.slice(0, 200).map((item, i) => (
            <div
              key={item.id}
              role="option"
              aria-selected={i === index}
              className={`palette-item${i === index ? ' selected' : ''}${item.disabled ? ' disabled' : ''}`}
              onMouseEnter={() => setIndex(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
            >
              <span className="palette-label">{item.label}</span>
              {item.detail && <span className="palette-detail">{item.detail}</span>}
              {item.hint && <span className="palette-hint">{item.hint}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

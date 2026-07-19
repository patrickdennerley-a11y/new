import { useCallback, useRef } from 'react';

interface Props {
  direction: 'horizontal' | 'vertical';
  /** Called with the pointer delta from drag start. */
  onResize: (delta: number) => void;
  onDoubleClick?: () => void;
  ariaLabel: string;
}

/** Draggable splitter bar between panes. */
export function Resizer({ direction, onResize, onDoubleClick, ariaLabel }: Props) {
  const start = useRef(0);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      start.current = direction === 'horizontal' ? e.clientX : e.clientY;
      const el = e.currentTarget;
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
      document.body.style.cursor = direction === 'horizontal' ? 'col-resize' : 'row-resize';

      const move = (ev: PointerEvent) => {
        const pos = direction === 'horizontal' ? ev.clientX : ev.clientY;
        onResize(pos - start.current);
        start.current = pos;
      };
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.classList.remove('dragging');
        document.body.style.cursor = '';
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
    },
    [direction, onResize],
  );

  return (
    <div
      className={`resizer resizer-${direction}`}
      role="separator"
      aria-label={ariaLabel}
      aria-orientation={direction === 'horizontal' ? 'vertical' : 'horizontal'}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
    />
  );
}

import { useEffect, useId, useRef, useState, type ReactNode, type TouchEvent } from 'react';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

const DISMISS_PX = 80;

export function Sheet({ open, ...props }: Props & { open: boolean }) {
  return open ? <OpenSheet {...props} /> : null;
}

function OpenSheet({ title, onClose, children }: Omit<Props, 'open'>) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const start = useRef(0);
  const [drag, setDrag] = useState(0);

  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const onTouchMove = (event: TouchEvent) =>
    setDrag(Math.max(0, (event.touches[0]?.clientY ?? 0) - start.current));

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center">
      <div aria-hidden className="bg-scrim absolute inset-0" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{ transform: `translateY(${drag}px)` }}
        className="rounded-t-sheet bg-surface pb-safe relative max-h-[85dvh] w-full max-w-[480px] overflow-y-auto p-4"
      >
        <div
          className="touch-none"
          onTouchStart={(event) => (start.current = event.touches[0]?.clientY ?? 0)}
          onTouchMove={onTouchMove}
          onTouchEnd={() => (drag > DISMISS_PX ? onClose() : setDrag(0))}
        >
          <div aria-hidden className="bg-border mx-auto mb-2 h-1 w-9 rounded-full" />
          <div className="flex items-center justify-between">
            <h2 id={titleId} className="text-headline">
              {title}
            </h2>
            <button type="button" onClick={onClose} className="text-text-2 min-h-11 min-w-11">
              Close
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

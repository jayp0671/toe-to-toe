import { QueryClientContext } from '@tanstack/react-query';
import { useContext, useEffect, useState } from 'react';

const PULL_PX = 80;
const SHORTCUT = `shortcuts://run-shortcut?name=${encodeURIComponent('Toe to Toe Sync')}`;

/** Pull down at the top of any screen to reload it, with an offer to sync (Appendix B4). */
export function PullToRefresh() {
  const client = useContext(QueryClientContext);
  const [offer, setOffer] = useState(false);
  useEffect(() => {
    let start: number | null = null;
    let pulled = 0;
    const down = (e: TouchEvent) => {
      // Not inside a sheet, which drags itself.
      const inSheet = e.target instanceof Element && e.target.closest('[role="dialog"]');
      start = window.scrollY <= 0 && !inSheet ? (e.touches[0]?.clientY ?? null) : null;
      pulled = 0;
    };
    const move = (e: TouchEvent) => {
      if (start !== null) pulled = (e.touches[0]?.clientY ?? start) - start;
    };
    const up = () => {
      if (start !== null && pulled > PULL_PX) {
        void client?.invalidateQueries();
        setOffer(true);
      }
      start = null;
    };
    window.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', up);
    return () => {
      window.removeEventListener('touchstart', down);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up);
    };
  }, [client]);
  useEffect(() => {
    if (!offer) return;
    const timer = setTimeout(() => setOffer(false), 5_000);
    return () => clearTimeout(timer);
  }, [offer]);
  if (!offer) return null;
  return (
    <p
      role="status"
      className="rounded-card bg-surface-2 fixed inset-x-4 bottom-[calc(57px+env(safe-area-inset-bottom))] z-10 mx-auto flex max-w-[448px] items-center justify-between px-4"
    >
      Refreshed.
      <a href={SHORTCUT} className="text-accent-text flex min-h-11 items-center font-semibold">
        Sync now
      </a>
    </p>
  );
}

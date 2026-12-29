import { systemClock } from '@t2t/engine';
import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  // navigator.onLine can lag the events (and never changes in tests), so keep our own flag.
  const set = (value: boolean) => () => {
    online = value;
    since = systemClock.now().toFormat('h:mm a', { locale: 'en-US' });
    onChange();
  };
  const up = set(true);
  const down = set(false);
  window.addEventListener('online', up);
  window.addEventListener('offline', down);
  return () => {
    window.removeEventListener('online', up);
    window.removeEventListener('offline', down);
  };
}
let online = typeof navigator === 'undefined' || navigator.onLine;
/** When the data on screen was last fresh. */
let since = '';

export function OfflineBanner() {
  const isOnline = useSyncExternalStore(subscribe, () => online);
  if (isOnline) return null;
  return (
    <p role="status" className="bg-surface-2 text-warn text-footnote px-4 py-2 text-center">
      Offline: showing {since ? `${since} data` : 'saved data'}
    </p>
  );
}

export type SyncTone = 'fresh' | 'aging' | 'stale';

const HOUR = 3_600_000;
const DOTS: Record<SyncTone, string> = { fresh: 'bg-win', aging: 'bg-warn', stale: 'bg-loss' };

/** Green under 3 h, amber 3–12 h, red over 12 h or never (docs/PLAN.md Appendix B5). */
export function syncChipState(
  lastSyncedAt: string | null,
  now: string,
): { tone: SyncTone; label: string } {
  if (!lastSyncedAt) return { tone: 'stale', label: 'Never synced' };
  const age = Math.max(0, Date.parse(now) - Date.parse(lastSyncedAt));
  const minutes = Math.floor(age / 60_000);
  const hours = Math.floor(age / HOUR);
  const ago =
    minutes < 1
      ? 'just now'
      : minutes < 60
        ? `${minutes} min ago`
        : hours < 24
          ? `${hours} h ago`
          : `${Math.floor(hours / 24)} d ago`;
  const tone = age < 3 * HOUR ? 'fresh' : age <= 12 * HOUR ? 'aging' : 'stale';
  return { tone, label: `Synced ${ago}` };
}

interface Props {
  lastSyncedAt: string | null;
  now: string;
  onClick?: () => void;
}

export function SyncChip({ lastSyncedAt, now, onClick }: Props) {
  const { tone, label } = syncChipState(lastSyncedAt, now);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}. Open sync health`}
      className="text-footnote text-text-2 inline-flex min-h-11 items-center gap-2"
    >
      <span aria-hidden className={`size-2 rounded-full ${DOTS[tone]}`} />
      {label}
    </button>
  );
}

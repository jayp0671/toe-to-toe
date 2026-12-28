const STATUSES = {
  live: { label: 'Live', tone: 'text-text' },
  finalizing: { label: 'Finalizing', tone: 'text-warn' },
  final: { label: 'Final', tone: 'text-text-2' },
  review: { label: 'Review', tone: 'text-modifier' },
  bye: { label: 'Bye', tone: 'text-text-2' },
  rest: { label: 'Rest', tone: 'text-text-2' },
} as const;

export type Status = keyof typeof STATUSES;

export function StatusPill({ status }: { status: Status }) {
  const { label, tone } = STATUSES[status];
  return (
    <span
      className={`text-caption bg-surface-2 inline-flex items-center gap-1 rounded-full px-2 py-1 ${tone}`}
    >
      {status === 'live' && (
        <span aria-hidden className="bg-win size-2 animate-pulse rounded-full" />
      )}
      {label}
    </span>
  );
}

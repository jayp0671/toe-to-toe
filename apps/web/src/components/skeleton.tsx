export function Skeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="rounded-card bg-surface-2 h-20 animate-pulse"
    />
  );
}

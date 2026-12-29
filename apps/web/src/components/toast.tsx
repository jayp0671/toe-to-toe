/** Positioned above the tab bar by its parent (docs/PLAN.md Appendix B4). */
export function Toast({ message, tone = 'info' }: { message: string; tone?: 'info' | 'error' }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-card bg-surface-2 shadow-card text-callout px-4 py-3 ${tone === 'error' ? 'text-loss' : 'text-text'}`}
    >
      {message}
    </p>
  );
}

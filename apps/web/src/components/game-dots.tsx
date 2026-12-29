/** Best-of-3 series: a filled dot per win, outlined for the wins still needed. */
export function GameDots({ wins }: { wins: number }) {
  return (
    <span role="img" aria-label={`${wins} ${wins === 1 ? 'win' : 'wins'}`} className="flex gap-1">
      {[0, 1].map((i) => (
        <span
          key={i}
          className={`border-accent-text size-3 rounded-full border-2 ${i < wins ? 'bg-accent-text' : ''}`}
        />
      ))}
    </span>
  );
}

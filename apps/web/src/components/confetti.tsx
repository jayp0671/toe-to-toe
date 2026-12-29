const COLORS = ['bg-accent', 'bg-you', 'bg-opponent', 'bg-win', 'bg-modifier'];

/** A short decorative shower. Not shown under reduced motion. */
export function Confetti() {
  return (
    <div
      aria-hidden
      data-testid="confetti"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden"
    >
      {Array.from({ length: 40 }, (_, i) => (
        <span
          key={i}
          className={`absolute top-0 h-3 w-2 ${COLORS[i % COLORS.length]}`}
          style={{
            left: `${(i * 37) % 100}%`,
            animation: `confetti-fall ${2 + (i % 5) * 0.4}s ease-in ${(i % 8) * 0.15}s both`,
          }}
        />
      ))}
    </div>
  );
}

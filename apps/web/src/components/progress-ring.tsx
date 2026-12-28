const GOAL = 10_000;
const RADIUS = 85;
const LENGTH = 2 * Math.PI * RADIUS;

export function ProgressRing({ steps }: { steps: number }) {
  const percent = Math.floor((steps * 100) / GOAL);
  const count = steps.toLocaleString('en-US');
  return (
    <div
      role="img"
      aria-label={`${count} steps, ${percent} percent of 10,000`}
      className="relative mx-auto size-48"
    >
      <svg viewBox="0 0 180 180" aria-hidden className="size-full -rotate-90">
        <circle
          cx="90"
          cy="90"
          r={RADIUS}
          fill="none"
          strokeWidth="10"
          className="stroke-surface-2"
        />
        <circle
          cx="90"
          cy="90"
          r={RADIUS}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - Math.min(steps / GOAL, 1))}
          className="stroke-accent transition-all duration-200 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-score">{count}</span>
        <span className="text-footnote text-text-2">steps</span>
        {steps > GOAL && (
          <span className="text-footnote text-accent-text">
            +{(steps - GOAL).toLocaleString('en-US')}
          </span>
        )}
      </div>
    </div>
  );
}

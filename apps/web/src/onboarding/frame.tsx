import type { ReactNode } from 'react';

const STEPS = 9;

/** One onboarding screen with progress dots (docs/PLAN.md Appendix B7). `step` is 1–9. */
export function Frame({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="pt-safe px-safe pb-safe mx-auto flex min-h-dvh max-w-[480px] flex-col gap-3 p-4">
      <div
        role="img"
        aria-label={`Step ${step} of ${STEPS}`}
        className="flex justify-center gap-2 py-2"
      >
        {Array.from({ length: STEPS }, (_, i) => (
          <span
            key={i}
            className={`size-2 rounded-full ${i < step ? 'bg-accent' : 'bg-surface-2'}`}
          />
        ))}
      </div>
      <h1 className="text-title">{title}</h1>
      {children}
    </main>
  );
}

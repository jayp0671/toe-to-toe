import { scoreDay, type ScoringInput } from './scoring.ts';

/** More than the cap: beyond this, extra steps can't add points. */
const LIMIT = 60_000;

/** The fewest extra steps, walked at `now`, that put this day's score above `target`. */
export function stepsToLead(input: ScoringInput, target: number, now: string): number | null {
  const beats = (extra: number) =>
    scoreDay({ ...input, hours: [...input.hours, { hourStartUtc: now, steps: extra }] })
      .totalHundredths > target;
  if (beats(0)) return 0;
  if (!beats(LIMIT)) return null;
  // More steps never lower a score, so search by halving.
  let low = 0;
  let high = LIMIT;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (beats(mid)) high = mid;
    else low = mid;
  }
  return high;
}

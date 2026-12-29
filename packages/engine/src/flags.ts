/** Automatic day flags and the crew vote (docs/PLAN.md §5.10). */
export const FLAG_DAY_STEPS = 40_000;
export const FLAG_HOUR_STEPS = 12_000;
export const FLAG_HISTORY_DAYS = 7;

export type FlagReason = 'over_40k' | 'over_average' | 'hour_over_12k';

export function flagReasons(day: {
  steps: number;
  maxHour: number;
  /** Step totals of the player's days in the 30 days before this one. */
  history: readonly number[];
}): FlagReason[] {
  const reasons: FlagReason[] = [];
  if (day.steps > FLAG_DAY_STEPS) reasons.push('over_40k');
  const total = day.history.reduce((a, b) => a + b, 0);
  // steps > 2.5 × (total / days), in integers.
  if (day.history.length >= FLAG_HISTORY_DAYS && day.steps * day.history.length * 2 > total * 5)
    reasons.push('over_average');
  if (day.maxHour > FLAG_HOUR_STEPS) reasons.push('hour_over_12k');
  return reasons;
}

/** Voided when more than half of the other active players vote void. */
export const voidsDay = (voidVotes: number, otherPlayers: number): boolean =>
  voidVotes * 2 > otherPlayers;

import type { DateTime } from 'luxon';
import { scoreTotals } from './scoring.ts';
import { localDateOf, type LocalDate } from './time.ts';

/** Daily leaderboard (docs/PLAN.md §7.1): everyone ranked over their own local dates. */
export type Period = 'today' | 'yesterday' | 'week' | 'month';

export interface Player {
  id: string;
  name: string;
  tz: string;
}

export interface StepDay {
  user_id: string;
  local_date: LocalDate;
  steps: number;
}

export type Ranked<P extends Player> = P & { rank: number; steps: number; points: number };

/** First and last local date (inclusive) of the period in `tz`. Weeks start on Monday. */
export function periodRange(
  period: Period,
  now: DateTime<true>,
  tz: string,
): [LocalDate, LocalDate] {
  // localDateOf rejects an unknown zone, so the casts only narrow Luxon's validity type.
  const today = now.setZone(tz) as DateTime<true>;
  const iso = (d: DateTime<true>) => localDateOf(d, tz);
  if (period === 'yesterday') {
    const yesterday = iso(today.minus({ days: 1 }));
    return [yesterday, yesterday];
  }
  const start = period === 'today' ? today : (today.startOf(period) as DateTime<true>);
  return [iso(start), iso(today)];
}

export function rankLeaderboard<P extends Player>(
  players: readonly P[],
  days: readonly StepDay[],
  period: Period,
  now: DateTime<true>,
): Ranked<P>[] {
  const totals = players.map((player) => {
    const [from, to] = periodRange(period, now, player.tz);
    const mine = days.filter(
      (d) => d.user_id === player.id && d.local_date >= from && d.local_date <= to,
    );
    return {
      ...player,
      steps: mine.reduce((sum, d) => sum + d.steps, 0),
      points: mine.reduce((sum, d) => sum + scoreTotals(d.steps, 0).totalHundredths, 0),
    };
  });
  totals.sort((a, b) => b.steps - a.steps || a.name.localeCompare(b.name));
  return totals.map((row) => ({
    ...row,
    rank: totals.findIndex((other) => other.steps === row.steps) + 1,
  }));
}

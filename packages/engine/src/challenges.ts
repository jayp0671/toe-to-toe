import { DateTime } from 'luxon';
import { scoreTotals, STEP_CAP } from './scoring.ts';
import type { ChallengeRules } from './schemas/challenge.ts';
import type { ScoringConfig } from './schemas/scoring.ts';
import { isLocked, type InstantInput, type LocalDate } from './time.ts';

/**
 * Race, King of the Hill, First to X, Personal Best, Team Battle and Survival (docs/PLAN.md §7.2).
 * Same scoring engine as Fantasy, no modifiers, locked days only. The Consolation Race is computed
 * with the playoffs.
 */

export type ChallengeType =
  'race' | 'king_of_the_hill' | 'first_to_x' | 'personal_best' | 'team_battle' | 'survival';
export const CHALLENGE_MAX_DAYS = 14;

export interface ChallengeEntry {
  playerId: string;
  /** Home zone, frozen when the player accepted. */
  tz: string;
  /** First home-zone date the player no longer takes part, or null. */
  leftOn: LocalDate | null;
  /** Team Battle. */
  team?: number | null;
  /** Personal Best: their usual daily steps, from `personalBaseline`. */
  baseline?: number | null;
}

export interface ChallengeInput {
  type: ChallengeType;
  startDate: LocalDate;
  endDate: LocalDate;
  config: ScoringConfig;
  rules?: ChallengeRules;
  /** Accepted players only. */
  entries: readonly ChallengeEntry[];
  days: readonly {
    playerId: string;
    date: LocalDate;
    steps: number;
    flights: number;
    voided: boolean;
  }[];
  now: InstantInput;
}

export interface ChallengeStanding {
  playerId: string;
  points: number;
  steps: number;
  crowns: number;
  /** Survival only. */
  lives: number | null;
  /** Null for a player who left: they are listed last and cannot win. */
  rank: number | null;
}

export interface ChallengeResult {
  standings: ChallengeStanding[];
  days: { playerId: string; date: LocalDate; points: number; steps: number }[];
  /** King of the Hill: one entry per decided day. */
  crowns: { date: LocalDate; holders: string[] }[];
  reigns: { playerId: string; from: LocalDate; to: LocalDate; days: number }[];
  complete: boolean;
  /** Several players on a full tie; empty until complete. */
  winners: string[];
}

export function challengeDates(startDate: LocalDate, endDate: LocalDate): LocalDate[] {
  const dates: LocalDate[] = [];
  let day = DateTime.fromISO(startDate, { zone: 'utc' });
  for (; day.isValid && day.toISODate() <= endDate; day = day.plus({ days: 1 })) {
    dates.push(day.toISODate());
  }
  return dates;
}

const BASELINE_FLOOR = 1_000;
const BASELINE_DEFAULT = 10_000;

/** Integer division, rounded half up. */
const divide = (a: number, b: number) => Math.floor((2 * a + b) / (2 * b));

/**
 * Personal Best's "your own 30-day average": the days with data in the 30 before the start, voided
 * ones left out. A floor keeps a near-empty history from winning; no history counts as 10,000.
 */
export function personalBaseline(history: readonly number[]): number {
  if (history.length === 0) return BASELINE_DEFAULT;
  const sum = history.reduce((a, b) => a + b, 0);
  return Math.max(BASELINE_FLOOR, divide(sum, history.length));
}

const takesPart = (e: ChallengeEntry, date: LocalDate) => e.leftOn === null || date < e.leftOn;

export function computeChallenge(input: ChallengeInput): ChallengeResult {
  const { type, config, entries, now } = input;
  const dates = challengeDates(input.startDate, input.endDate);
  const stored = new Map(input.days.map((d) => [`${d.playerId}|${d.date}`, d]));

  let days: ChallengeResult['days'] = [];
  for (const date of dates) {
    for (const e of entries) {
      if (!takesPart(e, date) || !isLocked(date, e.tz, now)) continue;
      const day = stored.get(`${e.playerId}|${date}`);
      // A voided day counts for nothing; a missing one is a day of zero steps.
      const score = day?.voided ? null : scoreTotals(day?.steps ?? 0, day?.flights ?? 0, config);
      const steps = score?.steps ?? 0;
      const points =
        type === 'personal_best'
          ? divide(Math.min(steps, STEP_CAP) * 10_000, e.baseline ?? BASELINE_DEFAULT)
          : (score?.totalHundredths ?? 0);
      days.push({ playerId: e.playerId, date, points, steps });
    }
  }

  const lockedForAll = (date: LocalDate) =>
    entries.every((e) => !takesPart(e, date) || isLocked(date, e.tz, now));
  const left = (e: ChallengeEntry) => e.leftOn !== null && e.leftOn <= input.endDate;

  // First to X and Survival can be decided early: the date after which nothing counts.
  let decidedOn: LocalDate | null = null;
  const reachedOn = new Map<string, LocalDate>();
  const lives = new Map<string, number>();
  const outOn = new Map<string, LocalDate>();
  const target = input.rules?.target;
  if (type === 'first_to_x' && target) {
    const running = new Map<string, number>();
    for (const date of dates) {
      if (!lockedForAll(date)) break;
      for (const d of days.filter((x) => x.date === date)) {
        const total = (running.get(d.playerId) ?? 0) + d[target.unit];
        running.set(d.playerId, total);
        const entry = entries.find((e) => e.playerId === d.playerId);
        if (total >= target.value && entry && !left(entry)) reachedOn.set(d.playerId, date);
      }
      if (reachedOn.size > 0) {
        decidedOn = date;
        break;
      }
    }
  }
  if (type === 'survival') {
    const minimum = input.rules?.minimumSteps ?? 5_000;
    for (const e of entries) lives.set(e.playerId, input.rules?.lives ?? 3);
    for (const date of dates) {
      if (!lockedForAll(date)) break;
      for (const d of days.filter((x) => x.date === date)) {
        const remaining = lives.get(d.playerId) ?? 0;
        if (remaining === 0 || d.steps >= minimum) continue;
        lives.set(d.playerId, remaining - 1);
        if (remaining === 1) outOn.set(d.playerId, date);
      }
      const alive = entries.filter((e) => !left(e) && (lives.get(e.playerId) ?? 0) > 0);
      if (entries.length > 1 && alive.length <= 1) {
        decidedOn = date;
        break;
      }
    }
  }
  if (decidedOn) {
    const last = decidedOn;
    days = days.filter((d) => d.date <= last);
  }

  const crowns: ChallengeResult['crowns'] = [];
  if (type === 'king_of_the_hill') {
    for (const date of dates) {
      // Decided once the day has locked for everyone still in it.
      if (!entries.every((e) => !takesPart(e, date) || isLocked(date, e.tz, now))) break;
      const scores = days.filter((d) => d.date === date);
      const [top] = [...scores].sort((a, b) => b.points - a.points || b.steps - a.steps);
      const holders =
        top && top.steps > 0
          ? scores
              .filter((d) => d.points === top.points && d.steps === top.steps)
              .map((d) => d.playerId)
              .sort()
          : [];
      crowns.push({ date, holders });
    }
  }

  const reigns: ChallengeResult['reigns'] = [];
  const open = new Map<string, ChallengeResult['reigns'][number]>();
  for (const { date, holders } of crowns) {
    for (const playerId of [...open.keys()]) {
      if (!holders.includes(playerId)) open.delete(playerId);
    }
    for (const playerId of holders) {
      const reign = open.get(playerId);
      if (reign) {
        reign.to = date;
        reign.days += 1;
      } else {
        const started = { playerId, from: date, to: date, days: 1 };
        open.set(playerId, started);
        reigns.push(started);
      }
    }
  }

  const complete = decidedOn !== null || dates.every(lockedForAll);

  const totals = entries.map((e) => {
    const own = days.filter((d) => d.playerId === e.playerId);
    const steps = own.reduce((sum, d) => sum + d.steps, 0);
    const points =
      type === 'personal_best'
        ? own.length === 0
          ? 0
          : divide(
              own.reduce((sum, d) => sum + Math.min(d.steps, STEP_CAP), 0) * 10_000,
              (e.baseline ?? BASELINE_DEFAULT) * own.length,
            )
        : own.reduce((sum, d) => sum + d.points, 0);
    return {
      playerId: e.playerId,
      points,
      steps,
      crowns: crowns.filter((c) => c.holders.includes(e.playerId)).length,
      lives: type === 'survival' ? (lives.get(e.playerId) ?? 0) : null,
      left: left(e),
      team: e.team ?? 1,
    };
  });
  type Total = (typeof totals)[number];

  const teamSum = (team: number, key: 'points' | 'steps') =>
    totals.filter((t) => t.team === team).reduce((sum, t) => sum + t[key], 0);
  const reached = (t: Total) => reachedOn.get(t.playerId) ?? '9999-12-31';
  const survived = (t: Total) => outOn.get(t.playerId) ?? '9999-12-31';
  const byType = (a: Total, b: Total): number => {
    switch (type) {
      case 'team_battle':
        // Team mates share a rank.
        return (
          teamSum(b.team, 'points') - teamSum(a.team, 'points') ||
          teamSum(b.team, 'steps') - teamSum(a.team, 'steps')
        );
      case 'first_to_x': {
        const unit = target?.unit ?? 'points';
        return reached(a).localeCompare(reached(b)) || b[unit] - a[unit] || b.steps - a.steps;
      }
      case 'survival':
        return (
          (b.lives ?? 0) - (a.lives ?? 0) ||
          survived(b).localeCompare(survived(a)) ||
          b.points - a.points ||
          b.steps - a.steps
        );
      default:
        return b.crowns - a.crowns || b.points - a.points || b.steps - a.steps;
    }
  };
  const compare = (a: Total, b: Total) => Number(a.left) - Number(b.left) || byType(a, b);
  totals.sort((a, b) => compare(a, b) || a.playerId.localeCompare(b.playerId));
  const standings = totals.map((total) => {
    const { playerId, points, steps, crowns: won, lives: remaining } = total;
    const rank = total.left ? null : 1 + totals.filter((o) => compare(o, total) < 0).length;
    return { playerId, points, steps, crowns: won, lives: remaining, rank };
  });

  // A challenge needs someone besides the creator; some types also need something to have happened.
  const contested =
    type === 'first_to_x'
      ? reachedOn.size > 0
      : type === 'team_battle'
        ? new Set(totals.filter((t) => !t.left).map((t) => t.team)).size > 1
        : true;

  return {
    standings,
    days,
    crowns,
    reigns,
    complete,
    winners:
      complete && contested && entries.length > 1
        ? standings.filter((s) => s.rank === 1).map((s) => s.playerId)
        : [],
  };
}

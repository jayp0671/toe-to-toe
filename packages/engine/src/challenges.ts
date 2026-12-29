import { DateTime } from 'luxon';
import { scoreTotals } from './scoring.ts';
import type { ScoringConfig } from './schemas/scoring.ts';
import { isLocked, type InstantInput, type LocalDate } from './time.ts';

/**
 * Race and King of the Hill (docs/PLAN.md §7.2). Same scoring engine as Fantasy, no modifiers, locked
 * days only. The Consolation Race is computed with the playoffs.
 */

export type ChallengeType = 'race' | 'king_of_the_hill';
export const CHALLENGE_MAX_DAYS = 14;

export interface ChallengeEntry {
  playerId: string;
  /** Home zone, frozen when the player accepted. */
  tz: string;
  /** First home-zone date the player no longer takes part, or null. */
  leftOn: LocalDate | null;
}

export interface ChallengeInput {
  type: ChallengeType;
  startDate: LocalDate;
  endDate: LocalDate;
  config: ScoringConfig;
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

const takesPart = (e: ChallengeEntry, date: LocalDate) => e.leftOn === null || date < e.leftOn;

export function computeChallenge(input: ChallengeInput): ChallengeResult {
  const { type, config, entries, now } = input;
  const dates = challengeDates(input.startDate, input.endDate);
  const stored = new Map(input.days.map((d) => [`${d.playerId}|${d.date}`, d]));

  const days: ChallengeResult['days'] = [];
  for (const date of dates) {
    for (const e of entries) {
      if (!takesPart(e, date) || !isLocked(date, e.tz, now)) continue;
      const day = stored.get(`${e.playerId}|${date}`);
      // A voided day counts for nothing; a missing one is a day of zero steps.
      const score = day?.voided ? null : scoreTotals(day?.steps ?? 0, day?.flights ?? 0, config);
      days.push({
        playerId: e.playerId,
        date,
        points: score?.totalHundredths ?? 0,
        steps: score?.steps ?? 0,
      });
    }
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

  const complete = entries.every((e) =>
    dates.every((date) => !takesPart(e, date) || isLocked(date, e.tz, now)),
  );

  const totals = entries.map((e) => {
    const own = days.filter((d) => d.playerId === e.playerId);
    return {
      playerId: e.playerId,
      points: own.reduce((sum, d) => sum + d.points, 0),
      steps: own.reduce((sum, d) => sum + d.steps, 0),
      crowns: crowns.filter((c) => c.holders.includes(e.playerId)).length,
      left: e.leftOn !== null && e.leftOn <= input.endDate,
    };
  });
  type Total = (typeof totals)[number];
  const compare = (a: Total, b: Total) =>
    Number(a.left) - Number(b.left) ||
    b.crowns - a.crowns ||
    b.points - a.points ||
    b.steps - a.steps;
  totals.sort((a, b) => compare(a, b) || a.playerId.localeCompare(b.playerId));
  const standings = totals.map(({ left, ...total }) => ({
    ...total,
    rank: left ? null : 1 + totals.filter((o) => compare(o, { ...total, left }) < 0).length,
  }));

  return {
    standings,
    days,
    crowns,
    reigns,
    complete,
    // A challenge needs someone besides the creator.
    winners:
      complete && entries.length > 1
        ? standings.filter((s) => s.rank === 1).map((s) => s.playerId)
        : [],
  };
}

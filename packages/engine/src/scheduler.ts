import { DateTime } from 'luxon';
import { seededRandom, shuffle } from './random.ts';
import type { LocalDate } from './time.ts';

/** Season scheduler (docs/PLAN.md §6). */

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;
/** A short first season needs at least this many regular-season days (§5.8). */
export const MIN_REGULAR_DAYS = 7;

export interface SeasonShape {
  regularDays: number;
  restDays: number;
  playoffDays: number;
  games: number;
  byes: number;
  threeByeDays: number;
}

export interface SeasonDay {
  date: LocalDate;
  games: [string, string][];
  byes: string[];
}

export interface Season {
  regularDays: number;
  restDays: number;
  playoffDays: number;
  /** Regular-season days only; rest days then playoffs follow them to the end of the month. */
  days: SeasonDay[];
  perPlayer: Record<string, { games: number; byes: number }>;
}

/**
 * Day counts for a crew: most head-to-head games, then fewest byes, then fewest three-bye days.
 * At least one rest day and the playoffs must fit. Null when fewer than 7 regular days fit.
 */
export function seasonShape(players: number, days: number): SeasonShape | null {
  if (players < MIN_PLAYERS || players > MAX_PLAYERS) return null;
  const playoffDays = players <= 5 ? 3 : 6;
  const max = days - playoffDays - 1;
  if (max < MIN_REGULAR_DAYS) return null;
  const shape = (regularDays: number, byes: number, threeByeDays: number): SeasonShape => ({
    regularDays,
    restDays: days - playoffDays - regularDays,
    playoffDays,
    games: regularDays - byes,
    byes,
    threeByeDays,
  });
  if (players % 2 === 0) return shape(max, 0, 0);

  let best: SeasonShape | null = null;
  for (let byes = 1; byes <= Math.ceil(max / players) + 2; byes++) {
    // Total byes = one per day, plus two more on each three-bye day.
    const threeByeDays = Math.max(0, Math.ceil((players * byes - max) / 2));
    const regularDays = players * byes - 2 * threeByeDays;
    if (regularDays < MIN_REGULAR_DAYS || threeByeDays > regularDays / 2) continue;
    // Ascending byes, so a tie on games keeps the fewer byes.
    if (!best || regularDays - byes > best.games) best = shape(regularDays, byes, threeByeDays);
  }
  return best;
}

/** One round of the circle method. `null` marks the bye in an odd crew. */
type Round = [string | null, string | null][];

function circleRounds(players: readonly string[]): Round[] {
  const seats: (string | null)[] = players.length % 2 ? [...players, null] : [...players];
  const [fixed = null, ...ring] = seats;
  return ring.map((_, turn) => {
    const order = [fixed, ...ring.slice(turn), ...ring.slice(0, turn)];
    return Array.from({ length: order.length / 2 }, (_, i): [string | null, string | null] => [
      order[i] ?? null,
      order[order.length - 1 - i] ?? null,
    ]);
  });
}

interface DayPlan {
  games: [string, string][];
  byes: string[];
}

const toPlan = (round: Round): DayPlan => {
  const plan: DayPlan = { games: [], byes: [] };
  for (const [a, b] of round) {
    if (a !== null && b !== null) plan.games.push([a, b]);
    else plan.byes.push((a ?? b) as string);
  }
  return plan;
};

/**
 * Turn games into three-bye days until every player has `byes` byes. A game is only dropped from a
 * pair that meets once more than the others, after the first full cycle, so meetings stay even.
 * Returns false when this rotation has no valid choice.
 */
function dropGames(
  plan: DayPlan[],
  players: readonly string[],
  byes: number,
  threeByeDays: number,
  next: () => number,
): boolean {
  const need = new Map(
    players.map((p) => [p, byes - plan.filter((day) => day.byes.includes(p)).length]),
  );
  if ([...need.values()].some((n) => n < 0)) return false;
  const cycle = players.length;
  const extra = plan.length % cycle;
  const eligible = new Set(
    plan.slice(0, extra || cycle).flatMap((day) => day.games.map((g) => g.join('|'))),
  );
  const firstDroppable = plan.length > cycle ? cycle : 0;
  // Some short seasons have fewer later days than three-bye days. Day 1 can then take one too:
  // the pair meets again in the second cycle's first round, so nobody repeats an opponent early.
  const useDayOne = threeByeDays > Math.floor(plan.length / cycle - 1) * (extra || cycle) + extra;
  const candidates = shuffle(
    plan.flatMap((day, index) =>
      index < firstDroppable && !(useDayOne && index === 0)
        ? []
        : day.games.filter((g) => eligible.has(g.join('|'))).map((game) => ({ index, game })),
    ),
    next,
  );
  const hasBye = (index: number, p: string) => plan[index]?.byes.includes(p) ?? false;
  const used = new Set<string>();

  const place = (left: number): boolean => {
    const first = players.find((p) => (need.get(p) ?? 0) > 0);
    if (left === 0) return first === undefined;
    if (first === undefined) return false;
    for (const { index, game } of candidates) {
      const day = plan[index] as DayPlan;
      const [a, b] = game;
      const pair = game.join('|');
      if (
        !game.includes(first) ||
        used.has(pair) ||
        day.byes.length > 1 ||
        game.some((p) => !need.get(p) || hasBye(index - 1, p) || hasBye(index + 1, p))
      ) {
        continue;
      }
      const before = { ...day };
      day.games = day.games.filter((g) => g !== game);
      day.byes = [...day.byes, a, b];
      used.add(pair);
      need.set(a, (need.get(a) as number) - 1);
      need.set(b, (need.get(b) as number) - 1);
      if (place(left - 1)) return true;
      plan[index] = before;
      used.delete(pair);
      need.set(a, (need.get(a) as number) + 1);
      need.set(b, (need.get(b) as number) + 1);
    }
    return false;
  };
  return place(threeByeDays);
}

export interface SeasonInput {
  players: readonly string[];
  /** First game date. The 1st, or later for a short first season. */
  monthStart: LocalDate;
  /** Days from `monthStart` to the end of the month. */
  daysInMonth: number;
  seed: string;
}

export function buildSeason({ players, monthStart, daysInMonth, seed }: SeasonInput): Season {
  const shape = seasonShape(players.length, daysInMonth);
  if (!shape || new Set(players).size !== players.length) {
    throw new RangeError(`No schedule for ${players.length} players in ${daysInMonth} days`);
  }
  const { regularDays, restDays, playoffDays, games, byes, threeByeDays } = shape;
  const start = DateTime.fromISO(monthStart, { zone: 'utc' });
  if (!start.isValid) throw new RangeError(`Bad date ${monthStart}`);

  for (let attempt = 0; attempt < 1000; attempt++) {
    const next = seededRandom(`${seed}|${attempt}`);
    const order = shuffle([...players].sort(), next);
    const rounds = shuffle(circleRounds(order), next);
    const plan = Array.from({ length: regularDays }, (_, i) =>
      toPlan(rounds[i % rounds.length] as Round),
    );
    if (players.length % 2 && !dropGames(plan, order, byes, threeByeDays, next)) continue;
    return {
      regularDays,
      restDays,
      playoffDays,
      days: plan.map((day, i) => ({ date: start.plus({ days: i }).toISODate(), ...day })),
      perPlayer: Object.fromEntries(players.map((p) => [p, { games, byes }])),
    };
  }
  throw new Error(`Could not build a schedule for seed ${seed}`);
}

/**
 * The start dates a mid-month first season can still take (§5.8): later this month, before that
 * date's 8 PM sign-up lock on the night before, leaving 7 regular days, a rest day and the playoffs.
 */
export function shortSeasonWindow(
  now: string,
  crewTz: string,
): { min: LocalDate; max: LocalDate } | null {
  const local = DateTime.fromISO(now, { zone: crewTz });
  if (!local.isValid) return null;
  const min = local.plus({ days: local.hour >= 20 ? 2 : 1 });
  const max = local.endOf('month').minus({ days: MIN_REGULAR_DAYS + 3 });
  const [from, to] = [min.toISODate(), max.toISODate()];
  return from && to && from <= to ? { min: from, max: to } : null;
}

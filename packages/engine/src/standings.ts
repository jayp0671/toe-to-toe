import { crewGame, type Result } from './crew-game.ts';
import { seededRandom } from './random.ts';
import type { LocalDate } from './time.ts';

/** Standings and tiebreakers (docs/PLAN.md §5.6) with forfeits (§5.8). */

export interface PlayerDay {
  playerId: string;
  date: LocalDate;
  /** Hundredths. */
  score: number;
  /** Real counted steps. */
  steps: number;
}

export interface Pairing {
  date: LocalDate;
  a: string;
  b: string;
}

/** First date on which each player who left or was removed is Inactive. */
export type InactiveFrom = Readonly<Record<string, LocalDate>>;

export interface Record3 {
  w: number;
  l: number;
  t: number;
}

export interface StandingsInput {
  players: readonly string[];
  /** Locked regular-season days. */
  days: readonly PlayerDay[];
  /** Scheduled head-to-head games. One counts once both days are in, or as a forfeit. */
  games: readonly Pairing[];
  /** Dates whose Crew Game is final. Empty when the Crew Game is off. */
  crewDates: readonly LocalDate[];
  inactiveFrom: InactiveFrom;
  /** For the last-resort draw; store it with the result. */
  seed: string;
}

export interface StandingsRow {
  playerId: string;
  rank: number;
  h2h: Record3;
  crew: Record3;
  /** For display only; ranking compares the exact fraction. */
  winPctThousandths: number;
  pointsFor: number;
  pointsAgainst: number;
  steps: number;
  /** Run of equal head-to-head results, latest first. */
  streak: { result: Result; length: number } | null;
  inactive: boolean;
}

export interface Standings {
  rows: StandingsRow[];
  /** Ties that reached the random draw, in drawn order. */
  draws: { seed: string; order: string[] }[];
}

const isInactive = (inactiveFrom: InactiveFrom, playerId: string, date: LocalDate) => {
  const from = inactiveFrom[playerId];
  return from !== undefined && date >= from;
};

const key = (playerId: string, date: LocalDate) => `${playerId}|${date}`;

/**
 * The winner of a head-to-head game, or null while a day is missing (or when both players have
 * left). `scores` is keyed `playerId|date`.
 */
export function gameResult(
  game: Pairing,
  scores: ReadonlyMap<string, number>,
  inactiveFrom: InactiveFrom,
): 'a' | 'b' | 'tie' | null {
  const aOut = isInactive(inactiveFrom, game.a, game.date);
  const bOut = isInactive(inactiveFrom, game.b, game.date);
  if (aOut || bOut) return aOut && bOut ? null : aOut ? 'b' : 'a';
  const a = scores.get(key(game.a, game.date));
  const b = scores.get(key(game.b, game.date));
  if (a === undefined || b === undefined) return null;
  return a > b ? 'a' : a < b ? 'b' : 'tie';
}

const tally = (record: Record3, result: Result) => {
  record[result === 'W' ? 'w' : result === 'L' ? 'l' : 't'] += 1;
};

/** Twice the wins (ties count one) over twice the games, kept as integers. */
function winFraction(row: StandingsRow): [number, number] {
  const wins = row.h2h.w + row.crew.w;
  const ties = row.h2h.t + row.crew.t;
  const games = wins + ties + row.h2h.l + row.crew.l;
  return games === 0 ? [0, 1] : [2 * wins + ties, 2 * games];
}

function compare(x: StandingsRow, y: StandingsRow): number {
  const [xn, xd] = winFraction(x);
  const [yn, yd] = winFraction(y);
  return yn * xd - xn * yd || y.pointsFor - x.pointsFor || y.steps - x.steps;
}

export function computeStandings(input: StandingsInput): Standings {
  const { players, days, games, crewDates, inactiveFrom, seed } = input;
  const rows = new Map(
    players.map((playerId): [string, StandingsRow] => [
      playerId,
      {
        playerId,
        rank: 0,
        h2h: { w: 0, l: 0, t: 0 },
        crew: { w: 0, l: 0, t: 0 },
        winPctThousandths: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        steps: 0,
        streak: null,
        inactive: inactiveFrom[playerId] !== undefined,
      },
    ]),
  );
  const rowOf = (playerId: string) => {
    const row = rows.get(playerId);
    if (!row) throw new RangeError(`Unknown player ${playerId}`);
    return row;
  };

  const scores = new Map<string, number>();
  for (const day of days) {
    const row = rowOf(day.playerId);
    row.pointsFor += day.score;
    row.steps += day.steps;
    scores.set(key(day.playerId, day.date), day.score);
  }

  for (const game of [...games].sort((x, y) => x.date.localeCompare(y.date))) {
    const winner = gameResult(game, scores, inactiveFrom);
    if (!winner) continue;
    for (const [side, me, other] of [
      ['a', game.a, game.b],
      ['b', game.b, game.a],
    ] as const) {
      const row = rowOf(me);
      const result: Result = winner === 'tie' ? 'T' : winner === side ? 'W' : 'L';
      tally(row.h2h, result);
      row.streak = {
        result,
        length: row.streak?.result === result ? row.streak.length + 1 : 1,
      };
      // A forfeit has no opposing score.
      if (!isInactive(inactiveFrom, other, game.date)) {
        row.pointsAgainst += scores.get(key(other, game.date)) ?? 0;
      }
    }
  }

  for (const date of crewDates) {
    const active = players.flatMap((playerId) => {
      const score = scores.get(key(playerId, date));
      return score === undefined || isInactive(inactiveFrom, playerId, date)
        ? []
        : [{ playerId, score }];
    });
    for (const { playerId, result } of crewGame(active)) tally(rowOf(playerId).crew, result);
  }

  const sorted = [...rows.values()].sort(
    (x, y) => compare(x, y) || x.playerId.localeCompare(y.playerId),
  );
  const draws: Standings['draws'] = [];
  const ranked: StandingsRow[] = [];
  for (let start = 0; start < sorted.length;) {
    const group = sorted
      .slice(start)
      .filter((row) => compare(sorted[start] as StandingsRow, row) === 0);
    if (group.length > 1) {
      const ticket = (row: StandingsRow) => seededRandom(`${seed}|${row.playerId}`)();
      group.sort((x, y) => ticket(x) - ticket(y));
      draws.push({ seed, order: group.map((row) => row.playerId) });
    }
    ranked.push(...group);
    start += group.length;
  }
  ranked.forEach((row, i) => {
    const [n, d] = winFraction(row);
    row.rank = i + 1;
    row.winPctThousandths = Math.floor((n * 2000 + d) / (2 * d));
  });
  return { rows: ranked, draws };
}

import { DateTime } from 'luxon';
import type { InactiveFrom, PlayerDay } from './standings.ts';
import type { LocalDate } from './time.ts';

/** Playoffs and the Consolation Race (docs/PLAN.md §5.7, §5.8). */

export interface Seed {
  seed: number;
  playerId: string;
}

export interface Ranked {
  playerId: string;
  rank: number;
}

export interface FinalPlayoffGame {
  date: LocalDate;
  a: string;
  b: string;
  scoreA: number | null;
  scoreB: number | null;
  winner: string | null;
}

export interface PlayoffInput {
  bracketSize: 2 | 4;
  /** The playoff dates, in order (3 or 6). */
  dates: readonly LocalDate[];
  /** Regular-season standings. */
  standings: readonly Ranked[];
  /** Locked playoff days. */
  days: readonly PlayerDay[];
  /** Playoff games already final: never recomputed. */
  final: readonly FinalPlayoffGame[];
  inactiveFrom: InactiveFrom;
}

export interface SeriesGame {
  date: LocalDate;
  /** Null until both days are locked. */
  result: { scoreA: number; scoreB: number; winner: string } | null;
}

export interface Series {
  /** 1 = semifinal, 2 = final. */
  round: 1 | 2;
  /** `a` is the higher seed. */
  a: Seed;
  b: Seed;
  winsA: number;
  winsB: number;
  winner: string | null;
  /** Games played or still to play. A decided series lists no unplayed game. */
  games: SeriesGame[];
}

export interface Playoffs {
  seeds: Seed[];
  series: Series[];
  champion: string | null;
  consolation: {
    entries: { playerId: string; points: number; rank: number }[];
    winner: string | null;
  };
  /** Nothing is left to decide. */
  finished: boolean;
}

/** The last 3 (Top 2) or 6 (Top 4) days of the season's month. */
export function playoffDates(month: LocalDate, bracketSize: 2 | 4): LocalDate[] {
  const start = DateTime.fromISO(month, { zone: 'utc' });
  if (!start.isValid) throw new RangeError(`Bad date ${month}`);
  const end = start.endOf('month').startOf('day');
  const length = bracketSize === 2 ? 3 : 6;
  return Array.from(
    { length },
    (_, i) => end.minus({ days: length - 1 - i }).toISODate() as LocalDate,
  );
}

const leftBy = (inactiveFrom: InactiveFrom, playerId: string, date: LocalDate) => {
  const from = inactiveFrom[playerId];
  return from !== undefined && from <= date;
};

/** The best-ranked players still in when the playoffs start. */
export function seedPlayoffs(
  standings: readonly Ranked[],
  bracketSize: 2 | 4,
  inactiveFrom: InactiveFrom,
  firstDate: LocalDate,
): Seed[] {
  return [...standings]
    .sort((x, y) => x.rank - y.rank)
    .filter(({ playerId }) => {
      const from = inactiveFrom[playerId];
      return from === undefined || from >= firstDate;
    })
    .slice(0, bracketSize)
    .map(({ playerId }, i) => ({ seed: i + 1, playerId }));
}

/** A winner, "none" when both players left, or null while the series is open. */
function playSeries(
  input: PlayoffInput,
  round: 1 | 2,
  a: Seed,
  b: Seed,
  block: readonly LocalDate[],
): { series: Series; done: boolean } {
  const series: Series = { round, a, b, winsA: 0, winsB: 0, winner: null, games: [] };
  const day = (playerId: string, date: LocalDate) =>
    input.days.find((d) => d.playerId === playerId && d.date === date);
  let pending = false;
  let aOut = false;
  let bOut = false;

  for (const date of block) {
    if (series.winsA === 2 || series.winsB === 2) break;
    const stored = input.final.find(
      (g) => g.date === date && g.a === a.playerId && g.b === b.playerId,
    );
    let result: SeriesGame['result'] = null;
    if (stored?.winner) {
      result = { scoreA: stored.scoreA ?? 0, scoreB: stored.scoreB ?? 0, winner: stored.winner };
    } else {
      aOut = leftBy(input.inactiveFrom, a.playerId, date);
      bOut = leftBy(input.inactiveFrom, b.playerId, date);
      if (!pending && (aOut || bOut)) break;
      const x = day(a.playerId, date);
      const y = day(b.playerId, date);
      if (x && y) {
        // Tie: more counted steps, then the higher seed.
        const lead = x.score - y.score || x.steps - y.steps;
        result = { scoreA: x.score, scoreB: y.score, winner: lead >= 0 ? a.playerId : b.playerId };
      } else pending = true;
    }
    if (result) series[result.winner === a.playerId ? 'winsA' : 'winsB'] += 1;
    series.games.push({ date, result });
  }

  if (series.winsA === 2) series.winner = a.playerId;
  else if (series.winsB === 2) series.winner = b.playerId;
  else if (!pending && (aOut || bOut)) {
    series.winner = aOut && bOut ? null : aOut ? b.playerId : a.playerId;
  }
  const done = series.winner !== null || (!pending && aOut && bOut);
  if (done) series.games = series.games.filter((g) => g.result !== null);
  return { series, done };
}

export function computePlayoffs(input: PlayoffInput): Playoffs {
  const { bracketSize, dates, standings, inactiveFrom } = input;
  const seeds = seedPlayoffs(standings, bracketSize, inactiveFrom, dates[0] as LocalDate);
  const series: Series[] = [];
  let champion: string | null = null;
  let bracketDone = false;

  const playFinal = (a: Seed, b: Seed) => {
    const final = playSeries(input, 2, a, b, dates.slice(-3));
    series.push(final.series);
    champion = final.series.winner;
    bracketDone = final.done;
  };

  if (bracketSize === 2) {
    const [a, b] = seeds;
    if (a && b) playFinal(a, b);
    else bracketDone = true;
  } else if (seeds.length === 4) {
    const semis = [
      [0, 3],
      [1, 2],
    ].map(([i, j]) =>
      playSeries(
        input,
        1,
        seeds[i as number] as Seed,
        seeds[j as number] as Seed,
        dates.slice(0, 3),
      ),
    );
    series.push(...semis.map((s) => s.series));
    if (semis.every((s) => s.done)) {
      const through = seeds.filter((s) => semis.some((x) => x.series.winner === s.playerId));
      const [a, b] = through;
      if (a && b) playFinal(a, b);
      else {
        champion = a?.playerId ?? null;
        bracketDone = true;
      }
    }
  } else {
    // Fewer than four players are left: nobody can fill the bracket.
    bracketDone = true;
  }

  const last = dates[dates.length - 1] as LocalDate;
  const seeded = new Set(seeds.map((s) => s.playerId));
  const entrants = standings.filter(
    (p) => !seeded.has(p.playerId) && !leftBy(inactiveFrom, p.playerId, dates[0] as LocalDate),
  );
  const totals = entrants.map(({ playerId, rank }) => {
    const mine = input.days.filter((d) => d.playerId === playerId && dates.includes(d.date));
    return {
      playerId,
      standing: rank,
      points: mine.reduce((sum, d) => sum + d.score, 0),
      steps: mine.reduce((sum, d) => sum + d.steps, 0),
      out: leftBy(inactiveFrom, playerId, last),
      complete: dates.every((date) => mine.some((d) => d.date === date)),
    };
  });
  // Leavers rank last; ties go to more steps, then the better regular season.
  totals.sort(
    (x, y) =>
      Number(x.out) - Number(y.out) ||
      y.points - x.points ||
      y.steps - x.steps ||
      x.standing - y.standing,
  );
  const raceDone = totals.every((t) => t.out || t.complete);
  const first = totals[0];
  return {
    seeds,
    series,
    champion,
    consolation: {
      entries: totals.map(({ playerId, points }, i) => ({ playerId, points, rank: i + 1 })),
      winner: raceDone && first && !first.out ? first.playerId : null,
    },
    finished: bracketDone && raceDone,
  };
}

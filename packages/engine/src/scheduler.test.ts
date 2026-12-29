/* eslint-disable @typescript-eslint/no-non-null-assertion -- test fixtures with known shapes */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildSeason, seasonShape, type Season, shortSeasonWindow } from './scheduler.ts';

const SIZES = [4, 5, 6, 7, 8, 9, 10, 11, 12];
const MONTHS: [string, number][] = [
  ['2027-02-01', 28],
  ['2028-02-01', 29],
  ['2027-04-01', 30],
  ['2027-01-01', 31],
];
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

/** The §6 table: games, byes, regular days, rest days for 28-31 day months. */
const even = (games: number[]) => games.map((g) => [g, 0, g, 1]);
const TABLE: Record<number, number[][]> = {
  4: even([24, 25, 26, 27]),
  5: [
    [18, 5, 23, 2],
    [20, 5, 25, 1],
    [20, 5, 25, 2],
    [20, 5, 25, 3],
  ],
  6: even([21, 22, 23, 24]),
  7: [
    [18, 3, 21, 1],
    [18, 3, 21, 2],
    [18, 3, 21, 3],
    [20, 4, 24, 1],
  ],
  8: even([21, 22, 23, 24]),
  9: [
    [18, 3, 21, 1],
    [18, 3, 21, 2],
    [20, 3, 23, 1],
    [20, 3, 23, 2],
  ],
  10: even([21, 22, 23, 24]),
  11: [
    [18, 2, 20, 2],
    [20, 2, 22, 1],
    [20, 2, 22, 2],
    [20, 2, 22, 3],
  ],
  12: even([21, 22, 23, 24]),
};

/** Every §6 scheduler rule; returns the broken ones. */
function problems(players: string[], season: Season): string[] {
  const out: string[] = [];
  const played = new Map(players.map((p) => [p, { games: 0, byes: 0, met: new Set<string>() }]));
  const meetings = new Map<string, number>();
  let lastPairs = new Set<string>();
  let lastByes = new Set<string>();
  for (const day of season.days) {
    const busy = [...day.games.flat(), ...day.byes];
    if (busy.length !== players.length || new Set(busy).size !== players.length)
      out.push(`${day.date}: not everyone exactly once`);
    const pairs = new Set<string>();
    for (const [a, b] of day.games) {
      const pair = [a, b].sort().join('-');
      pairs.add(pair);
      meetings.set(pair, (meetings.get(pair) ?? 0) + 1);
      if (lastPairs.has(pair)) out.push(`${day.date}: ${pair} again`);
      for (const [me, other] of [
        [a, b],
        [b, a],
      ] as const) {
        const row = played.get(me)!;
        row.games++;
        if (row.met.has(other) && row.met.size < players.length - 1)
          out.push(`${day.date}: ${me} meets ${other} twice before everyone once`);
        row.met.add(other);
      }
    }
    for (const p of day.byes) {
      played.get(p)!.byes++;
      if (lastByes.has(p)) out.push(`${day.date}: ${p} byes back to back`);
    }
    lastPairs = pairs;
    lastByes = new Set(day.byes);
  }
  const rows = [...played.values()];
  if (new Set(rows.map((r) => `${r.games}/${r.byes}`)).size !== 1) out.push('unequal games/byes');
  const counts = [...meetings.values()];
  if (meetings.size < (players.length * (players.length - 1)) / 2) counts.push(0);
  if (Math.max(...counts) - Math.min(...counts) > 1) out.push('meeting spread above 1');
  if (season.restDays < 1) out.push('no rest day');
  return out;
}

describe('§6 table (golden)', () => {
  it.each(SIZES.flatMap((n) => MONTHS.map(([start, days], i) => ({ n, start, days, i }))))(
    '$n players, $days days',
    ({ n, start, days, i }) => {
      const season = buildSeason({
        players: ids(n),
        monthStart: start,
        daysInMonth: days,
        seed: 'x',
      });
      const [games, byes, regular, rest] = TABLE[n]![i]!;
      const playoffs = n <= 5 ? 3 : 6;
      expect([season.regularDays, season.restDays, season.playoffDays]).toEqual([
        regular,
        rest,
        playoffs,
      ]);
      expect(season.days).toHaveLength(regular!);
      expect(season.days[0]!.date).toBe(start);
      for (const p of ids(n)) expect(season.perPlayer[p]).toEqual({ games, byes });
    },
  );
});

describe('scheduler properties', () => {
  it.each(SIZES)('%i players: every rule holds for 200 seeds in every month length', (n) => {
    for (const [monthStart, daysInMonth] of MONTHS) {
      fc.assert(
        fc.property(fc.string(), (seed) => {
          const season = buildSeason({ players: ids(n), monthStart, daysInMonth, seed });
          expect(problems(ids(n), season)).toEqual([]);
        }),
        { numRuns: 200, seed: 42 },
      );
    }
  });

  it('is deterministic for a seed, whatever order players arrive in', () => {
    const input = { players: ids(9), monthStart: '2027-01-01', daysInMonth: 31, seed: 'abc' };
    expect(buildSeason({ ...input, players: ids(9).reverse() })).toEqual(buildSeason(input));
    expect(buildSeason({ ...input, seed: 'abd' }).days).not.toEqual(buildSeason(input).days);
  });
});

describe('short first season (§5.8)', () => {
  it.each(SIZES)('%i players: every short start that has a shape works', (n) => {
    const playoffs = n <= 5 ? 3 : 6;
    for (let days = 7 + 1 + playoffs; days < 28; days++) {
      if (!seasonShape(n, days)) continue;
      const season = buildSeason({
        players: ids(n),
        monthStart: `2027-01-${String(32 - days).padStart(2, '0')}`,
        daysInMonth: days,
        seed: 'short',
      });
      expect(problems(ids(n), season)).toEqual([]);
      expect(season.regularDays + season.restDays + season.playoffDays).toBe(days);
    }
  });

  it('reports the shape, or null when fewer than 7 regular days fit', () => {
    expect(seasonShape(8, 14)).toMatchObject({ regularDays: 7, restDays: 1, playoffDays: 6 });
    expect(seasonShape(8, 13)).toBeNull();
    // 7 days would need four three-bye days out of 7 for 5 players, so byes can't stay apart.
    expect(seasonShape(5, 11)).toBeNull();
    expect(() =>
      buildSeason({ players: ids(3), monthStart: '2027-01-01', daysInMonth: 31, seed: 's' }),
    ).toThrow(RangeError);
  });
});

describe('shortSeasonWindow', () => {
  it('runs from tomorrow to the last day that leaves 11 days', () => {
    expect(shortSeasonWindow('2027-01-05T12:00:00Z', 'America/New_York')).toEqual({
      min: '2027-01-06',
      max: '2027-01-21',
    });
  });

  it('skips tomorrow once its 8 PM sign-up lock has passed, and closes late in the month', () => {
    expect(shortSeasonWindow('2027-01-06T01:30:00Z', 'America/New_York')?.min).toBe('2027-01-07');
    expect(shortSeasonWindow('2027-01-22T12:00:00Z', 'America/New_York')).toBeNull();
  });
});

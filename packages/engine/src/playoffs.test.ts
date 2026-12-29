import { describe, expect, it } from 'vitest';
import { computePlayoffs, playoffDates, seedPlayoffs, type PlayoffInput } from './playoffs.ts';

const rows = ['a', 'b', 'c', 'd', 'e', 'f'].map((playerId, i) => ({ playerId, rank: i + 1 }));
const dates = playoffDates('2027-01-01', 4);

/** Days keyed by player: one score per playoff date; a missing entry is not locked yet. */
function input(
  scores: Record<string, (number | [number, number] | null)[]>,
  extra: Partial<PlayoffInput> = {},
): PlayoffInput {
  const bracketSize = extra.bracketSize ?? 4;
  const all = playoffDates('2027-01-01', bracketSize);
  return {
    bracketSize,
    dates: all,
    standings: rows,
    inactiveFrom: {},
    final: [],
    days: Object.entries(scores).flatMap(([playerId, list]) =>
      list.flatMap((s, i) =>
        s === null
          ? []
          : [
              {
                playerId,
                date: all[i] as string,
                score: Array.isArray(s) ? s[0] : s,
                steps: Array.isArray(s) ? s[1] : s,
              },
            ],
      ),
    ),
    ...extra,
  };
}
const six = (n: number) => Array<number>(6).fill(n);

describe('playoff dates and seeds (§5.7, §5.8)', () => {
  it('are the last 3 or 6 days of the month', () => {
    expect(playoffDates('2027-01-01', 2)).toEqual(['2027-01-29', '2027-01-30', '2027-01-31']);
    expect(dates[0]).toBe('2027-01-26');
    expect(dates).toHaveLength(6);
  });

  it('give the seed of a player who left before the playoffs to the next one', () => {
    expect(seedPlayoffs(rows, 4, { a: '2027-01-25' }, '2027-01-26')).toEqual([
      { seed: 1, playerId: 'b' },
      { seed: 2, playerId: 'c' },
      { seed: 3, playerId: 'd' },
      { seed: 4, playerId: 'e' },
    ]);
    // Leaving once the playoffs have started keeps the seed.
    expect(seedPlayoffs(rows, 2, { a: '2027-01-26' }, '2027-01-26')[0]?.playerId).toBe('a');
  });
});

describe('series (§5.7)', () => {
  it('Top 4: 1v4 and 2v3, a 2-0 drops Game 3, then the final', () => {
    const r = computePlayoffs(input({ a: six(900), b: six(800), c: six(700), d: six(600) }));
    expect(r.series.map((s) => [s.round, s.a.playerId, s.b.playerId, s.winsA, s.winsB])).toEqual([
      [1, 'a', 'd', 2, 0],
      [1, 'b', 'c', 2, 0],
      [2, 'a', 'b', 2, 0],
    ]);
    expect(r.series[0]?.games.map((g) => g.date)).toEqual(dates.slice(0, 2));
    expect(r.series[2]?.games.map((g) => g.date)).toEqual(dates.slice(3, 5));
    expect(r.champion).toBe('a');
  });

  it('a 2-1 series uses all three games, and the final waits for both semis', () => {
    const r = computePlayoffs(
      input({ a: [900, 100, 900], d: [600, 600, 600], b: [800, 800], c: [700, 700] }),
    );
    expect(r.series[0]).toMatchObject({ winsA: 2, winsB: 1, winner: 'a' });
    expect(r.series[0]?.games).toHaveLength(3);
    expect(r.series[1]).toMatchObject({ winner: 'b' });
    expect(r.champion).toBeNull();
    expect(r.finished).toBe(false);
  });

  it('keeps unplayed games open', () => {
    const r = computePlayoffs(input({ a: [900], d: [600] }));
    expect(r.series).toHaveLength(2);
    expect(r.series[0]?.games.map((g) => g.result === null)).toEqual([false, true, true]);
  });

  it('Top 2 is one final', () => {
    const r = computePlayoffs(input({ a: [1, 1, 1], b: [2, 2, 2] }, { bracketSize: 2 }));
    expect(r.series).toHaveLength(1);
    expect(r.champion).toBe('b');
  });

  it('a tied game goes to more counted steps, then the higher seed', () => {
    const r = computePlayoffs(
      input(
        {
          a: [
            [500, 10],
            [500, 10],
          ],
          b: [
            [500, 11],
            [500, 10],
            [500, 10],
          ],
        },
        { bracketSize: 2 },
      ),
    );
    expect(r.series[0]?.games.map((g) => g.result?.winner)).toEqual(['b', 'a', undefined]);
  });

  it('never changes a game already final', () => {
    const r = computePlayoffs(
      input(
        { a: [900, 900], b: [100, 100] },
        {
          bracketSize: 2,
          final: [{ date: '2027-01-29', a: 'a', b: 'b', scoreA: 1, scoreB: 2, winner: 'b' }],
        },
      ),
    );
    expect(r.series[0]).toMatchObject({ winsA: 1, winsB: 1 });
  });

  it('an Inactive top seed: the opponent advances', () => {
    const r = computePlayoffs(
      input(
        { a: [900], d: [600], b: six(800), c: six(700) },
        { inactiveFrom: { a: '2027-01-27' } },
      ),
    );
    expect(r.series[0]).toMatchObject({ winner: 'd', winsA: 1, winsB: 0 });
    expect(r.series[0]?.games).toHaveLength(1);
    expect(r.series[2]?.a.playerId).toBe('b');
    expect(r.series[2]?.b.playerId).toBe('d');
  });

  it('both finalists gone: no champion, but the season finishes', () => {
    const r = computePlayoffs(
      input(
        { c: six(1), d: six(1), e: six(1), f: six(1) },
        { bracketSize: 2, inactiveFrom: { a: '2027-01-29', b: '2027-01-29' } },
      ),
    );
    expect(r.champion).toBeNull();
    expect(r.finished).toBe(true);
  });
});

describe('Consolation Race (§5.7)', () => {
  it('ranks everyone outside the bracket on playoff-day points once all days are in', () => {
    const scores = { a: six(9), b: six(8), c: six(7), d: six(6), e: six(5), f: six(4) };
    const r = computePlayoffs(input(scores));
    expect(r.consolation.entries).toEqual([
      { playerId: 'e', points: 30, rank: 1 },
      { playerId: 'f', points: 24, rank: 2 },
    ]);
    expect(r.consolation.winner).toBe('e');
    expect(r.finished).toBe(true);
    const early = computePlayoffs(input({ ...scores, f: [4, 4] }));
    expect(early.consolation.winner).toBeNull();
    expect(early.finished).toBe(false);
  });
});

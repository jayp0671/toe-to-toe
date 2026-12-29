import { describe, expect, it } from 'vitest';
import { computeStandings, gameResult, type StandingsInput } from './standings.ts';

const d = (n: number) => `2027-01-${String(n).padStart(2, '0')}`;
/** Each player's [score, steps] per day. */
const days = (table: Record<string, [number, number][]>) =>
  Object.entries(table).flatMap(([playerId, rows]) =>
    rows.map(([score, steps], i) => ({ playerId, date: d(i + 1), score, steps })),
  );
const run = (over: Partial<StandingsInput>) =>
  computeStandings({
    players: ['a', 'b', 'c'],
    days: [],
    games: [],
    crewDates: [],
    inactiveFrom: {},
    seed: 'season-1',
    ...over,
  });
const order = (over: Partial<StandingsInput>) => run(over).rows.map((r) => r.playerId);
const row = (over: Partial<StandingsInput>, id: string) =>
  run(over).rows.find((r) => r.playerId === id);

describe('computeStandings (§5.6)', () => {
  const season: Partial<StandingsInput> = {
    days: days({
      a: [
        [100, 100],
        [300, 300],
      ],
      b: [
        [200, 200],
        [200, 200],
      ],
      c: [
        [300, 300],
        [200, 200],
      ],
    }),
    games: [
      { date: d(1), a: 'a', b: 'b' },
      { date: d(2), a: 'a', b: 'c' },
    ],
    crewDates: [d(1), d(2)],
  };

  it('adds up H2H, Crew, PF, PA, Win % and streak', () => {
    expect(row(season, 'a')).toMatchObject({
      h2h: { w: 1, l: 1, t: 0 },
      crew: { w: 1, l: 1, t: 0 },
      winPctThousandths: 500,
      pointsFor: 400,
      pointsAgainst: 400,
      steps: 400,
      streak: { result: 'W', length: 1 },
    });
    // b lost on day 2's Crew Game, c beat the crew on day 1.
    expect(row(season, 'b')).toMatchObject({ h2h: { w: 1, l: 0, t: 0 }, pointsAgainst: 100 });
    expect(row(season, 'c')).toMatchObject({ crew: { w: 1, l: 1, t: 0 } });
  });

  it('counts PF on days without a game and skips Crew Games that are off', () => {
    expect(row({ ...season, games: [], crewDates: [] }, 'c')).toMatchObject({
      pointsFor: 500,
      winPctThousandths: 0,
      streak: null,
    });
  });

  it('waits for both scores before a game counts', () => {
    const over = { days: days({ a: [[100, 100]] }), games: [{ date: d(1), a: 'a', b: 'b' }] };
    expect(row(over, 'a')?.h2h).toEqual({ w: 0, l: 0, t: 0 });
  });

  it('ties a game on equal scores and counts half in Win %', () => {
    const over = {
      days: days({ a: [[500, 500]], b: [[500, 400]] }),
      games: [{ date: d(1), a: 'a', b: 'b' }],
    };
    expect(row(over, 'a')).toMatchObject({ h2h: { w: 0, l: 0, t: 1 }, winPctThousandths: 500 });
  });

  it('builds a streak over consecutive H2H results', () => {
    const over = {
      days: days({
        a: [
          [1, 1],
          [3, 3],
          [3, 3],
        ],
        b: [
          [2, 2],
          [2, 2],
          [2, 2],
        ],
      }),
      games: [1, 2, 3].map((n) => ({ date: d(n), a: 'a', b: 'b' })),
    };
    expect(row(over, 'a')?.streak).toEqual({ result: 'W', length: 2 });
    expect(row(over, 'b')?.streak).toEqual({ result: 'L', length: 2 });
  });
});

describe('tiebreakers', () => {
  // With no games, every Win % is level and the order is decided further down.
  it('1: Win % comes before points', () => {
    const over = {
      players: ['a', 'b'],
      days: days({
        a: [
          [2, 2],
          [1, 1],
          [2, 2],
        ],
        b: [
          [1, 1],
          [900, 900],
          [1, 1],
        ],
      }),
      games: [1, 2, 3].map((n) => ({ date: d(n), a: 'a', b: 'b' })),
    };
    expect(order(over)).toEqual(['a', 'b']);
  });

  it('2: Points For', () => {
    const over = { days: days({ a: [[1, 9]], b: [[3, 1]], c: [[2, 5]] }) };
    expect(order(over)).toEqual(['b', 'c', 'a']);
    expect(run(over).draws).toEqual([]);
  });

  it('3: total counted steps', () => {
    const over = { days: days({ a: [[5, 10]], b: [[5, 30]], c: [[5, 20]] }) };
    expect(order(over)).toEqual(['b', 'c', 'a']);
  });

  it('4: a seeded, reported random draw that ignores input order', () => {
    const over = { days: days({ a: [[5, 5]], b: [[5, 5]], c: [[5, 5]] }) };
    const first = run(over);
    const again = run({ ...over, players: ['c', 'b', 'a'] });
    expect(again.rows.map((r) => r.playerId)).toEqual(first.rows.map((r) => r.playerId));
    expect(first.draws).toEqual([{ seed: 'season-1', order: first.rows.map((r) => r.playerId) }]);
    const orders = new Set(
      Array.from({ length: 40 }, (_, i) => order({ ...over, seed: `s${i}` }).join('')),
    );
    expect(orders.size).toBe(6);
    expect(first.rows.map((r) => r.rank)).toEqual([1, 2, 3]);
  });
});

describe('forfeits (§5.8)', () => {
  const over: Partial<StandingsInput> = {
    days: days({
      a: [
        [100, 100],
        [100, 100],
      ],
      b: [
        [900, 900],
        [900, 900],
      ],
      c: [
        [50, 50],
        [50, 50],
      ],
    }),
    games: [
      { date: d(1), a: 'a', b: 'b' },
      { date: d(2), a: 'a', b: 'b' },
    ],
    crewDates: [d(1), d(2)],
    inactiveFrom: { b: d(2) },
  };

  it('keeps completed games and forfeits the rest to the opponent', () => {
    expect(row(over, 'a')).toMatchObject({
      h2h: { w: 1, l: 1, t: 0 },
      pointsFor: 200,
      pointsAgainst: 900,
    });
    expect(row(over, 'b')).toMatchObject({ h2h: { w: 1, l: 1, t: 0 }, inactive: true });
  });

  it('leaves the inactive player out of the Crew Game from that date', () => {
    expect(row(over, 'b')?.crew).toEqual({ w: 1, l: 0, t: 0 });
    // Day 1: a is between c and b. Day 2: only a and c are ranked.
    expect(row(over, 'a')?.crew).toEqual({ w: 1, l: 0, t: 1 });
  });

  it('gives a forfeit win without any score, and no result if both left', () => {
    const inactive = { b: d(1) };
    expect(gameResult({ date: d(1), a: 'a', b: 'b' }, new Map(), inactive)).toBe('a');
    expect(gameResult({ date: d(1), a: 'b', b: 'a' }, new Map(), inactive)).toBe('b');
    expect(gameResult({ date: d(1), a: 'a', b: 'b' }, new Map(), { a: d(1), b: d(1) })).toBeNull();
  });
});

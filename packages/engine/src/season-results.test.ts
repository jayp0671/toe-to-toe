import { describe, expect, it } from 'vitest';
import { DEFAULT_SCORING_CONFIG } from './schemas/scoring.ts';
import { computeSeasonResults, type LockedDay, type SeasonResultsInput } from './season-results.ts';

const D1 = '2027-01-10';
const D2 = '2027-01-11';
const day = (playerId: string, date: string, steps: number, over: Partial<LockedDay> = {}) => ({
  playerId,
  date,
  homeTz: 'America/New_York',
  steps,
  flights: 0,
  voided: false,
  hours: [{ hourStartUtc: `${date}T17:00:00Z`, steps }],
  ...over,
});
const input = (over: Partial<SeasonResultsInput>): SeasonResultsInput => ({
  players: [{ id: 'a' }, { id: 'b' }],
  days: [],
  games: [{ id: 'g1', date: D1, a: 'a', b: 'b', final: null }],
  crewDates: [D1],
  crewFinal: [],
  crewGameOn: true,
  config: DEFAULT_SCORING_CONFIG,
  modifiers: {},
  seed: 's',
  ...over,
});
const run = (over: Partial<SeasonResultsInput>) => computeSeasonResults(input(over));

describe('computeSeasonResults', () => {
  it('waits for both locks', () => {
    const out = run({ days: [day('a', D1, 8000)] });
    expect(out.games).toEqual([]);
    expect(out.crew).toEqual([]);
  });

  it('scores a game and the Crew Game with the day’s modifier', () => {
    const out = run({
      days: [day('a', D1, 12000), day('b', D1, 6000)],
      modifiers: { [D1]: 'double_steps' },
    });
    expect(out.games).toEqual([
      { id: 'g1', scoreA: 24500, scoreB: 12000, winner: 'a', isForfeit: false },
    ]);
    expect(out.crew.map((c) => [c.playerId, c.score, c.result])).toEqual([
      ['a', 24500, 'W'],
      ['b', 12000, 'L'],
    ]);
    expect(out.standings.rows[0]).toMatchObject({ playerId: 'a', pointsFor: 24500, steps: 12000 });
  });

  it('scores a voided day as 0 with no penalties', () => {
    const out = run({ days: [day('a', D1, 50000, { voided: true }), day('b', D1, 100)] });
    expect(out.games[0]).toMatchObject({ scoreA: 0, scoreB: -900, winner: 'a' });
  });

  it('forfeits to the opponent once their day locks', () => {
    const players = [{ id: 'a' }, { id: 'b', inactiveFrom: D1 }];
    expect(run({ players }).games).toEqual([]);
    const out = run({ players, days: [day('a', D1, 3000)] });
    expect(out.games).toEqual([
      { id: 'g1', scoreA: 2500, scoreB: null, winner: 'a', isForfeit: true },
    ]);
    expect(out.crew.map((c) => c.playerId)).toEqual(['a']);
  });

  it('keeps final games and their scores when a player’s days are gone (account deleted)', () => {
    const out = run({
      players: [{ id: 'a' }, { id: 'gone', inactiveFrom: D2 }],
      days: [day('a', D1, 8000), day('a', D2, 8000)],
      games: [{ id: 'g1', date: D1, a: 'a', b: 'gone', final: { scoreA: 8000, scoreB: 9000 } }],
      crewDates: [D1, D2],
      crewFinal: [D1],
    });
    expect(out.games).toEqual([]);
    expect(out.standings.rows.find((r) => r.playerId === 'a')).toMatchObject({
      h2h: { w: 0, l: 1, t: 0 },
      pointsAgainst: 9000,
      // Day 1: b outscored a. Day 2: a alone, so a tie.
      crew: { w: 0, l: 1, t: 1 },
    });
  });

  it('leaves the Crew Game out when it is off', () => {
    const out = run({ crewGameOn: false, days: [day('a', D1, 1), day('b', D1, 2)] });
    expect(out.crew).toEqual([]);
    expect(out.standings.rows[0]?.crew).toEqual({ w: 0, l: 0, t: 0 });
  });
});

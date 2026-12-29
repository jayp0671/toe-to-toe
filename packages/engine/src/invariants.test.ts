/* eslint-disable @typescript-eslint/no-non-null-assertion -- known fixtures */
import { describe, expect, it } from 'vitest';
import { checkInvariants, checkModifierExposure, type StoredSeason } from './invariants.ts';
import { DEFAULT_SCORING_CONFIG } from './schemas/scoring.ts';
import { computeSeasonResults, type SeasonResultsInput } from './season-results.ts';
import { toInstant } from './time.ts';

const date = '2027-01-10';
const day = (playerId: string, steps: number) => ({
  playerId,
  date,
  homeTz: 'America/New_York',
  steps,
  flights: 0,
  voided: false,
  hours: [{ hourStartUtc: `${date}T17:00:00Z`, steps }],
});
const input: SeasonResultsInput = {
  players: [{ id: 'a' }, { id: 'b' }],
  days: [day('a', 8000), day('b', 6000)],
  games: [{ id: 'g', date, a: 'a', b: 'b', final: null }],
  crewDates: [date],
  crewFinal: [],
  crewGameOn: true,
  config: DEFAULT_SCORING_CONFIG,
  modifiers: {},
  seed: 's',
};
const truth = computeSeasonResults(input);
const stored = (): StoredSeason => ({
  games: [{ ...truth.games[0]!, status: 'final' }],
  crew: truth.crew.map((c) => ({ ...c })),
  players: structuredClone(truth.standings.rows),
  byes: [],
});

describe('checkInvariants (A3 layer 10)', () => {
  it('passes when the database matches a recompute', () => {
    expect(checkInvariants(input, stored())).toEqual([]);
  });

  it('reports a wrong score, wrong standings and a missing Crew Game', () => {
    const bad = stored();
    bad.games[0]!.scoreA = 1;
    bad.players[0]!.pointsFor += 1;
    bad.crew.pop();
    expect(checkInvariants(input, bad).join('\n')).toMatch(
      /game g[\s\S]*Crew Game[\s\S]*standings/,
    );
  });

  it('reports a final game without two locked days', () => {
    const open = { ...input, days: [day('a', 8000)] };
    expect(checkInvariants(open, stored()).join()).toContain('game g is final but not decided');
  });

  it('reports unequal games or byes', () => {
    const bad = stored();
    bad.byes.push({ date: '2027-01-11', playerId: 'a' });
    expect(checkInvariants(input, bad).join()).toContain('unequal byes');
  });
});

describe('checkModifierExposure', () => {
  it('allows a modifier only from 8 PM the night before', () => {
    const shown = [{ date, homeTz: 'America/Vancouver' }];
    expect(checkModifierExposure(shown, toInstant('2027-01-10T02:59:00Z'))).toHaveLength(1);
    expect(checkModifierExposure(shown, toInstant('2027-01-10T03:00:00Z'))).toEqual([]);
  });
});

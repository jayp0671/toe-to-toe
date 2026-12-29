import { describe, expect, it } from 'vitest';
import { computeChallenge, personalBaseline, type ChallengeInput } from './challenges.ts';
import { DEFAULT_SCORING_CONFIG } from './schemas/scoring.ts';

const ET = 'America/New_York';
const PT = 'America/Vancouver';
const DONE = '2027-02-01T00:00:00Z';

const entry = (playerId: string, tz = ET, leftOn: string | null = null) => ({
  playerId,
  tz,
  leftOn,
});
const day = (playerId: string, date: string, steps: number, voided = false) => ({
  playerId,
  date,
  steps,
  flights: 0,
  voided,
});

function run(over: Partial<ChallengeInput>) {
  return computeChallenge({
    type: 'race',
    startDate: '2027-01-10',
    endDate: '2027-01-11',
    config: DEFAULT_SCORING_CONFIG,
    entries: [entry('a'), entry('b')],
    days: [],
    now: DONE,
    ...over,
  });
}

describe('Race (§7.2)', () => {
  it('adds locked days with the scoring engine; most points wins', () => {
    const r = run({
      days: [
        day('a', '2027-01-10', 12_000),
        day('a', '2027-01-11', 6_000),
        day('b', '2027-01-10', 9_000),
        day('b', '2027-01-11', 9_000),
      ],
    });
    // a: 12000 + 500 bonus + 6000 = 18500; b: 18000.
    expect(r.standings.map((s) => [s.playerId, s.points, s.rank])).toEqual([
      ['a', 18_500, 1],
      ['b', 18_000, 2],
    ]);
    expect(r.winners).toEqual(['a']);
    expect(r.complete).toBe(true);
  });

  it('counts a day only once it locks, and is not complete before', () => {
    const r = run({
      now: '2027-01-11T17:00:00Z',
      days: [day('a', '2027-01-10', 8_000), day('a', '2027-01-11', 8_000)],
    });
    expect(r.days.filter((d) => d.playerId === 'a').map((d) => d.date)).toEqual(['2027-01-10']);
    expect(r.complete).toBe(false);
    expect(r.winners).toEqual([]);
  });

  it('waits for the last time zone', () => {
    const entries = [entry('a'), entry('b', PT)];
    expect(run({ entries, now: '2027-01-12T18:00:00Z' }).complete).toBe(false);
    expect(run({ entries, now: '2027-01-12T20:00:00Z' }).complete).toBe(true);
  });

  it('scores a day with no data as zero steps, penalties included', () => {
    const r = run({ days: [] });
    expect(r.standings[0]?.points).toBe(-2_000);
  });

  it('gives a voided day nothing', () => {
    const r = run({
      days: [day('a', '2027-01-10', 50_000, true), day('a', '2027-01-11', 8_000)],
    });
    expect(r.days.find((d) => d.playerId === 'a' && d.date === '2027-01-10')?.points).toBe(0);
  });

  it('breaks a points tie on steps, and shares a full tie', () => {
    const tie = run({
      endDate: '2027-01-10',
      days: [day('a', '2027-01-10', 9_000), day('b', '2027-01-10', 9_000)],
    });
    expect(tie.standings.map((s) => s.rank)).toEqual([1, 1]);
    expect(tie.winners).toEqual(['a', 'b']);
    // 30,000 step cap: equal points, more real steps wins.
    const capped = run({
      endDate: '2027-01-10',
      days: [day('a', '2027-01-10', 31_000), day('b', '2027-01-10', 32_000)],
    });
    expect(capped.winners).toEqual(['b']);
  });

  it('keeps a member who left out of the results', () => {
    const r = run({
      entries: [entry('a', ET, '2027-01-11'), entry('b')],
      days: [day('a', '2027-01-10', 20_000), day('b', '2027-01-10', 100)],
    });
    expect(r.winners).toEqual(['b']);
    expect(r.standings.map((s) => s.playerId)).toEqual(['b', 'a']);
    expect(r.standings[1]?.rank).toBeNull();
  });

  it('has no winner when nobody joined the creator', () => {
    const r = run({ entries: [entry('a')] });
    expect(r.complete).toBe(true);
    expect(r.winners).toEqual([]);
  });
});

describe('King of the Hill (§7.2)', () => {
  const koth = (over: Partial<ChallengeInput>) =>
    run({ type: 'king_of_the_hill', endDate: '2027-01-12', ...over });

  it('crowns each day, tracks reigns and total crowns', () => {
    const r = koth({
      days: [
        day('a', '2027-01-10', 9_000),
        day('a', '2027-01-11', 9_000),
        day('b', '2027-01-12', 25_000),
        day('b', '2027-01-10', 1_000),
      ],
    });
    expect(r.crowns).toEqual([
      { date: '2027-01-10', holders: ['a'] },
      { date: '2027-01-11', holders: ['a'] },
      { date: '2027-01-12', holders: ['b'] },
    ]);
    expect(r.reigns).toEqual([
      { playerId: 'a', from: '2027-01-10', to: '2027-01-11', days: 2 },
      { playerId: 'b', from: '2027-01-12', to: '2027-01-12', days: 1 },
    ]);
    // b has more points, but a has more crowns.
    expect(r.winners).toEqual(['a']);
  });

  it('shares a tied day and breaks equal crowns on points', () => {
    const r = koth({
      endDate: '2027-01-11',
      days: [
        day('a', '2027-01-10', 9_000),
        day('b', '2027-01-10', 9_000),
        day('a', '2027-01-11', 100),
        day('b', '2027-01-11', 50),
      ],
    });
    expect(r.crowns[0]?.holders).toEqual(['a', 'b']);
    expect(r.standings.map((s) => [s.playerId, s.crowns])).toEqual([
      ['a', 2],
      ['b', 1],
    ]);
  });

  it('crowns nobody on a day without steps, and waits for every zone', () => {
    expect(koth({}).crowns.every((c) => c.holders.length === 0)).toBe(true);
    const early = koth({
      entries: [entry('a'), entry('b', PT)],
      days: [day('a', '2027-01-10', 9_000)],
      now: '2027-01-11T18:00:00Z',
    });
    expect(early.crowns).toEqual([]);
  });

  it('cannot crown a player from the day they left', () => {
    const r = koth({
      entries: [entry('a', ET, '2027-01-11'), entry('b')],
      days: [
        day('a', '2027-01-10', 9_000),
        day('a', '2027-01-11', 9_000),
        day('b', '2027-01-11', 100),
      ],
    });
    expect(r.crowns.map((c) => c.holders)).toEqual([['a'], ['b'], []]);
    expect(r.winners).toEqual(['b']);
  });
});

describe('First to X', () => {
  const rules = { target: { unit: 'steps' as const, value: 15_000 } };

  it('the first day someone reaches the target ends it; later days do not count', () => {
    const result = run({
      type: 'first_to_x',
      endDate: '2027-01-12',
      rules,
      days: [
        day('a', '2027-01-10', 8_000),
        day('a', '2027-01-11', 8_000),
        day('b', '2027-01-10', 6_000),
        day('b', '2027-01-11', 6_000),
        day('b', '2027-01-12', 30_000),
      ],
    });
    expect(result.complete).toBe(true);
    expect(result.winners).toEqual(['a']);
    expect(result.days.some((d) => d.date === '2027-01-12')).toBe(false);
  });

  it('two on the same day: the higher total wins', () => {
    const result = run({
      type: 'first_to_x',
      rules,
      days: [day('a', '2027-01-10', 16_000), day('b', '2027-01-10', 17_000)],
    });
    expect(result.winners).toEqual(['b']);
  });

  it('a point target, and nobody reaching it means no winner', () => {
    const points = { target: { unit: 'points' as const, value: 20_000 } };
    const result = run({
      type: 'first_to_x',
      rules: points,
      days: [day('a', '2027-01-10', 9_000)],
    });
    expect(result.complete).toBe(true);
    expect(result.winners).toEqual([]);
  });
});

describe('Personal Best', () => {
  it('score is steps as a share of your own average, in hundredths of a percent', () => {
    const result = run({
      type: 'personal_best',
      entries: [
        { ...entry('a'), baseline: 4_000 },
        { ...entry('b'), baseline: 12_000 },
      ],
      days: [
        day('a', '2027-01-10', 6_000),
        day('a', '2027-01-11', 6_000),
        day('b', '2027-01-10', 13_000),
        day('b', '2027-01-11', 13_000),
      ],
    });
    expect(result.standings.map((s) => [s.playerId, s.points])).toEqual([
      ['a', 15_000],
      ['b', 10_833],
    ]);
    expect(result.winners).toEqual(['a']);
  });

  it('the baseline is the average of earlier days, floored, with a default for no history', () => {
    expect(personalBaseline([8_000, 9_001])).toBe(8_501);
    expect(personalBaseline([10])).toBe(1_000);
    expect(personalBaseline([])).toBe(10_000);
  });
});

describe('Team Battle', () => {
  it('combined points decide, and the whole team wins', () => {
    const result = run({
      type: 'team_battle',
      endDate: '2027-01-10',
      entries: [
        { ...entry('a'), team: 1 },
        { ...entry('b'), team: 2 },
        { ...entry('c'), team: 1 },
      ],
      days: [
        day('a', '2027-01-10', 6_000),
        day('b', '2027-01-10', 11_000),
        day('c', '2027-01-10', 6_000),
      ],
    });
    expect(result.winners).toEqual(['a', 'c']);
    expect(result.standings.map((s) => s.rank)).toEqual([1, 1, 3]);
  });

  it('a team with nobody on it means no winner', () => {
    const result = run({
      type: 'team_battle',
      entries: [
        { ...entry('a'), team: 1 },
        { ...entry('b'), team: 1 },
      ],
      days: [day('a', '2027-01-10', 6_000)],
    });
    expect(result.winners).toEqual([]);
  });
});

describe('Survival', () => {
  const rules = { minimumSteps: 5_000, lives: 2 };

  it('a day under the minimum costs a life; the last one standing wins', () => {
    const result = run({
      type: 'survival',
      endDate: '2027-01-13',
      rules,
      entries: [entry('a'), entry('b')],
      days: [
        day('a', '2027-01-10', 5_000),
        day('a', '2027-01-11', 5_000),
        day('b', '2027-01-10', 4_999),
      ],
    });
    expect(result.complete).toBe(true);
    expect(result.winners).toEqual(['a']);
    expect(result.standings.map((s) => [s.playerId, s.lives])).toEqual([
      ['a', 2],
      ['b', 0],
    ]);
    expect(result.days.some((d) => d.date > '2027-01-11')).toBe(false);
  });

  it('all out on the same day: most points', () => {
    const result = run({
      type: 'survival',
      rules: { minimumSteps: 5_000, lives: 1 },
      days: [day('a', '2027-01-10', 100), day('b', '2027-01-10', 200)],
    });
    expect(result.winners).toEqual(['b']);
  });
});

import { describe, expect, it } from 'vitest';
import { periodRange, rankLeaderboard } from './leaderboard.ts';
import { toInstant } from './time.ts';

// 11 PM Eastern on Monday, January 11 2027: still 8 PM in Los Angeles, already the 12th in Halifax.
const now = toInstant('2027-01-11T23:00:00-05:00');

const players = [
  { id: 'jay', name: 'Jay', tz: 'America/New_York' },
  { id: 'priya', name: 'Priya', tz: 'America/Vancouver' },
  { id: 'kiran', name: 'Kiran', tz: 'America/Halifax' },
  { id: 'sam', name: 'Sam', tz: 'America/New_York' },
];
const day = (user_id: string, local_date: string, steps: number) => ({
  user_id,
  local_date,
  steps,
});

describe('periodRange', () => {
  it("uses each player's own local today (Vancouver at 11 PM Eastern)", () => {
    expect(periodRange('today', now, 'America/Vancouver')).toEqual(['2027-01-11', '2027-01-11']);
    expect(periodRange('today', now, 'America/Halifax')).toEqual(['2027-01-12', '2027-01-12']);
  });

  it('covers yesterday, the week from Monday and the month', () => {
    const tz = 'America/New_York';
    expect(periodRange('yesterday', now, tz)).toEqual(['2027-01-10', '2027-01-10']);
    expect(periodRange('week', now, tz)).toEqual(['2027-01-11', '2027-01-11']);
    expect(periodRange('month', now, tz)).toEqual(['2027-01-01', '2027-01-11']);
  });
});

describe('rankLeaderboard', () => {
  it('ranks by steps in each local period; ties share a rank, by name', () => {
    const rows = [
      day('jay', '2027-01-11', 5000),
      day('priya', '2027-01-11', 9000),
      day('kiran', '2027-01-11', 20000), // Kiran's yesterday
      day('kiran', '2027-01-12', 100),
      day('sam', '2027-01-11', 5000),
    ];
    expect(
      rankLeaderboard(players, rows, 'today', now).map((r) => [r.rank, r.id, r.steps]),
    ).toEqual([
      [1, 'priya', 9000],
      [2, 'jay', 5000],
      [2, 'sam', 5000],
      [4, 'kiran', 100],
    ]);
  });

  it('sums days and points over a period, and lists players without data with zero', () => {
    const rows = [day('jay', '2027-01-01', 1000), day('jay', '2027-01-11', 2000)];
    const [first, second] = rankLeaderboard(players, rows, 'month', now);
    // Each synced day is scored: 10.00 - 10.00 and 20.00 - 10.00.
    expect(first).toMatchObject({ id: 'jay', steps: 3000, points: 1000 });
    expect(second).toMatchObject({ rank: 2, steps: 0, points: 0 });
  });
});

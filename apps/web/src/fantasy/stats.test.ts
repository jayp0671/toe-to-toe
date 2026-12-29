import { describe, expect, it } from 'vitest';
import { hourLabel, peakHour, seasonHighs, walkingGrid } from './stats.ts';

const hours = (at: number, steps: number) =>
  Array.from({ length: 24 }, (_, h) => (h === at ? steps : 0));

describe('season stats', () => {
  const days = [
    { date: '2027-01-04', steps: 12_000, points: 12_500, hours: hours(17, 12_000) },
    { date: '2027-01-11', steps: 9_000, points: 13_500, hours: hours(8, 9_000) },
  ];

  it('adds steps by weekday and hour', () => {
    const grid = walkingGrid(days);
    // Both dates are Mondays.
    expect([grid[0]?.[17], grid[0]?.[8], grid[1]?.[17]]).toEqual([12_000, 9_000, 0]);
    expect(peakHour(grid)).toBe(17);
    expect(peakHour(walkingGrid([]))).toBeNull();
  });

  it('finds the highs and counts 10K days', () => {
    const highs = seasonHighs(days);
    expect([highs.steps?.date, highs.points?.date, highs.tenKDays]).toEqual([
      '2027-01-04',
      '2027-01-11',
      1,
    ]);
    expect(hourLabel(0)).toBe('12 AM');
    expect(hourLabel(17)).toBe('5 PM');
  });
});

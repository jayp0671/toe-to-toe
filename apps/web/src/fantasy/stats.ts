/** The numbers behind the Stats tab (Appendix B7): my season, day by day and hour by hour. */
export interface StatDay {
  date: string;
  steps: number;
  points: number;
  /** Steps in each local hour, 0–23. */
  hours: number[];
}

/** 0 = Monday. */
const weekday = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

/** Total steps by weekday (rows) and local hour (columns). */
export function walkingGrid(days: readonly StatDay[]): number[][] {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const day of days) {
    const row = grid[weekday(day.date)] as number[];
    day.hours.forEach((steps, hour) => (row[hour] = (row[hour] as number) + steps));
  }
  return grid;
}

/** The local hour with the most steps across the season, or null with no hourly data. */
export function peakHour(grid: readonly (readonly number[])[]): number | null {
  const totals = Array.from({ length: 24 }, (_, hour) =>
    grid.reduce((sum, row) => sum + (row[hour] ?? 0), 0),
  );
  const best = Math.max(...totals);
  return best > 0 ? totals.indexOf(best) : null;
}

export function seasonHighs(days: readonly StatDay[]) {
  const best = (key: 'steps' | 'points') =>
    days.reduce<StatDay | null>((top, d) => (!top || d[key] > top[key] ? d : top), null);
  return {
    points: best('points'),
    steps: best('steps'),
    tenKDays: days.filter((d) => d.steps >= 10_000).length,
  };
}

export const hourLabel = (hour: number): string => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;

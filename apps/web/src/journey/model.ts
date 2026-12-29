import { periodRange, type Period, type Route, type Waypoint } from '@t2t/engine';
import { DateTime } from 'luxon';

export const PERIODS = ['Today', 'Week', 'Month', 'Year', 'All', 'Custom'] as const;
export type PeriodLabel = (typeof PERIODS)[number];

/** Inclusive local dates for a filter. "All" reaches back further than any stored day. */
export function filterRange(
  label: PeriodLabel,
  tz: string,
  now: DateTime<true>,
  custom: { from: string; to: string },
): { from: string; to: string } {
  const today = now.setZone(tz);
  const to = today.toISODate() as string;
  if (label === 'Custom') return custom;
  if (label === 'All') return { from: '2000-01-01', to };
  if (label === 'Year') return { from: today.startOf('year').toISODate() as string, to };
  const period: Record<string, Period> = { Today: 'today', Week: 'week', Month: 'month' };
  const [from, end] = periodRange(period[label] as Period, now, tz);
  return { from, to: end };
}

export const miles = (meters: number): number => meters / 1609.344;

/** "1,042" above 100, "3.4" below, so short walks still show. */
export function formatMiles(value: number): string {
  return value >= 100
    ? Math.floor(value).toLocaleString('en-US')
    : (Math.floor(value * 10) / 10).toFixed(1);
}

export interface Milestone {
  mile: number;
  city: string;
  passedAt: string;
}

export interface JourneyState {
  route: Route;
  meters: number;
  milestones: Milestone[];
  complete: boolean;
}

export const nextText = (next: Waypoint | null, at: number): string =>
  next
    ? // Rounded up: never "0.0 mi" while the city is still ahead.
      `Next: ${next.city} in ${formatMiles(Math.ceil((next.mile - at) * 10 - 0.001) / 10)} mi`
    : 'Route complete 🏁';

export const passedOn = (passedAt: string): string =>
  DateTime.fromISO(passedAt).toFormat('LLL d', { locale: 'en-US' });

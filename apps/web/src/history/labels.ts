import { formatPoints } from '@t2t/engine';
import { DateTime } from 'luxon';

export const BADGES: Record<string, string> = {
  champion: 'Champion',
  consolation: 'Consolation Race winner',
  crew_mvp: 'Crew Game MVP',
  streak_10k: '7-day 10K streak',
};

export const RECORDS: Record<string, string> = {
  highest_game: 'Highest game',
  biggest_blowout: 'Biggest blowout',
  closest_game: 'Closest game',
  season_points: 'Most points in a season',
  win_streak: 'Longest win streak',
  most_titles: 'Most titles',
};

export const recordValue = (record: string, value: number) =>
  record === 'win_streak' || record === 'most_titles' ? String(value) : formatPoints(value);

export const points = (value: number | null) => (value === null ? '–' : formatPoints(value));

export const dayLabel = (iso: string) =>
  DateTime.fromISO(iso, { zone: 'utc' }).toFormat('LLL d, yyyy', { locale: 'en-US' });

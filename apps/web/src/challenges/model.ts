import { CHALLENGE_TYPES, challengeDates, formatPoints } from '@t2t/engine';

export type CreatableKind = (typeof CHALLENGE_TYPES)[number];
export type ChallengeKind = CreatableKind | 'consolation';

export interface ChallengeEntryView {
  userId: string;
  status: 'invited' | 'accepted' | 'declined';
  points: number;
  steps: number;
  crowns: number;
  rank: number | null;
  team?: number | null;
  lives?: number | null;
}

export interface Challenge {
  id: string;
  type: ChallengeKind;
  startDate: string;
  endDate: string;
  status: 'upcoming' | 'active' | 'completed';
  winner: string | null;
  entries: ChallengeEntryView[];
}

export const KIND_NAMES: Record<ChallengeKind, string> = {
  race: 'Race',
  king_of_the_hill: 'King of the Hill',
  consolation: 'Consolation Race',
  first_to_x: 'First to X',
  personal_best: 'Personal Best',
  team_battle: 'Team Battle',
  survival: 'Survival',
};

export const KIND_HELP: Record<CreatableKind, string> = {
  race: 'Most points over the whole stretch wins.',
  king_of_the_hill: 'The top scorer each day takes the crown. Most crowns wins.',
  first_to_x: 'First to the step or point target wins.',
  personal_best: 'Your steps as a % of your own 30-day average. Highest % wins.',
  team_battle: 'Two teams, combined points.',
  survival: 'Miss the daily minimum, lose a life. Last one standing wins.',
};

/** Personal Best scores are percentages, in hundredths like points. */
export const scoreText = (kind: ChallengeKind, hundredths: number): string =>
  `${formatPoints(hundredths)}${kind === 'personal_best' ? '%' : ''}`;

export const TABS = ['Active', 'Upcoming', 'Completed'] as const;
export type Tab = (typeof TABS)[number];

/** By the viewer's own date, so a challenge turns Active when their day starts. */
export function tabOf(challenge: Challenge, today: string): Tab {
  if (challenge.status === 'completed') return 'Completed';
  return today < challenge.startDate ? 'Upcoming' : 'Active';
}

/** The ones the viewer takes part in; a declined invite is gone. */
export function mine(challenges: readonly Challenge[], userId: string): Challenge[] {
  return challenges.filter((c) =>
    c.entries.some((e) => e.userId === userId && e.status !== 'declined'),
  );
}

export function daysLeft(challenge: Challenge, today: string): string {
  if (challenge.status === 'completed') return 'Finished';
  if (today < challenge.startDate) return `Starts ${shortDate(challenge.startDate)}`;
  if (today > challenge.endDate) return 'Waiting for final syncs';
  const left = challengeDates(today, challenge.endDate).length;
  return left === 1 ? 'Last day' : `${left} days left`;
}

export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function ordinal(n: number): string {
  const tail = n % 100 > 10 && n % 100 < 14 ? 0 : n % 10;
  return `${n}${['th', 'st', 'nd', 'rd'][tail] ?? 'th'}`;
}

/** An invite can be answered until the start date ends. */
export const canAnswer = (challenge: Challenge, today: string): boolean =>
  challenge.status !== 'completed' && today <= challenge.startDate;

import { DEFAULT_SCORING_CONFIG, type ScoringConfig } from './schemas/scoring.ts';
import { toInstant } from './time.ts';

/** Fantasy scoring (docs/PLAN.md §5.3, §5.4). All points are integer hundredths: 1 step = 1. */

export const STEP_CAP = 30_000;
export const BONUS_STEPS = 10_000;
const FIRST_PENALTY_BELOW = 5_000;
const SECOND_PENALTY_BELOW = 2_500;
const FLIGHT_CAP = 1_000;
const STAIRS_FLIGHT_CAP = 2_000;
const JACKPOT_BONUS = 1_000;

export const MODIFIERS = [
  'double_steps',
  'jackpot_10k',
  'pure_steps',
  'no_excuses',
  'final_push',
  'early_bird',
  'stairs_day',
] as const;
export type ModifierId = (typeof MODIFIERS)[number];

/** Local hours worth 1.5× under the window modifiers, by the hour row's local start time. */
const WINDOWS: Partial<Record<ModifierId, (localHour: number) => boolean>> = {
  final_push: (hour) => hour >= 20,
  early_bird: (hour) => hour < 9,
};

export interface HourSteps {
  hourStartUtc: string;
  steps: number;
  /**
   * Local hour (0-23) in the home zone, when the database supplies it. The Edge Functions runtime
   * can carry older time zone data than Postgres (seen for America/Vancouver).
   */
  localHour?: number;
}

export interface ScoringInput {
  homeTz: string;
  /** De-duplicated hourly steps of one home-zone day, in any order. */
  hours: readonly HourSteps[];
  flights: number;
  config: ScoringConfig;
  modifier: ModifierId | null;
}

export type ScoreLineKind =
  'steps' | 'cap' | 'modifier' | 'bonus' | 'penalty_under_5000' | 'penalty_under_2500' | 'flights';

export interface DayScore {
  totalHundredths: number;
  /** Real counted steps, before the cap. Used for the bonus, penalties and tiebreakers. */
  steps: number;
  /** Non-zero lines (plus `steps`) that add up to the total. */
  breakdown: { kind: ScoreLineKind; hundredths: number }[];
}

function count(value: number, name: string): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a whole number of 0 or more, got ${value}`);
  }
  return value;
}

/** Bonus, penalties and flights: everything that isn't step points. */
function finish(
  steps: number,
  extra: number,
  flights: number,
  config: ScoringConfig,
  modifier: ModifierId | null,
): DayScore {
  const lines: DayScore['breakdown'] = [{ kind: 'steps', hundredths: steps }];
  const add = (kind: ScoreLineKind, hundredths: number) => {
    if (hundredths !== 0) lines.push({ kind, hundredths });
  };
  add('cap', Math.min(steps, STEP_CAP) - steps);
  add('modifier', extra);
  if (modifier !== 'pure_steps') {
    const penalty = modifier === 'no_excuses' ? 2 : 1;
    if (steps >= BONUS_STEPS) {
      add('bonus', modifier === 'jackpot_10k' ? JACKPOT_BONUS : config.bonusHundredths);
    }
    if (steps < FIRST_PENALTY_BELOW) {
      add('penalty_under_5000', -penalty * config.under5000Hundredths);
    }
    if (steps < SECOND_PENALTY_BELOW) {
      add('penalty_under_2500', -penalty * config.under2500Hundredths);
    }
    if (config.flightsOn) {
      const stairs = modifier === 'stairs_day';
      const value = flights * config.flightHundredths * (stairs ? 2 : 1);
      add('flights', Math.min(value, stairs ? STAIRS_FLIGHT_CAP : FLIGHT_CAP));
    }
  }
  return {
    totalHundredths: lines.reduce((sum, line) => sum + line.hundredths, 0),
    steps,
    breakdown: lines,
  };
}

export function scoreDay({ homeTz, hours, flights, config, modifier }: ScoringInput): DayScore {
  count(flights, 'flights');
  const inWindow = modifier ? WINDOWS[modifier] : undefined;
  const ordered = hours
    .map((row) => ({
      start: toInstant(row.hourStartUtc),
      steps: count(row.steps, 'steps'),
      localHour: row.localHour,
    }))
    .sort((a, b) => +a.start - +b.start);
  let steps = 0;
  let windowSteps = 0;
  for (const row of ordered) {
    const counted = Math.max(0, Math.min(row.steps, STEP_CAP - steps));
    if (inWindow?.(row.localHour ?? row.start.setZone(homeTz).hour)) windowSteps += counted;
    steps += row.steps;
  }
  let extra = 0;
  if (modifier === 'double_steps') extra = Math.min(steps, STEP_CAP);
  // Half of the window steps, rounded half up once for the whole day.
  else if (inWindow) extra = Math.floor((windowSteps + 1) / 2);
  return finish(steps, extra, flights, config, modifier);
}

/** A day with no modifier, where only the totals matter (leaderboard, /sync without hours). */
export function scoreTotals(
  steps: number,
  flights: number,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): DayScore {
  return finish(count(steps, 'steps'), 0, count(flights, 'flights'), config, null);
}

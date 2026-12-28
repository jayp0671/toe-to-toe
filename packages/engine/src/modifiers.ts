import { seededRandom, shuffle } from './random.ts';
import type { ModifierConfig } from './schemas/season.ts';
import type { ModifierId } from './scoring.ts';
import type { LocalDate } from './time.ts';

const PER_SEASON = { low: 2, medium: 4, high: 8 } as const;

export interface DrawInput {
  /** The regular-season dates, in order. */
  dates: readonly LocalDate[];
  config: ModifierConfig;
  flightsOn: boolean;
  seed: string;
}

/** Modifier days (docs/PLAN.md §5.4): at most one a day, never two days in a row. */
export function drawModifiers({
  dates,
  config,
  flightsOn,
  seed,
}: DrawInput): { date: LocalDate; type: ModifierId }[] {
  const types = config.types.filter((type) => flightsOn || type !== 'stairs_day');
  if (!config.enabled || types.length === 0) return [];
  const next = seededRandom(`modifiers|${seed}`);
  const count = Math.min(PER_SEASON[config.frequency], Math.ceil(dates.length / 2));
  // Choose from a range shortened by the gaps, then add the gaps back: no two are neighbours.
  const slots = shuffle(
    Array.from({ length: dates.length - count + 1 }, (_, i) => i),
    next,
  )
    .slice(0, count)
    .sort((a, b) => a - b);
  return slots.map((slot, i) => ({
    date: dates[slot + i] as LocalDate,
    type: types[next() % types.length] as ModifierId,
  }));
}

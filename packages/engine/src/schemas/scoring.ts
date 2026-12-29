import { z } from 'zod';

/**
 * A season's frozen scoring values (docs/PLAN.md §5.3). The commissioner may change the bonus, both
 * penalties and the flights value; the 10,000 goal, step rate and 30,000 cap are fixed. Points are
 * integer hundredths; penalties are stored as positive amounts.
 */
const points = z.int().min(0).max(100_000);

export const ScoringConfigSchema = z.object({
  bonusHundredths: points.default(500),
  under5000Hundredths: points.default(500),
  under2500Hundredths: points.default(500),
  flightsOn: z.boolean().default(false),
  flightHundredths: points.default(25),
});
export type ScoringConfig = z.infer<typeof ScoringConfigSchema>;

export const DEFAULT_SCORING_CONFIG: ScoringConfig = Object.freeze(ScoringConfigSchema.parse({}));

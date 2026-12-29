import { describe, expect, it } from 'vitest';
import { stepsToLead } from './matchup.ts';
import { DEFAULT_SCORING_CONFIG } from './schemas/scoring.ts';
import { scoreDay, type ScoringInput } from './scoring.ts';

const now = '2027-01-10T22:00:00Z';
const mine = (steps: number): ScoringInput => ({
  homeTz: 'America/New_York',
  hours: [{ hourStartUtc: '2027-01-10T15:00:00Z', steps }],
  flights: 0,
  config: DEFAULT_SCORING_CONFIG,
  modifier: null,
});
const scoreWith = (steps: number, extra: number) =>
  scoreDay({
    ...mine(steps),
    hours: [...mine(steps).hours, { hourStartUtc: now, steps: extra }],
  }).totalHundredths;

describe('stepsToLead', () => {
  it('is the fewest extra steps that beat the target, bonuses and penalties included', () => {
    expect(stepsToLead(mine(8000), 8639, now)).toBe(640);
    // Crossing 5,000 drops a penalty, so far fewer steps than the point gap are needed.
    const needed = stepsToLead(mine(4990), 4800, now) as number;
    expect(needed).toBe(10);
    expect(scoreWith(4990, needed)).toBeGreaterThan(4800);
    expect(scoreWith(4990, needed - 1)).toBeLessThanOrEqual(4800);
  });

  it('is 0 when already ahead and null when the cap makes it impossible', () => {
    expect(stepsToLead(mine(9000), 100, now)).toBe(0);
    expect(stepsToLead(mine(30000), 40000, now)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { DEFAULT_SCORING_CONFIG, ScoringConfigSchema } from './schemas/scoring.ts';
import { MODIFIERS, scoreDay, scoreTotals, type ModifierId } from './scoring.ts';

const NY = 'America/New_York';
/** An hourly row for a local hour of Jan 10 2027 in New York (UTC-5). */
const at = (localHour: number, steps: number) => ({
  hourStartUtc: new Date(Date.UTC(2027, 0, 10, localHour + 5)).toISOString(),
  steps,
});
const score = (
  steps: ReturnType<typeof at>[],
  modifier: ModifierId | null = null,
  extra: { flights?: number; flightsOn?: boolean; homeTz?: string } = {},
) =>
  scoreDay({
    homeTz: extra.homeTz ?? NY,
    hours: steps,
    flights: extra.flights ?? 0,
    config: { ...DEFAULT_SCORING_CONFIG, flightsOn: extra.flightsOn ?? false },
    modifier,
  });
const total = (...args: Parameters<typeof score>) => score(...args).totalHundredths;

describe('§5.3 examples (golden)', () => {
  it.each([
    [2263, 1263],
    [4300, 3800],
    [8547, 8547],
    [9999, 9999],
    [10000, 10500],
    [12638, 13138],
    [34210, 30500],
  ])('%i steps scores %i', (steps, expected) => {
    expect(total([at(12, steps)])).toBe(expected);
  });

  it('Early Bird: 10,431 with 3,001 before 9 AM is 124.32', () => {
    expect(total([at(7, 3001), at(12, 7430)], 'early_bird')).toBe(12432);
  });
});

describe('thresholds', () => {
  it.each([
    [0, -1000],
    [2499, 2499 - 1000],
    [2500, 2500 - 500],
    [4999, 4999 - 500],
    [5000, 5000],
  ])('%i steps scores %i', (steps, expected) => {
    expect(total([at(12, steps)])).toBe(expected);
  });
});

describe('modifiers (§5.4)', () => {
  it('lists all seven', () => {
    expect(MODIFIERS).toHaveLength(7);
  });

  it('Double Steps doubles step points only', () => {
    expect(total([at(12, 12000)], 'double_steps')).toBe(24500);
    expect(total([at(12, 2000)], 'double_steps')).toBe(4000 - 1000);
    expect(total([at(12, 6000)], 'double_steps')).toBe(12000); // thresholds use real steps
  });

  it('10K Jackpot makes the bonus 10.00', () => {
    expect(total([at(12, 10000)], 'jackpot_10k')).toBe(11000);
    expect(total([at(12, 9999)], 'jackpot_10k')).toBe(9999);
  });

  it('Pure Steps has no bonus, penalties or flights', () => {
    expect(total([at(12, 10000)], 'pure_steps')).toBe(10000);
    expect(total([at(12, 100)], 'pure_steps', { flights: 8, flightsOn: true })).toBe(100);
  });

  it('No Excuses doubles both penalties', () => {
    expect(total([at(12, 2000)], 'no_excuses')).toBe(0);
    expect(total([at(12, 4000)], 'no_excuses')).toBe(3000);
    expect(total([at(12, 10000)], 'no_excuses')).toBe(10500);
  });

  it('Final Push is 1.5× from 8:00 PM to 11:59 PM', () => {
    expect(total([at(19, 5000), at(20, 1000), at(23, 1000)], 'final_push')).toBe(8000);
  });

  it('Early Bird is 1.5× from midnight to 8:59 AM', () => {
    expect(total([at(0, 1000), at(8, 1000), at(9, 4000)], 'early_bird')).toBe(7000);
  });

  it('adds every window before rounding half up once', () => {
    // Two odd hours: rounding each would give 2 extra halves; the sum is even.
    expect(total([at(1, 3), at(2, 3), at(12, 5000)], 'early_bird')).toBe(5009);
  });

  it('uses the home zone for the window', () => {
    // 01:00 UTC on Jan 11 is 8 PM in New York and 9 PM in Halifax; 23:00 UTC is 6 PM / 7 PM.
    const rows = [
      { hourStartUtc: '2027-01-10T23:00:00Z', steps: 3000 },
      { hourStartUtc: '2027-01-11T00:00:00Z', steps: 2000 },
    ];
    expect(total(rows, 'final_push')).toBe(5000);
    expect(total(rows, 'final_push', { homeTz: 'America/Halifax' })).toBe(6000);
  });

  it('Stairs Day doubles flight points and the cap, only with flights on', () => {
    const day = [at(12, 6000)];
    expect(total(day, 'stairs_day', { flights: 8, flightsOn: true })).toBe(6400);
    expect(total(day, 'stairs_day', { flights: 100, flightsOn: true })).toBe(8000);
    expect(total(day, 'stairs_day', { flights: 8 })).toBe(6000);
  });
});

describe('local hour from the database', () => {
  it('wins over this runtime’s time zone data', () => {
    // An outdated runtime would call 03:00 UTC 7 PM in Vancouver; Postgres says 8 PM.
    const rows = [{ hourStartUtc: '2027-01-11T03:00:00Z', steps: 6000, localHour: 20 }];
    expect(total(rows, 'final_push', { homeTz: 'Etc/GMT+8' })).toBe(9000);
  });
});

describe('flights', () => {
  it('scores 0.25 a flight up to 10.00 when on', () => {
    expect(total([at(12, 6000)], null, { flights: 4, flightsOn: true })).toBe(6100);
    expect(total([at(12, 6000)], null, { flights: 41, flightsOn: true })).toBe(7000);
    expect(total([at(12, 6000)], null, { flights: 41 })).toBe(6000);
  });
});

describe('30,000 cap', () => {
  it('counts steps in time order, even when the cap lands inside a Final Push hour', () => {
    // 29,000 before 8 PM leaves 1,000 counted in the window, whatever order rows arrive in.
    const rows = [at(20, 4000), at(12, 29000), at(21, 2000)];
    expect(total(rows, 'final_push')).toBe(30000 + 500 + 500);
  });

  it('keeps an Early Bird bonus on early steps', () => {
    expect(total([at(6, 3000), at(12, 40000)], 'early_bird')).toBe(30000 + 1500 + 500);
  });
});

describe('breakdown', () => {
  it('adds up to the total', () => {
    const result = score([at(2, 3001), at(12, 33000)], 'early_bird', {
      flights: 4,
      flightsOn: true,
    });
    expect(result.breakdown).toEqual([
      { kind: 'steps', hundredths: 36001 },
      { kind: 'cap', hundredths: -6001 },
      { kind: 'modifier', hundredths: 1501 },
      { kind: 'bonus', hundredths: 500 },
      { kind: 'flights', hundredths: 100 },
    ]);
    expect(result.totalHundredths).toBe(32101);
    expect(result.steps).toBe(36001);
  });

  it('lists both penalties', () => {
    expect(score([at(12, 100)]).breakdown.map((line) => line.kind)).toEqual([
      'steps',
      'penalty_under_5000',
      'penalty_under_2500',
    ]);
  });
});

describe('inputs', () => {
  it('uses the frozen config values', () => {
    const config = ScoringConfigSchema.parse({ bonusHundredths: 700, under5000Hundredths: 0 });
    expect(scoreTotals(10000, 0, config).totalHundredths).toBe(10700);
    expect(scoreTotals(3000, 0, config).totalHundredths).toBe(3000);
    expect(scoreTotals(3000, 0).totalHundredths).toBe(2500);
  });

  it('rejects fractions and negatives', () => {
    expect(() => scoreTotals(1.5, 0)).toThrow(RangeError);
    expect(() => scoreTotals(1, -1)).toThrow(RangeError);
    expect(() => total([at(1, -5)])).toThrow(RangeError);
  });
});

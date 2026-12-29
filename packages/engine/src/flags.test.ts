import { describe, expect, it } from 'vitest';
import { flagReasons, voidsDay } from './flags.ts';

const flat = (n: number) => Array.from({ length: n }, () => 8_000);

describe('flag triggers (§5.10)', () => {
  it('flags more than 40,000 steps, not exactly 40,000', () => {
    expect(flagReasons({ steps: 40_000, maxHour: 0, history: [] })).toEqual([]);
    expect(flagReasons({ steps: 40_001, maxHour: 0, history: [] })).toEqual(['over_40k']);
  });
  it('flags any hour over 12,000', () => {
    expect(flagReasons({ steps: 20_000, maxHour: 12_000, history: [] })).toEqual([]);
    expect(flagReasons({ steps: 20_000, maxHour: 12_001, history: [] })).toEqual(['hour_over_12k']);
  });
  it('flags over 2.5x the average once 7 days of history exist', () => {
    expect(flagReasons({ steps: 30_000, maxHour: 0, history: flat(6) })).toEqual([]);
    expect(flagReasons({ steps: 20_000, maxHour: 0, history: flat(7) })).toEqual([]);
    expect(flagReasons({ steps: 20_001, maxHour: 0, history: flat(7) })).toEqual(['over_average']);
  });
});

describe('vote outcome (§5.10)', () => {
  // Other active players in an 8, 9 and 10 player crew.
  it.each([
    [7, 3, false],
    [7, 4, true],
    [8, 4, false],
    [8, 5, true],
    [9, 4, false],
    [9, 5, true],
  ])('%i others, %i void votes', (others, votes, voided) => {
    expect(voidsDay(votes, others)).toBe(voided);
  });
  it('stands with no votes', () => expect(voidsDay(0, 7)).toBe(false));
});

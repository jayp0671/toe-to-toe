/* eslint-disable @typescript-eslint/no-non-null-assertion -- index checked by the test */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { drawModifiers } from './modifiers.ts';
import { DEFAULT_MODIFIER_CONFIG, ModifierConfigSchema } from './schemas/season.ts';

const dates = Array.from({ length: 23 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`);
const draw = (over = {}, seed = 's', flightsOn = false, days = dates) =>
  drawModifiers({ dates: days, config: ModifierConfigSchema.parse(over), flightsOn, seed });

describe('drawModifiers (§5.4)', () => {
  it('defaults to everything on at Medium, off in playoffs', () => {
    expect(DEFAULT_MODIFIER_CONFIG).toMatchObject({
      enabled: true,
      frequency: 'medium',
      playoffs: false,
    });
    expect(DEFAULT_MODIFIER_CONFIG.types).toHaveLength(7);
  });

  it.each([
    ['low', 2],
    ['medium', 4],
    ['high', 8],
  ])('%s draws %i days', (frequency, count) => {
    expect(draw({ frequency })).toHaveLength(count as number);
  });

  it('draws nothing when the master switch is off or no type is left', () => {
    expect(draw({ enabled: false })).toEqual([]);
    expect(draw({ types: [] })).toEqual([]);
    expect(draw({ types: ['stairs_day'] })).toEqual([]);
    expect(draw({ types: ['stairs_day'] }, 's', true)).toHaveLength(4);
  });

  it('never puts two on one day or on consecutive days, and skips Stairs Day with flights off', () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 7, max: 27 }), (seed, length) => {
        const days = Array.from({ length }, (_, i) => String(i).padStart(2, '0'));
        const drawn = draw({ frequency: 'high' }, seed, false, days);
        const at = drawn.map((m) => days.indexOf(m.date));
        expect(at.every((n, i) => i === 0 || n - at[i - 1]! >= 2)).toBe(true);
        expect(drawn.length).toBe(Math.min(8, Math.ceil(length / 2)));
        expect(drawn.some((m) => m.type === 'stairs_day')).toBe(false);
      }),
      { numRuns: 200, seed: 1 },
    );
  });

  it('is deterministic per seed', () => {
    expect(draw({}, 'a')).toEqual(draw({}, 'a'));
    expect(draw({}, 'a')).not.toEqual(draw({}, 'b'));
  });
});

import { describe, expect, it } from 'vitest';
import { profileSchema } from './schemas/profile.ts';

const ok = { display_name: ' Jay ', username: 'Jay_1', default_tz: 'America/Halifax' };

describe('profileSchema', () => {
  it('trims the name and lower-cases the username', () => {
    expect(profileSchema.parse(ok)).toEqual({ ...ok, display_name: 'Jay', username: 'jay_1' });
  });

  it.each([
    { display_name: '  ' },
    { username: 'ab' },
    { username: 'has space' },
    { default_tz: 'EST' },
    { default_tz: 'America/Nowhere' },
  ])('rejects %o', (bad) => {
    expect(profileSchema.safeParse({ ...ok, ...bad }).success).toBe(false);
  });
});

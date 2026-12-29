import { describe, expect, it } from 'vitest';
import { authError } from './auth-error.ts';

describe('authError', () => {
  it('never passes the server message through', () => {
    const error = { status: 500, message: 'Database error saving new user' };
    expect(authError(error)).toBe('Could not sign in. Check your connection and try again.');
  });
  it('explains rate limits and bad codes', () => {
    expect(authError({ status: 429 })).toContain('Wait a minute');
    expect(authError({ status: 403, code: 'otp_expired' })).toContain('wrong or has expired');
  });
});

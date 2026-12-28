import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Client } from '../lib/supabase.ts';
import { SignInScreen } from './sign-in-screen.tsx';

const signInWithOtp = vi.fn(async () => ({ error: null }));
const verifyOtp = vi.fn(async () => ({ error: null }));
const client = { auth: { signInWithOtp, verifyOtp } } as unknown as Client;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

async function sendCode() {
  render(<SignInScreen client={client} />);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: ' Jay@X.test ' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Email me a code' })));
}

describe('SignInScreen', () => {
  it('sends a code, then signs in as soon as 6 digits are typed', async () => {
    await sendCode();
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: 'jay@x.test',
      options: { shouldCreateUser: true },
    });
    await act(async () => {
      fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } });
    });
    expect(verifyOtp).toHaveBeenCalledWith({ email: 'jay@x.test', token: '123456', type: 'email' });
  });

  it('allows a resend only after 30 seconds', async () => {
    await sendCode();
    const resend = () => screen.getByRole<HTMLButtonElement>('button', { name: /Resend/ });
    expect(resend().disabled).toBe(true);
    for (let s = 0; s < 30; s++) act(() => vi.advanceTimersByTime(1000));
    expect(resend().disabled).toBe(false);
    await act(async () => fireEvent.click(resend()));
    expect(signInWithOtp).toHaveBeenCalledTimes(2);
  });
});

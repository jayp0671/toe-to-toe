import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/button.tsx';
import { Field } from '../components/field.tsx';
import { authError } from './auth-error.ts';
import { cleanOtpCode } from '../debug/debug-format.ts';
import { Frame } from '../onboarding/frame.tsx';
import type { Client } from '../lib/supabase.ts';

const RESEND_SECONDS = 30;

/** Email, then the 6-digit code from the email. No magic links. */
export function SignInScreen({ client }: { client: Client }) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function send(address: string) {
    setBusy(true);
    setError(undefined);
    const result = await client.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: true },
    });
    setBusy(false);
    if (result.error) return setError(authError(result.error));
    setSentTo(address);
    setWait(RESEND_SECONDS);
  }

  async function verify(address: string, typed: string) {
    const token = cleanOtpCode(typed);
    if (!token) return;
    setBusy(true);
    setError(undefined);
    const result = await client.auth.verifyOtp({ email: address, token, type: 'email' });
    setBusy(false);
    if (result.error) setError(authError(result.error));
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (sentTo) void verify(sentTo, code);
    else void send(email.trim().toLowerCase());
  };

  return (
    <Frame step={3} title={sentTo ? 'Enter your code' : 'Sign in'}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        {sentTo ? (
          <>
            <p className="text-text-2">We sent a 6-digit code to {sentTo}.</p>
            <Field
              key="code"
              label="6-digit code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              maxLength={7}
              value={code}
              error={error}
              onChange={(event) => {
                setCode(event.target.value);
                if (cleanOtpCode(event.target.value)) void verify(sentTo, event.target.value);
              }}
            />
            <Button type="submit" loading={busy}>
              Sign in
            </Button>
            <Button
              variant="secondary"
              disabled={wait > 0 || busy}
              onClick={() => void send(sentTo)}
            >
              {wait > 0 ? `Resend in ${wait} s` : 'Resend code'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setSentTo(null);
                setCode('');
                setError(undefined);
              }}
            >
              Use a different email
            </Button>
          </>
        ) : (
          <>
            <Field
              key="email"
              label="Email"
              type="email"
              autoComplete="email"
              required
              value={email}
              error={error}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Button type="submit" loading={busy}>
              Email me a code
            </Button>
          </>
        )}
      </form>
    </Frame>
  );
}

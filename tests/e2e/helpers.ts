import { expect, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { systemClock } from '../../packages/engine/src/clock.ts';

const MAIL = 'http://127.0.0.1:54324/api/v1';

/** The 6-digit code from the newest email to `email` in the local mail catcher (Mailpit). */
export async function codeFor(email: string): Promise<string> {
  let code = '';
  await expect
    .poll(async () => {
      const list = (await (await fetch(`${MAIL}/search?query=to:${email}`)).json()) as {
        messages: { ID: string }[];
      };
      const id = list.messages[0]?.ID;
      if (!id) return '';
      const mail = (await (await fetch(`${MAIL}/message/${id}`)).json()) as { Text: string };
      code = /\b\d{6}\b/.exec(mail.Text)?.[0] ?? '';
      return code;
    })
    .not.toBe('');
  return code;
}

export async function signIn(page: Page, email: string): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').fill(await codeFor(email));
}

export const newEmail = (tag: string) => `e2e-${tag}-${randomId()}@toe-to-toe.test`;
const randomId = () => Math.random().toString(36).slice(2, 8);

/** Behave like the app opened from the Home Screen. */
export const standalone = (context: BrowserContext) =>
  context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));

/** Skips onboarding for tests that are about something else. */
async function finishOnboarding(username: string): Promise<void> {
  const status = execSync('pnpm exec supabase status -o env', { encoding: 'utf8' });
  const read = (name: string) => new RegExp(`^${name}="?([^"\\n]*)`, 'm').exec(status)?.[1] ?? '';
  const key = read('SERVICE_ROLE_KEY');
  const res = await fetch(`${read('API_URL')}/rest/v1/users?username=eq.${username}`, {
    method: 'PATCH',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ onboarding_step: 'done' }),
  });
  expect(res.ok).toBe(true);
}

/** A signed-in player with a finished profile and onboarding, on the Home tab. */
export async function newPlayer(page: Page, email: string, name: string): Promise<void> {
  await standalone(page.context());
  await page.goto('/');
  await page.getByRole('button', { name: 'Get started' }).click();
  await signIn(page, email);
  const username = `e_${randomId()}`;
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Username').fill(username);
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Join your crew' })).toBeVisible();
  await finishOnboarding(username);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

/** What the Shortcut sends: one short walk that just ended. */
export async function syncSteps(request: APIRequestContext, key: string): Promise<void> {
  const at = (msAgo: number) => systemClock.now().minus(msAgo).toISO();
  const res = await request.post('http://127.0.0.1:54321/functions/v1/sync', {
    headers: { Authorization: `Bearer ${key}` },
    data: {
      v: 1,
      kind: 'samples',
      sent_at: at(0),
      device_tz: 'America/Halifax',
      shortcut_version: '1.0',
      metrics: { steps: [{ s: at(2000), e: at(1000), n: 4231, src: 'iPhone' }] },
    },
  });
  expect(res.status()).toBe(200);
}

/** Service-role calls to the local stack. */
export function service() {
  const status = execSync('pnpm exec supabase status -o env', { encoding: 'utf8' });
  const read = (name: string) => new RegExp(`^${name}="?([^"\\n]*)`, 'm').exec(status)?.[1] ?? '';
  const key = read('SERVICE_ROLE_KEY');
  return async (path: string, body?: unknown, method = 'POST', headers = {}) => {
    const res = await fetch(`${read('API_URL')}${path}`, {
      method,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    expect(res.ok, `${path} ${res.status}`).toBe(true);
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as { id: string }[] & { id: string };
  };
}

/**
 * Deletes seasons a test made by hand. Their games don't follow the scheduler's calendar, so the
 * nightly check (and a later `pnpm sim`) would report them as wrong.
 */
export async function removeSeasons(ids: string[]): Promise<void> {
  const api = service();
  for (const id of ids.splice(0)) await api(`/rest/v1/seasons?id=eq.${id}`, undefined, 'DELETE');
}

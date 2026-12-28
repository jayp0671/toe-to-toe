import { expect, test, type APIRequestContext } from '@playwright/test';
import { systemClock } from '../../packages/engine/src/clock.ts';
import { newEmail, signIn, standalone } from './helpers.ts';

/** What the Shortcut sends: one short walk that just ended. */
async function syncSteps(request: APIRequestContext, key: string): Promise<void> {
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

test('welcome to done, resuming where it stopped', async ({ page, context, request }) => {
  await standalone(context);
  await context.addInitScript(() => {
    Notification.requestPermission = () => Promise.resolve('granted');
  });
  const email = newEmail('onboard');
  await page.goto('/');
  await page.getByRole('button', { name: 'Get started' }).click();
  await signIn(page, email);

  await page.getByLabel('Name', { exact: true }).fill('Eve Tester');
  await page.getByLabel('Username').fill(`o_${email.slice(12, 18)}`);
  await page.getByLabel('Search time zones').fill('halifax');
  await page.getByLabel('Home time zone').selectOption('America/Halifax');
  await page.getByRole('button', { name: 'Use 🦊' }).click();
  await page.getByRole('button', { name: 'Save profile' }).click();

  await page.getByLabel('Crew name').fill('Onboarders');
  await page.getByRole('button', { name: 'Create crew' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Allow notifications' }).click();

  await expect(page.getByText('Waiting for your first sync…')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Copy sync key' }).click();
  await syncSteps(request, await page.getByTestId('sync-key').innerText());
  await expect(page.getByText('Got it: 4,231 steps')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByRole('button', { name: 'I set it up' }).click();
  await expect(page.getByText('We counted 4,231 steps today.')).toBeVisible();
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();

  // Signed in and done after a reload; the profile was saved.
  await page.reload();
  await page.getByRole('link', { name: 'Open profile' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Eve Tester');
  await expect(page.getByLabel('Home time zone')).toHaveValue('America/Halifax');
});

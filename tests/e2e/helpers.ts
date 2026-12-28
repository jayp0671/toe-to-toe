import { expect, type Page } from '@playwright/test';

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

/** A signed-in player with a finished profile, on the Home tab. */
export async function newPlayer(page: Page, email: string, name: string): Promise<void> {
  await page.goto('/');
  await signIn(page, email);
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Username').fill(`e_${randomId()}`);
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
}

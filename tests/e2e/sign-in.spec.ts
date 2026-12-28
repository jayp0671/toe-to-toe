import { expect, test } from '@playwright/test';
import { newEmail, signIn } from './helpers.ts';

test('sign in with the emailed code, set up a profile, stay signed in', async ({ page }) => {
  const email = newEmail('signin');
  const username = email.slice(11, 17);
  await page.goto('/');
  await signIn(page, email);

  await page.getByLabel('Name', { exact: true }).fill('Eve Tester');
  await page.getByLabel('Username').fill(`e_${username}`);
  await page.getByLabel('Search time zones').fill('halifax');
  await page.getByLabel('Home time zone').selectOption('America/Halifax');
  await page.getByRole('button', { name: 'Use 🦊' }).click();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();

  await page.reload();
  await page.getByRole('link', { name: 'Open profile' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Eve Tester');
  await expect(page.getByLabel('Home time zone')).toHaveValue('America/Halifax');
});

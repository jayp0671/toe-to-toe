import { expect, test } from '@playwright/test';
import { newEmail, newPlayer } from './helpers.ts';

test('/privacy loads without signing in', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
});

test('a player can delete their account', async ({ page }) => {
  await newPlayer(page, newEmail('delete'), 'Doomed');
  await page.getByRole('link', { name: 'Open profile' }).click();
  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible();
});

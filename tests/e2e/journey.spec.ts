import { expect, test } from '@playwright/test';
import { newEmail, newPlayer } from './helpers.ts';

test('challenges tab and journey screen', async ({ page }) => {
  await newPlayer(page, newEmail('j'), 'Jo');
  await page.goto('/challenges');
  await expect(page.getByText('Join a crew to start challenges.')).toBeVisible();
  await page.goto('/journey');
  await expect(page.getByText('Join a crew to start a Journey.')).toBeVisible();
  await page.goto('/crew');
  await page.getByLabel(/Crew name/).fill('Walkers');
  await page.getByRole('button', { name: /Create/ }).click();
  await expect(page.getByText('Walkers').first()).toBeVisible();
  await page.goto('/journey');
  await page.getByRole('button', { name: 'Start the Journey' }).click();
  await expect(page.getByText('0.0 of 1,415 mi')).toBeVisible();
  await expect(page.getByRole('img', { name: /New York → Miami/ })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'New York → Miami' })).toBeVisible();
});

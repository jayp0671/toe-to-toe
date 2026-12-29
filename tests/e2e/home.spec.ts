import { expect, test } from '@playwright/test';
import { newEmail, newPlayer, standalone, syncSteps } from './helpers.ts';

test("a crew mate's sync shows up without a refresh", async ({ browser, request }) => {
  const open = async (name: string) => {
    const context = await browser.newContext();
    await standalone(context);
    const page = await context.newPage();
    await newPlayer(page, newEmail(name), name);
    return page;
  };
  const ana = await open('Ana');
  const ben = await open('Ben');

  await ana.getByRole('link', { name: 'Crew' }).click();
  await ana.getByLabel('Crew name').fill('Live');
  await ana.getByRole('button', { name: 'Create crew' }).click();
  const code = await ana.getByTestId('invite-code').innerText();
  await ben.goto(`/join/${code}`);
  await ben.getByRole('button', { name: 'Find crew' }).click();
  await ben.getByRole('button', { name: 'Join Live' }).click();
  await ana.getByRole('link', { name: 'Home' }).click();
  await expect(ana.getByText('Nobody has synced yet today.')).toBeVisible();

  await ben.getByRole('link', { name: 'Open profile' }).click();
  await ben.getByRole('link', { name: 'Sync setup' }).click();
  await ben.getByRole('button', { name: 'Copy sync key' }).click();
  await syncSteps(request, await ben.getByTestId('sync-key').innerText());

  await expect(ana.getByRole('listitem', { name: /1, Ben, 4,231 steps/ })).toBeVisible();
});

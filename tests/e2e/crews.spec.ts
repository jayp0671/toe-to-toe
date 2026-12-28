import { expect, test, type Browser, type Page } from '@playwright/test';
import { newEmail, newPlayer } from './helpers.ts';

async function open(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await newPlayer(page, newEmail(name), name);
  await page.getByRole('link', { name: 'Crew' }).click();
  return page;
}

async function create(page: Page, crew: string): Promise<string> {
  await page.getByLabel('Crew name').fill(crew);
  await page.getByRole('button', { name: 'Create crew' }).click();
  return page.getByTestId('invite-code').innerText();
}

test('crew members see each other; another crew does not', async ({ browser }) => {
  const [ana, ben, cal] = [
    await open(browser, 'Ana'),
    await open(browser, 'Ben'),
    await open(browser, 'Cal'),
  ];
  const code = await create(ana, 'Alpha');
  await create(cal, 'Gamma');

  await ben.goto(`/join/${code}`);
  await ben.getByRole('button', { name: 'Find crew' }).click();
  await ben.getByRole('button', { name: 'Join Alpha' }).click();

  const members = (page: Page) => page.getByRole('list', { name: 'Members' });
  await expect(members(ben)).toContainText('Ana');
  await expect(members(ben)).toContainText('Ben (you)');
  await ana.reload();
  await expect(members(ana)).toContainText('Ben');
  await cal.reload();
  await expect(members(cal)).not.toContainText(/Ana|Ben/);
});

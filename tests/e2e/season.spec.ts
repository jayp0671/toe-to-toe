/* eslint-disable @typescript-eslint/no-non-null-assertion -- rows the test just created */
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { systemClock } from '../../packages/engine/src/clock.ts';
import { dayWindow, localDateOf } from '../../packages/engine/src/time.ts';
import { newEmail, newPlayer, removeSeasons, service, syncSteps } from './helpers.ts';

// syncSteps reports America/Halifax, so the whole crew plays there.
const TZ = 'America/Halifax';

const seasons: string[] = [];
test.afterEach(() => removeSeasons(seasons));

/** Ana signed in as commissioner of a new crew of four. */
async function crewOfFour(page: Page) {
  const api = service();
  const email = newEmail('season');
  await newPlayer(page, email, 'Ana');
  await page.getByRole('link', { name: 'Crew' }).click();
  await page.getByLabel('Crew name').fill('Season');
  await page.getByRole('button', { name: 'Create crew' }).click();
  const code = await page.getByTestId('invite-code').innerText();
  const [ana] = await api(`/rest/v1/users?email=eq.${email}`, undefined, 'GET');
  const [crew] = await api(`/rest/v1/crews?invite_code=eq.${code}`, undefined, 'GET');
  const ids = [ana!.id];
  for (const name of ['Ben', 'Cy', 'Di']) {
    const address = newEmail(name);
    const user = await api('/auth/v1/admin/users', { email: address, email_confirm: true });
    await api('/rest/v1/users', {
      id: user.id,
      email: address,
      display_name: name,
      username: `s_${randomUUID().slice(0, 8)}`,
      default_tz: TZ,
    });
    await api('/rest/v1/rpc/crew_join', { p_user_id: user.id, p_invite_code: code });
    ids.push(user.id);
  }
  return { api, crewId: crew!.id, ids };
}

const thisMonth = () => `${localDateOf(systemClock.now(), TZ).slice(0, 7)}-01`;

test('sign up with a home zone; settings lock once the season starts', async ({ page }) => {
  const { api, crewId, ids } = await crewOfFour(page);
  const month = systemClock.now().plus({ months: 1 }).toFormat('yyyy-MM-01');
  const [season] = await api('/rest/v1/seasons', { crew_id: crewId, month, start_date: month });
  seasons.push(season!.id);

  await page.getByRole('link', { name: 'Fantasy' }).click();
  await expect(page.getByText('Your home zone will be')).toBeVisible();
  await page.getByRole('button', { name: /^Join / }).click();
  await expect(page.getByText('You are in.')).toBeVisible();
  const joined = await api(
    `/rest/v1/season_players?season_id=eq.${season!.id}&user_id=eq.${ids[0]}&select=home_tz`,
    undefined,
    'GET',
  );
  expect(joined).toHaveLength(1);

  await page.getByRole('link', { name: 'Commissioner settings' }).click();
  await expect(page.getByRole('button', { name: 'Save settings' })).toBeVisible();
  await api(
    `/rest/v1/seasons?id=eq.${season!.id}`,
    { status: 'live', rosters_locked_at: systemClock.now().toISO() },
    'PATCH',
  );
  await page.reload();
  await expect(page.getByText('Settings are locked for this season.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save settings' })).toHaveCount(0);
});

test('a sync updates the matchup live, and the crew votes on a flagged day', async ({
  page,
  request,
}) => {
  const { api, crewId, ids } = await crewOfFour(page);
  const month = thisMonth();
  const date = localDateOf(systemClock.now(), TZ);
  const [season] = await api('/rest/v1/seasons', {
    crew_id: crewId,
    month,
    start_date: month,
    status: 'live',
    bracket_size: 2,
    rosters_locked_at: systemClock.now().toISO(),
  });
  seasons.push(season!.id);
  const season_id = season!.id;
  await api(
    '/rest/v1/season_players',
    ids.map((user_id) => ({ season_id, user_id, home_tz: TZ })),
  );
  await api('/rest/v1/games', [
    { season_id, date, player_a: ids[0], player_b: ids[1] },
    { season_id, date, player_a: ids[2], player_b: ids[3] },
  ]);
  await api('/rest/v1/daily_stats', {
    user_id: ids[1],
    local_date: date,
    home_tz: TZ,
    steps: 3000,
  });
  await api('/rest/v1/hours', {
    user_id: ids[1],
    hour_start_utc: dayWindow(date, TZ).start.toISO(),
    steps: 3000,
  });
  await api('/rest/v1/day_flags', {
    season_id,
    user_id: ids[2],
    date,
    steps: 41_882,
    reasons: ['over_40k'],
    closes_at: systemClock.now().plus({ hours: 12 }).toISO(),
  });

  await page.getByRole('link', { name: 'Open profile' }).click();
  await page.getByRole('link', { name: 'Sync setup' }).click();
  await page.getByRole('button', { name: 'Copy sync key' }).click();
  const key = await page.getByTestId('sync-key').innerText();
  await page.getByRole('link', { name: 'Fantasy' }).click();
  await expect(page.getByRole('link', { name: /Ben 25\.00/ })).toBeVisible();
  await syncSteps(request, key);
  // No reload: Realtime brings the new score. 4,231 steps, less 5.00 for under 5,000.
  await expect(page.getByRole('link', { name: /You 37\.31, Ben 25\.00/ })).toBeVisible();

  await page.getByText('Reviews', { exact: true }).click();
  await page.getByRole('button', { name: 'Void' }).click();
  await expect(page.getByText(/1 void vote\./)).toBeVisible();

  await page.getByText('Matchup', { exact: true }).click();
  await page.getByRole('link', { name: /You 37\.31/ }).click();
  await page.getByRole('button', { name: '🔥 0' }).click();
  await expect(page.getByRole('button', { name: '🔥 1' })).toBeVisible();
});

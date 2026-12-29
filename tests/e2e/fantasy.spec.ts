/* eslint-disable @typescript-eslint/no-non-null-assertion -- rows the test just created */
import { expect, test } from '@playwright/test';
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { systemClock } from '../../packages/engine/src/clock.ts';
import { dayWindow, localDateOf } from '../../packages/engine/src/time.ts';
import { newEmail, newPlayer } from './helpers.ts';

const TZ = 'America/New_York';

/** Service-role calls to the local stack. */
function service() {
  const status = execSync('pnpm exec supabase status -o env', { encoding: 'utf8' });
  const read = (name: string) => new RegExp(`^${name}="?([^"\\n]*)`, 'm').exec(status)?.[1] ?? '';
  const key = read('SERVICE_ROLE_KEY');
  return async (path: string, body: unknown, method = 'POST', headers = {}) => {
    const res = await fetch(`${read('API_URL')}${path}`, {
      method,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
        ...headers,
      },
      body: JSON.stringify(body),
    });
    expect(res.ok, `${path} ${res.status}`).toBe(true);
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as { id: string }[] & { id: string };
  };
}

test('a matchup goes live, finalizing and final', async ({ page }) => {
  test.setTimeout(90_000);
  const api = service();
  const email = newEmail('fantasy');
  await newPlayer(page, email, 'Ana');
  await page.getByRole('link', { name: 'Crew' }).click();
  await page.getByLabel('Crew name').fill('Fantasy');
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
      username: `f_${randomUUID().slice(0, 8)}`,
      default_tz: TZ,
    });
    await api('/rest/v1/rpc/crew_join', { p_user_id: user.id, p_invite_code: code });
    ids.push(user.id);
  }

  // A season already running, with one game each today and everyone's steps in.
  const date = localDateOf(systemClock.now(), TZ);
  const month = `${date.slice(0, 7)}-01`;
  const [season] = await api('/rest/v1/seasons', {
    crew_id: crew!.id,
    month,
    start_date: month,
    status: 'live',
    bracket_size: 2,
    rosters_locked_at: systemClock.now().toISO(),
  });
  const season_id = season!.id;
  await api(
    '/rest/v1/season_players',
    ids.map((user_id) => ({ season_id, user_id, home_tz: TZ })),
  );
  await api('/rest/v1/games', [
    { season_id, date, player_a: ids[0], player_b: ids[1] },
    { season_id, date, player_a: ids[2], player_b: ids[3] },
  ]);
  const hour = dayWindow(date, TZ).start.toISO();
  const steps = [8432, 7910, 6000, 5000];
  await api(
    '/rest/v1/daily_stats',
    ids.map((user_id, i) => ({ user_id, local_date: date, home_tz: TZ, steps: steps[i] })),
  );
  await api(
    '/rest/v1/hours',
    ids.map((user_id, i) => ({ user_id, hour_start_utc: hour, steps: steps[i] })),
  );

  const tick = async (fakeNow: string) => {
    await api('/rest/v1/app_config?id=is.true', { test_mode: true, fake_now: fakeNow }, 'PATCH');
    await api('/functions/v1/jobs-tick', {}, 'POST', { CRON_SECRET: 'local-dev-cron-secret' });
  };
  try {
    await page.getByRole('link', { name: 'Fantasy' }).click();
    // The scrolling chips must not widen the page.
    await expect
      .poll(() => page.evaluate(() => document.body.scrollWidth <= screen.width))
      .toBe(true);
    const card = page.getByRole('link', { name: /You 84\.32, Ben 79\.10\. You lead by 5\.22\./ });
    await expect(card).toHaveAccessibleName(/^Live\./);

    await tick(dayWindow(date, TZ).end.plus({ hours: 1 }).toISO()!);
    await expect(card).toHaveAccessibleName(/^Finalizing\./);

    await tick(dayWindow(date, TZ).end.plus({ hours: 13 }).toISO()!);
    await expect(
      page.getByRole('link', { name: 'Final. You 84.32, Ben 79.10. You won.' }),
    ).toBeVisible();
    await expect(page.getByRole('list', { name: 'Results' })).toContainText('Ben');

    await page.getByText('Standings', { exact: true }).click();
    await expect(page.getByRole('row').nth(1)).toContainText('Ana');

    await page.getByText('Bracket', { exact: true }).click();
    await expect(page.getByRole('region', { name: 'Final' })).toContainText('Ana');
    await expect
      .poll(() => page.evaluate(() => document.body.scrollWidth <= screen.width))
      .toBe(true);

    await page.getByText('History', { exact: true }).click();
    await expect(page.getByRole('list', { name: 'Scores' })).toContainText('Ana');
    await expect(page.getByRole('list', { name: 'Audit log' })).toContainText('Game final');
    await page.getByRole('link', { name: 'Crew' }).click();
    await page.getByRole('link', { name: 'Record book and trophy room' }).click();
    await expect(page.getByRole('list', { name: 'Records' })).toContainText('Highest game');
    await page.getByRole('link', { name: 'Fantasy' }).click();

    await page.getByText('Schedule', { exact: true }).click();
    // This one-day season goes straight to a final against Ben, so take the earliest game.
    await page.getByRole('link', { name: 'vs Ben' }).first().click();
    await expect(page.getByRole('heading', { name: 'Score breakdown' })).toBeVisible();
  } finally {
    await api('/rest/v1/app_config?id=is.true', { test_mode: false, fake_now: null }, 'PATCH');
  }
});

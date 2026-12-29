// deno-lint-ignore-file no-non-null-assertion
/* eslint-disable @typescript-eslint/no-non-null-assertion -- rows the test just created */
/** Season lifecycle for January 2027 on the fake clock (docs/PLAN.md §5.1, Appendix A3 layer 6). */
import { assert, assertEquals } from '../_shared/asserts.ts';
import {
  clearFakeNow,
  createTestCrew,
  setFakeNow,
  testDb,
  type TestCrew,
} from '../_shared/test_support.ts';
import { createApiHandler } from '../api/handler.ts';
import { createSeasonJobHandler } from './handler.ts';

const db = await testDb();
const api = createApiHandler({ db });
const job = createSeasonJobHandler({ db, cronSecret: 'test-secret' });

async function runAt(iso: string): Promise<void> {
  await setFakeNow(db, iso);
  const res = await job(
    new Request('http://localhost/jobs-season', {
      method: 'POST',
      headers: { CRON_SECRET: 'test-secret' },
    }),
  );
  assertEquals(res.status, 200);
  await res.body?.cancel();
}

async function call(token: string, path: string, body: unknown): Promise<[number, string]> {
  const res = await api(
    new Request(`http://localhost/api${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
  const data = (await res.json()) as { error?: string };
  return [res.status, data.error ?? 'ok'];
}

async function seasonOf(crew: TestCrew) {
  const { data, error } = await db.from('seasons').select('*').eq('crew_id', crew.id);
  if (error) throw error;
  return data;
}

const count = async (table: 'games' | 'byes' | 'modifiers', seasonId: string) =>
  (await db.from(table).select('*', { count: 'exact', head: true }).eq('season_id', seasonId))
    .count;

const SETTINGS = {
  scoring: { bonusHundredths: 700 },
  modifiers: { frequency: 'low' },
  crew_game_on: true,
};

function crewTest(name: string, size: number, fn: (crew: TestCrew) => Promise<void>): void {
  Deno.test(name, async () => {
    await setFakeNow(db, '2026-12-15T12:00:00Z');
    const crew = await createTestCrew(db, size);
    try {
      await fn(crew);
    } finally {
      await crew.remove();
      await clearFakeNow(db);
    }
  });
}

crewTest('401 without the cron secret', 1, async () => {
  const res = await job(new Request('http://localhost/jobs-season', { method: 'POST' }));
  assertEquals(res.status, 401);
  await res.body?.cancel();
});

crewTest('January 2027: open, sign up, lock, publish, go live', 9, async (crew) => {
  await runAt('2026-12-20T13:59:00Z'); // 8:59 AM ET on the 20th
  assertEquals((await seasonOf(crew)).length, 0);
  await runAt('2026-12-20T14:00:00Z');
  await runAt('2026-12-20T14:15:00Z');
  const [opened, ...extra] = await seasonOf(crew);
  assertEquals(extra, []);
  assert(opened);
  assertEquals(
    [opened.month, opened.status, opened.start_date],
    ['2027-01-01', 'signup', '2027-01-01'],
  );
  const season_id = opened.id;

  const tokens = await Promise.all(crew.users.map((u) => u.accessToken()));
  for (const [i, token] of tokens.entries()) {
    const home_tz = i === 0 ? 'America/Vancouver' : 'America/New_York';
    assertEquals(await call(token, '/season/signup', { season_id, home_tz }), [200, 'ok']);
  }
  assertEquals(await call(tokens[1]!, '/admin/settings', { season_id, ...SETTINGS }), [
    403,
    'forbidden',
  ]);
  assertEquals(await call(tokens[0]!, '/admin/settings', { season_id, ...SETTINGS }), [200, 'ok']);

  // 8:00 PM ET on Dec 31: rosters and settings lock, even before the job runs.
  await setFakeNow(db, '2027-01-01T01:00:00Z');
  assertEquals(await call(tokens[0]!, '/admin/settings', { season_id, ...SETTINGS }), [
    409,
    'closed',
  ]);
  await runAt('2027-01-01T01:00:00Z');
  let [season] = await seasonOf(crew);
  assertEquals([season!.status, season!.bracket_size], ['signup', 4]);
  assertEquals((season!.scoring_config as { bonusHundredths: number }).bonusHundredths, 700);
  assertEquals(await count('games', season_id), 0);

  await runAt('2027-01-01T02:00:00Z'); // 9:00 PM
  await runAt('2027-01-01T02:15:00Z');
  [season] = await seasonOf(crew);
  assertEquals(season!.status, 'scheduled');
  // §6: 9 players in 31 days: 20 games and 3 byes each over 23 days.
  assertEquals(await count('games', season_id), 90);
  assertEquals(await count('byes', season_id), 27);
  assertEquals(await count('modifiers', season_id), 2);
  assertEquals(
    await call(tokens[2]!, '/season/signup', { season_id, home_tz: 'America/Halifax' }),
    [409, 'closed'],
  );

  await runAt('2027-01-01T05:00:00Z'); // midnight ET
  [season] = await seasonOf(crew);
  assertEquals(season!.status, 'live');

  // Leaving now makes the player Inactive from their local today.
  assertEquals(await call(tokens[3]!, '/season/leave', { season_id }), [200, 'ok']);
  const left = await db
    .from('season_players')
    .select('status, inactive_from')
    .eq('season_id', season_id)
    .eq('user_id', crew.users[3]!.id)
    .single();
  assertEquals(left.data, { status: 'inactive', inactive_from: '2027-01-01' });

  const actions = await db.from('audit_log').select('action').eq('season_id', season_id);
  const seen = new Set(actions.data?.map((a) => a.action));
  for (const action of [
    'open',
    'signup',
    'settings',
    'rosters_locked',
    'scheduled',
    'live',
    'leave',
  ])
    assert(seen.has(`season.${action}`), action);
});

crewTest('cancelled with 3 players', 4, async (crew) => {
  await runAt('2026-12-20T14:00:00Z');
  const [season] = await seasonOf(crew);
  for (const user of crew.users.slice(0, 3)) {
    const token = await user.accessToken();
    await call(token, '/season/signup', { season_id: season!.id, home_tz: 'America/New_York' });
  }
  await runAt('2027-01-01T02:00:00Z');
  const [after] = await seasonOf(crew);
  assertEquals(after!.status, 'cancelled');
  assertEquals(await count('games', season!.id), 0);
});

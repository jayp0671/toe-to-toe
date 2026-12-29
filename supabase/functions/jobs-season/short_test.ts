/** A first season that starts mid-month (docs/PLAN.md §5.8). */
import { assertEquals } from '../_shared/asserts.ts';
import {
  clearFakeNow,
  createTestCrew,
  setFakeNow,
  testDb,
  type TestUser,
} from '../_shared/test_support.ts';
import { createApiHandler } from '../api/handler.ts';
import { runSeasonJob } from './handler.ts';

const db = await testDb();
const api = createApiHandler({ db });

async function call(user: TestUser, path: string, body: unknown) {
  const res = await api(
    new Request(`http://localhost/api/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await user.accessToken()}` },
      body: JSON.stringify(body),
    }),
  );
  await res.body?.cancel();
  return res.status;
}

Deno.test('the commissioner starts a short first season and it is scheduled', async () => {
  await setFakeNow(db, '2027-06-05T16:00:00Z');
  const crew = await createTestCrew(db, 4);
  try {
    const [boss, other] = crew.users as [TestUser, TestUser];
    const start = (user: TestUser, start_date: string) =>
      call(user, 'admin/short-season', { crew_id: crew.id, start_date });
    assertEquals(await start(other, '2027-06-10'), 403);
    assertEquals(await start(boss, '2027-06-05'), 400);
    assertEquals(await start(boss, '2027-06-21'), 400);
    assertEquals(await start(boss, '2027-06-20'), 200);
    assertEquals(await start(boss, '2027-06-20'), 409);
    const season = await db
      .from('seasons')
      .select('id')
      .eq('crew_id', crew.id)
      .eq('month', '2027-06-01')
      .single();
    const season_id = season.data?.id ?? '';
    for (const user of crew.users) {
      assertEquals(
        await call(user, 'season/signup', { season_id, home_tz: 'America/New_York' }),
        200,
      );
    }
    // 9 PM in New York on June 19: locked and published.
    await setFakeNow(db, '2027-06-20T01:00:00Z');
    await runSeasonJob(db);
    const done = await db.from('seasons').select('status').eq('id', season_id).single();
    assertEquals(done.data?.status, 'scheduled');
    const games = await db.from('games').select('date').eq('season_id', season_id).order('date');
    assertEquals(games.data?.[0]?.date, '2027-06-20');
    // 11 days: 7 regular, 1 rest, 3 playoff.
    assertEquals(new Set(games.data?.map((g) => g.date)).size, 7);
  } finally {
    await crew.remove();
    await clearFakeNow(db);
  }
});

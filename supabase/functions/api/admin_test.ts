/** POST /api/admin/remove-player and /cancel-season (docs/PLAN.md §5.8). */
import { assertEquals } from '../_shared/asserts.ts';
import { createTestCrew, testDb, type TestUser } from '../_shared/test_support.ts';
import { createApiHandler } from './handler.ts';

const db = await testDb();
const api = createApiHandler({ db });

async function call(user: TestUser, route: string, body: unknown) {
  const res = await api(
    new Request(`http://localhost/api/admin/${route}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await user.accessToken()}` },
      body: JSON.stringify(body),
    }),
  );
  await res.body?.cancel();
  return res.status;
}

Deno.test('only the commissioner removes and cancels, with typed confirmation', async () => {
  const crew = await createTestCrew(db, 2);
  try {
    const [boss, other] = crew.users as [TestUser, TestUser];
    const season = await db
      .from('seasons')
      .insert({
        crew_id: crew.id,
        month: '2027-03-01',
        start_date: '2027-03-01',
        status: 'live',
        rosters_locked_at: '2027-02-28T20:00:00Z',
      })
      .select('id')
      .single();
    const season_id = season.data?.id ?? '';
    await db
      .from('season_players')
      .insert(crew.users.map((u) => ({ season_id, user_id: u.id, home_tz: 'America/New_York' })));
    const remove = { season_id, user_id: other.id, confirm: 'REMOVE' };

    assertEquals(await call(other, 'remove-player', remove), 403);
    assertEquals(await call(boss, 'remove-player', { ...remove, confirm: 'yes' }), 400);
    assertEquals(await call(boss, 'remove-player', remove), 200);
    const gone = await db
      .from('season_players')
      .select('status')
      .eq('season_id', season_id)
      .eq('user_id', other.id)
      .single();
    assertEquals(gone.data?.status, 'inactive');

    const cancel = { season_id, confirm: 'CANCEL' };
    assertEquals(await call(other, 'cancel-season', cancel), 403);
    assertEquals(await call(boss, 'cancel-season', cancel), 200);
    assertEquals(await call(boss, 'cancel-season', cancel), 409);
    const log = await db
      .from('audit_log')
      .select('action')
      .eq('season_id', season_id)
      .in('action', ['season.remove_player', 'season.cancelled']);
    assertEquals(log.data?.length, 2);
  } finally {
    await crew.remove();
  }
});

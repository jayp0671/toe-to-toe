/** The nightly check flags a stored score that does not match the hours. */
import { assert, assertEquals } from '../_shared/asserts.ts';
import { createTestCrew, testDb } from '../_shared/test_support.ts';
import { checkSeason, createInvariantsJobHandler } from './handler.ts';

const db = await testDb();

Deno.test('cron only', async () => {
  const handler = createInvariantsJobHandler({ db, cronSecret: 'test-secret' });
  const res = await handler(new Request('http://localhost/jobs-invariants', { method: 'POST' }));
  assertEquals(res.status, 401);
  await res.body?.cancel();
});

Deno.test('a tampered game is reported', async () => {
  const crew = await createTestCrew(db, 2);
  try {
    const [a, b] = crew.users.map((u) => u.id) as [string, string];
    const season = await db
      .from('seasons')
      .insert({ crew_id: crew.id, month: '2027-05-01', start_date: '2027-05-01', status: 'live' })
      .select('id')
      .single();
    const season_id = season.data?.id ?? '';
    await db
      .from('season_players')
      .insert([a, b].map((user_id) => ({ season_id, user_id, home_tz: 'America/New_York' })));
    assertEquals(
      (await checkSeason(db, season_id)).filter((p) => p.includes('game')),
      [],
    );
    // Final without any locked day behind it.
    await db.from('games').insert({
      season_id,
      date: '2027-05-01',
      player_a: a,
      player_b: b,
      status: 'final',
      score_a: 999,
      score_b: 1,
      winner: a,
    });
    const problems = await checkSeason(db, season_id);
    assert(problems.some((p) => p.includes('final but not decided')));
  } finally {
    await crew.remove();
  }
});

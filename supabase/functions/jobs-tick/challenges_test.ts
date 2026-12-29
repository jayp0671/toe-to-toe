// deno-lint-ignore-file no-non-null-assertion
/* eslint-disable @typescript-eslint/no-non-null-assertion -- rows the test just created */
/** A Race and a King of the Hill at once (checkpoint P5.1): invite, accept, lock, winners. */
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_SCORING_CONFIG } from '../../../packages/engine/src/schemas/scoring.ts';
import { assertEquals } from '../_shared/asserts.ts';
import {
  clearFakeNow,
  createTestCrew,
  createTestUser,
  setFakeNow,
  testDb,
  testStatus,
} from '../_shared/test_support.ts';
import { createApiHandler } from '../api/handler.ts';
import { runTickJob } from './handler.ts';

const db = await testDb();
const api = createApiHandler({ db });

async function call(token: string, path: string, body: unknown) {
  const res = await api(
    new Request(`http://localhost/api/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, data: (await res.json()) as { challenge_id?: string } };
}

Deno.test('Race and King of the Hill run together and crown the right players', async () => {
  await setFakeNow(db, '2027-03-09T17:00:00Z');
  const crew = await createTestCrew(db, 3);
  const outsider = await createTestUser(db);
  try {
    const [ana, ben, cal] = crew.users;
    const anaToken = await ana!.accessToken();
    const create = (type: string, extra: Record<string, unknown> = {}) =>
      call(anaToken, 'challenge/create', {
        crew_id: crew.id,
        type,
        invitees: [ben!.id, cal!.id],
        start_date: '2027-03-10',
        days: 3,
        scoring: DEFAULT_SCORING_CONFIG,
        ...extra,
      });
    assertEquals((await create('race', { start_date: '2027-03-08' })).status, 400);
    assertEquals((await create('race', { days: 15 })).status, 400);
    assertEquals((await create('race', { invitees: [outsider.id] })).status, 400);
    const race = (await create('race')).data.challenge_id!;
    const hill = (await create('king_of_the_hill')).data.challenge_id!;
    const invites = await db
      .from('notification_queue')
      .select('id')
      .eq('user_id', ben!.id)
      .eq('type', 'challenge');
    assertEquals(invites.data?.length, 2);

    for (const user of [ben!, cal!]) {
      const token = await user.accessToken();
      for (const challenge_id of [race, hill]) {
        const res = await call(token, 'challenge/respond', { challenge_id, accept: true });
        assertEquals(res.status, 200);
      }
    }
    const notIn = await call(await outsider.accessToken(), 'challenge/respond', {
      challenge_id: race,
      accept: true,
    });
    assertEquals(notIn.status, 404);

    // Ana takes days 1 and 2 narrowly, Ben day 3 hugely. Cal leaves before day 2.
    const steps: [string, string, number][] = [
      [ana!.id, '2027-03-10', 9_000],
      [ana!.id, '2027-03-11', 9_000],
      [ana!.id, '2027-03-12', 9_000],
      [ben!.id, '2027-03-10', 8_000],
      [ben!.id, '2027-03-11', 8_000],
      [ben!.id, '2027-03-12', 25_000],
      [cal!.id, '2027-03-10', 1_000],
    ];
    await db.from('daily_stats').insert(
      steps.map(([user_id, local_date, n]) => ({
        user_id,
        local_date,
        steps: n,
        home_tz: 'America/New_York',
      })),
    );
    await setFakeNow(db, '2027-03-10T17:00:00Z');
    await runTickJob(db);
    const running = await db.from('challenges').select('status').eq('id', race).single();
    assertEquals(running.data?.status, 'active');
    const late = await call(await ben!.accessToken(), 'challenge/respond', {
      challenge_id: race,
      accept: false,
    });
    assertEquals(late.status, 200);
    await call(await ben!.accessToken(), 'challenge/respond', {
      challenge_id: race,
      accept: true,
    });

    await setFakeNow(db, '2027-03-11T16:00:00Z');
    await db.rpc('crew_leave', { p_user_id: cal!.id, p_crew_id: crew.id });
    await runTickJob(db);

    await setFakeNow(db, '2027-03-13T18:00:00Z');
    await runTickJob(db);
    await runTickJob(db);

    const done = await db
      .from('challenges')
      .select('id, status, winner, challenge_entries(user_id, points, crowns, rank)')
      .in('id', [race, hill]);
    const byId = new Map(done.data!.map((c) => [c.id, c]));
    assertEquals(byId.get(race)!.status, 'completed');
    // Ben has the most points; Ana has the most crowns. Cal left and cannot win either.
    assertEquals(byId.get(race)!.winner, ben!.id);
    assertEquals(byId.get(hill)!.winner, ana!.id);
    const entry = byId.get(hill)!.challenge_entries.find((e) => e.user_id === cal!.id)!;
    assertEquals([entry.rank, entry.crowns], [null, 0]);

    const won = await db
      .from('notification_queue')
      .select('dedupe_key')
      .eq('user_id', ana!.id)
      .like('dedupe_key', 'challenge:completed:%');
    assertEquals(won.data?.length, 2);

    // Clients can read their crew's challenges and never write them.
    const { url, anonKey } = await testStatus();
    const as = async (token: string) =>
      createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const mine = await as(anaToken);
    assertEquals(
      (await mine.from('challenge_days').select('date').eq('challenge_id', race)).data?.length,
      7,
    );
    const theirs = await as(await outsider.accessToken());
    assertEquals((await theirs.from('challenges').select('id').eq('id', race)).data?.length, 0);
    const write = await mine.from('challenge_entries').update({ points: 1 }).eq('user_id', ana!.id);
    assertEquals(write.error !== null, true);
  } finally {
    await crew.remove();
    await outsider.remove();
    await clearFakeNow(db);
  }
});

Deno.test('the V1.1 types: target, baseline, teams and lives', async () => {
  await setFakeNow(db, '2027-04-05T16:00:00Z');
  const crew = await createTestCrew(db, 3);
  try {
    const [ana, ben, cal] = crew.users;
    const token = await ana!.accessToken();
    const create = (type: string, extra: Record<string, unknown> = {}) =>
      call(token, 'challenge/create', {
        crew_id: crew.id,
        type,
        invitees: [ben!.id, cal!.id],
        start_date: '2027-04-06',
        days: 2,
        scoring: DEFAULT_SCORING_CONFIG,
        ...extra,
      });
    assertEquals((await create('first_to_x')).status, 400);
    assertEquals((await create('team_battle')).status, 400);
    const ids = [
      await create('first_to_x', { rules: { target: { unit: 'steps', value: 10_000 } } }),
      await create('personal_best'),
      await create('team_battle', { team_two: [ben!.id] }),
      await create('survival', { rules: { minimumSteps: 6_000, lives: 1 } }),
    ].map((r) => r.data.challenge_id!);
    for (const user of [ben!, cal!]) {
      const theirs = await user.accessToken();
      for (const challenge_id of ids) {
        await call(theirs, 'challenge/respond', { challenge_id, accept: true });
      }
    }
    const steps: [string, string, number][] = [
      // Ana usually walks a little, so 8,000 is a big day for them.
      [ana!.id, '2027-04-01', 4_000],
      [ben!.id, '2027-04-01', 20_000],
      [cal!.id, '2027-04-01', 20_000],
      [ana!.id, '2027-04-06', 8_000],
      [ben!.id, '2027-04-06', 12_000],
      [cal!.id, '2027-04-06', 3_000],
    ];
    await db.from('daily_stats').insert(
      steps.map(([user_id, local_date, n]) => ({
        user_id,
        local_date,
        steps: n,
        home_tz: 'America/New_York',
      })),
    );
    await setFakeNow(db, '2027-04-09T18:00:00Z');
    await runTickJob(db);
    const done = await db.from('challenges').select('id, status, winner').in('id', ids);
    const winner = (i: number) => done.data!.find((c) => c.id === ids[i])!.winner;
    assertEquals(
      done.data!.map((c) => c.status),
      ['completed', 'completed', 'completed', 'completed'],
    );
    assertEquals(winner(0), ben!.id);
    assertEquals(winner(1), ana!.id);
    // Ana and Cal against Ben: two days of penalties sink the bigger team.
    assertEquals(winner(2), ben!.id);
    const entry = await db
      .from('challenge_entries')
      .select('lives')
      .eq('challenge_id', ids[3]!)
      .eq('user_id', cal!.id)
      .single();
    assertEquals(entry.data?.lives, 0);
  } finally {
    await crew.remove();
    await clearFakeNow(db);
  }
});

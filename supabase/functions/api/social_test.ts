// deno-lint-ignore-file no-non-null-assertion
/* eslint-disable @typescript-eslint/no-non-null-assertion -- rows the test just created */
/** Reactions, trash talk and nudges (docs/PLAN.md §7.4), with row-level security. */
import { createClient } from '@supabase/supabase-js';
import { assertEquals } from '../_shared/asserts.ts';
import type { PushPayload } from '../_shared/notify.ts';
import {
  clearFakeNow,
  createTestCrew,
  createTestUser,
  setFakeNow,
  testDb,
  testStatus,
} from '../_shared/test_support.ts';
import { createApiHandler } from './handler.ts';

const db = await testDb();
const sent: PushPayload[] = [];
const api = createApiHandler({
  db,
  send: (_, payload) => {
    sent.push(payload);
    return Promise.resolve(201);
  },
});

async function call(token: string, path: string, body: unknown): Promise<number> {
  const res = await api(
    new Request(`http://localhost/api/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
  );
  await res.body?.cancel();
  return res.status;
}

Deno.test('comments are crew only and owner deletable; one nudge a day', async () => {
  await setFakeNow(db, '2027-01-10T17:00:00Z');
  const crew = await createTestCrew(db, 2);
  const outsider = await createTestUser(db);
  try {
    const [ana, ben] = crew.users;
    const season = await db
      .from('seasons')
      .insert({ crew_id: crew.id, month: '2027-01-01', start_date: '2027-01-01', status: 'live' })
      .select('id')
      .single();
    const game = await db
      .from('games')
      .insert({
        season_id: season.data!.id,
        date: '2027-01-10',
        player_a: ana!.id,
        player_b: ben!.id,
      })
      .select('id')
      .single();
    const game_id = game.data!.id;
    const [a, b, x] = await Promise.all([ana, ben, outsider].map((u) => u!.accessToken()));

    assertEquals(await call(a!, 'react', { game_id, emoji: '🔥' }), 200);
    assertEquals(await call(a!, 'react', { game_id, emoji: '🔥' }), 200);
    assertEquals(await call(b!, 'react', { game_id, text: 'see you at 10K' }), 200);
    assertEquals(await call(a!, 'react', { game_id, emoji: '🍕' }), 400);
    assertEquals(await call(a!, 'react', { game_id, text: 'x'.repeat(141) }), 400);
    assertEquals(await call(x!, 'react', { game_id, emoji: '🔥' }), 404);

    const { url, anonKey } = await testStatus();
    const as = (token: string) =>
      createClient(url, anonKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false },
      }).from('comments');
    assertEquals((await as(x!).select('id')).data, []);
    const seen = (await as(a!).select('id, kind')).data!;
    assertEquals(seen.length, 2);
    // Ana cannot delete Ben's line, only her own reaction.
    await as(a!).delete().eq('game_id', game_id);
    assertEquals((await as(b!).select('kind')).data, [{ kind: 'text' }]);

    await db.from('push_subscriptions').insert({
      endpoint: `https://push.example/${ben!.id}`,
      user_id: ben!.id,
      keys: { p256dh: 'p', auth: 'a' },
    });
    assertEquals(await call(x!, 'nudge', { to: ben!.id }), 404);
    assertEquals(await call(a!, 'nudge', { to: ben!.id }), 200);
    assertEquals(await call(a!, 'nudge', { to: ben!.id }), 409);
    assertEquals(sent.length, 1);
    assertEquals(sent[0]!.body.endsWith('nudged you: 10,000 steps from 10K 👀'), true);
  } finally {
    await outsider.remove();
    await crew.remove();
    await clearFakeNow(db);
  }
});

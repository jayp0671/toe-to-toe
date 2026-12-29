/** POST /api/crew/* (docs/PLAN.md Appendix A6). */
import { assertEquals, assertMatch } from '../_shared/asserts.ts';
import { createTestUser, testDb, type TestUser } from '../_shared/test_support.ts';
import { createApiHandler } from './handler.ts';

const db = await testDb();
const api = createApiHandler({ db });

async function call(user: TestUser, route: string, body: unknown) {
  const res = await api(
    new Request(`http://localhost/api/crew/${route}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await user.accessToken()}` },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, string> };
}

Deno.test('create, preview and join; bad code, already a member, full', async () => {
  const users: TestUser[] = [];
  let crewId = '';
  try {
    for (let i = 0; i < 13; i++) users.push(await createTestUser(db));
    const [boss, friend, ...rest] = users as [TestUser, TestUser, ...TestUser[]];

    crewId = (await call(boss, 'create', { name: 'Fn Crew' })).body['crew_id'] ?? '';
    const crew = await db.from('crews').select('invite_code').eq('id', crewId).single();
    const code = crew.data?.invite_code ?? '';
    assertMatch(code, /^[A-Z2-9]{8}$/);

    assertEquals((await call(friend, 'preview', { invite_code: code })).body['name'], 'Fn Crew');
    assertEquals((await call(friend, 'join', { invite_code: 'WRONGONE' })).status, 404);
    assertEquals((await call(friend, 'join', { invite_code: 7 })).status, 400);
    assertEquals((await call(friend, 'join', { invite_code: code.toLowerCase() })).status, 200);
    assertEquals(
      (await call(friend, 'join', { invite_code: code })).body['error'],
      'already_member',
    );

    const last = rest.pop() as TestUser;
    for (const user of rest)
      assertEquals((await call(user, 'join', { invite_code: code })).status, 200);
    assertEquals((await call(last, 'join', { invite_code: code })).body['error'], 'full');

    assertEquals((await call(boss, 'leave', { crew_id: crewId })).status, 200);
    assertEquals((await call(last, 'leave', { crew_id: crewId })).body['error'], 'not_member');
  } finally {
    // The crew references its commissioner, so it goes first.
    if (crewId !== '') await db.from('crews').delete().eq('id', crewId);
    for (const user of users) await user.remove();
  }
});

Deno.test('ten wrong invite codes block further tries', async () => {
  const user = await createTestUser(db);
  try {
    for (let i = 0; i < 10; i++)
      assertEquals((await call(user, 'preview', { invite_code: 'WRONGONE' })).status, 404);
    assertEquals((await call(user, 'preview', { invite_code: 'WRONGONE' })).status, 429);
    assertEquals((await call(user, 'join', { invite_code: 'WRONGONE' })).status, 429);
  } finally {
    await user.remove();
  }
});

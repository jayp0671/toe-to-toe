/** POST /api/push/subscribe. */
import { assertEquals } from '../_shared/asserts.ts';
import { createTestUser, testDb } from '../_shared/test_support.ts';
import { createApiHandler } from './handler.ts';

const db = await testDb();
const api = createApiHandler({ db });

Deno.test('saves one row per device; rejects a non-https endpoint', async () => {
  const user = await createTestUser(db);
  try {
    const token = await user.accessToken();
    const send = (endpoint: string) =>
      api(
        new Request('http://localhost/api/push/subscribe', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: JSON.stringify({ subscription: { endpoint, keys: { p256dh: 'p', auth: 'a' } } }),
        }),
      );
    const endpoint = `https://push.example.test/${user.id}`;
    assertEquals((await send(endpoint)).status, 200);
    assertEquals((await send(endpoint)).status, 200);
    assertEquals((await send('http://push.example.test/x')).status, 400);
    const rows = await db.from('push_subscriptions').select('endpoint').eq('user_id', user.id);
    assertEquals(rows.data?.length, 1);
  } finally {
    await user.remove();
  }
});

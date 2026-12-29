/** Dispatch: once only, per-type toggles, and dead subscriptions removed (docs/PLAN.md §9). */
import { assertEquals } from '../_shared/asserts.ts';
import type { PushPayload, PushSender } from '../_shared/notify.ts';
import { vapidJwks } from '../_shared/webpush.ts';
import { createTestUser, testDb } from '../_shared/test_support.ts';
import { createPushHandler } from './handler.ts';

const db = await testDb();

const call = (send: PushSender | null, body: unknown, secret = 's') =>
  createPushHandler({ db, cronSecret: 's', send })(
    new Request('http://localhost/push', {
      method: 'POST',
      headers: { CRON_SECRET: secret },
      body: JSON.stringify(body),
    }),
  );

const keys = { p256dh: 'p', auth: 'a' };

Deno.test('sends once to devices with the type on, and drops gone ones', async () => {
  const user = await createTestUser(db);
  const endpoint = (name: string) => `https://push.example/${user.id}/${name}`;
  try {
    const saved = await db.from('push_subscriptions').insert([
      { endpoint: endpoint('ok'), user_id: user.id, keys, prefs: {} },
      { endpoint: endpoint('gone'), user_id: user.id, keys, prefs: {} },
      { endpoint: endpoint('off'), user_id: user.id, keys, prefs: { test: false } },
    ]);
    assertEquals(saved.error, null);
    const sent: { endpoint: string; payload: PushPayload }[] = [];
    const send: PushSender = (s, payload) => {
      sent.push({ endpoint: s.endpoint, payload });
      return Promise.resolve(s.endpoint.endsWith('gone') ? 410 : 201);
    };
    assertEquals((await call(send, {}, 'wrong')).status, 401);
    const res = await call(send, { test_user_id: user.id });
    assertEquals(res.status, 200);
    await res.body?.cancel();
    assertEquals(sent.map((s) => s.endpoint).sort(), [endpoint('gone'), endpoint('ok')]);
    assertEquals(sent[0]?.payload.url, '/fantasy');

    const left = await db.from('push_subscriptions').select('endpoint').eq('user_id', user.id);
    assertEquals(left.data?.map((s) => s.endpoint).sort(), [endpoint('off'), endpoint('ok')]);

    const again = await call(send, {});
    await again.body?.cancel();
    assertEquals(sent.length, 2);
  } finally {
    await user.remove();
  }
});

Deno.test('VAPID keys become matching JWKs', () => {
  const point = new Uint8Array(65).fill(1);
  point[0] = 4;
  const publicKey = btoa(String.fromCharCode(...point)).replace(/=+$/, '');
  const jwks = vapidJwks(publicKey, 'secret');
  assertEquals(jwks.publicKey.x, jwks.privateKey.x);
  assertEquals(jwks.privateKey.d, 'secret');
});

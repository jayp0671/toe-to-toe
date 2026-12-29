/** The e2e clock control exists only in test mode (docs/PLAN.md Appendix A3 layer 8). */
import { assertEquals } from '../_shared/asserts.ts';
import { clearFakeNow, createTestUser, setFakeNow, testDb } from '../_shared/test_support.ts';
import { createApiHandler } from './handler.ts';

const db = await testDb();
const api = createApiHandler({ db });

Deno.test('the test clock is 404 unless test mode is on', async () => {
  await clearFakeNow(db);
  const user = await createTestUser(db);
  try {
    const token = await user.accessToken();
    const move = async () => {
      const res = await api(
        new Request('http://localhost/api/test/clock', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: JSON.stringify({ now: '2027-03-01T00:00:00Z' }),
        }),
      );
      await res.body?.cancel();
      return res.status;
    };
    assertEquals(await move(), 404);
    await setFakeNow(db, '2027-01-01T00:00:00Z');
    assertEquals(await move(), 200);
    const config = await db.from('app_config').select('fake_now').single();
    assertEquals(Date.parse(config.data?.fake_now ?? ''), Date.parse('2027-03-01T00:00:00Z'));
  } finally {
    await clearFakeNow(db);
    await user.remove();
  }
});

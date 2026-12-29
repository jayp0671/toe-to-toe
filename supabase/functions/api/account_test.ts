/** POST /api/account/delete. */
import { assertEquals } from '../_shared/asserts.ts';
import { createTestUser, testDb } from '../_shared/test_support.ts';
import { createApiHandler } from './handler.ts';

const db = await testDb();
const api = createApiHandler({ db });

Deno.test('deletes the account, its key and its photo, only when confirmed', async () => {
  const user = await createTestUser(db);
  const token = await user.accessToken();
  const remove = (confirm: string) =>
    api(
      new Request('http://localhost/api/account/delete', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ confirm }),
      }),
    );
  await db.storage
    .from('avatars')
    .upload(`${user.id}/a.jpg`, new Blob(['x'], { type: 'image/jpeg' }));

  assertEquals((await remove('delete please')).status, 400);
  assertEquals((await remove('DELETE')).status, 200);

  const profile = await db.from('users').select('id').eq('id', user.id);
  assertEquals(profile.data, []);
  const key = await db.from('sync_keys').select('user_id').eq('user_id', user.id);
  assertEquals(key.data, []);
  assertEquals((await db.storage.from('avatars').list(user.id)).data, []);
  // The token no longer works.
  assertEquals((await remove('DELETE')).status, 401);
});

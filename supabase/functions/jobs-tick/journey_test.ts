// deno-lint-ignore-file no-non-null-assertion
/* eslint-disable @typescript-eslint/no-non-null-assertion -- rows the test just created */
/** The Group Journey (checkpoint P5.3): the marker moves by locked miles; milestones fire once. */
import { createClient } from '@supabase/supabase-js';
import { assertEquals } from '../_shared/asserts.ts';
import {
  clearFakeNow,
  createTestCrew,
  setFakeNow,
  testDb,
  testStatus,
} from '../_shared/test_support.ts';
import { createApiHandler } from '../api/handler.ts';
import { runTickJob } from './handler.ts';

const db = await testDb();
const api = createApiHandler({ db });

async function start(token: string, crew_id: string, route_id: string): Promise<number> {
  const res = await api(
    new Request('http://localhost/api/journey/start', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ crew_id, route_id }),
    }),
  );
  await res.body?.cancel();
  return res.status;
}

Deno.test(
  'locked distance moves the marker; each city fires once; then the next route',
  async () => {
    await setFakeNow(db, '2027-03-01T17:00:00Z');
    const crew = await createTestCrew(db, 2);
    try {
      const [ana, ben] = crew.users;
      const [anaToken, benToken] = [await ana!.accessToken(), await ben!.accessToken()];
      assertEquals(await start(benToken, crew.id, 'nyc-miami'), 403);
      assertEquals(await start(anaToken, crew.id, 'nowhere'), 400);
      assertEquals(await start(anaToken, crew.id, 'nyc-miami'), 200);
      assertEquals(await start(anaToken, crew.id, 'route-66'), 409);

      const day = (user_id: string, local_date: string, miles: number) => ({
        user_id,
        local_date,
        home_tz: 'America/New_York',
        distance_m: Math.ceil(miles * 1609.344),
      });
      const before = day(ana!.id, '2027-02-28', 500);
      await db.from('daily_stats').insert([before, day(ana!.id, '2027-03-01', 60)]);
      await db.from('daily_stats').insert([day(ben!.id, '2027-03-01', 40)]);
      const journey = async () =>
        (
          await db
            .from('journeys')
            .select('completed_on, journey_days(distance_m), journey_milestones(city)')
            .eq('crew_id', crew.id)
            .order('created_at')
        ).data!;

      // Not locked yet.
      await runTickJob(db);
      assertEquals((await journey())[0]!.journey_days.length, 0);

      await setFakeNow(db, '2027-03-02T18:00:00Z');
      await runTickJob(db);
      await runTickJob(db);
      assertEquals((await journey())[0]!.journey_days.length, 2);
      assertEquals((await journey())[0]!.journey_milestones, [{ city: 'Philadelphia' }]);
      const pushes = () =>
        db
          .from('notification_queue')
          .select('title, body')
          .eq('user_id', ben!.id)
          .eq('type', 'journey');
      assertEquals((await pushes()).data?.length, 1);

      // Ben leaves; the miles stay.
      await db.rpc('crew_leave', { p_user_id: ben!.id, p_crew_id: crew.id });
      await db.from('daily_stats').insert([day(ana!.id, '2027-03-02', 1400)]);
      await setFakeNow(db, '2027-03-03T18:00:00Z');
      await runTickJob(db);
      const done = (await journey())[0]!;
      assertEquals(done.completed_on, '2027-03-02');
      assertEquals(done.journey_days.length, 3);
      assertEquals(done.journey_milestones.length, 11);
      assertEquals((await pushes()).data?.length, 1);

      assertEquals(await start(anaToken, crew.id, 'route-66'), 200);
      await runTickJob(db);
      // Days already counted are not counted again.
      assertEquals((await journey())[1]!.journey_days.length, 0);

      const { url, anonKey } = await testStatus();
      const mine = createClient(url, anonKey, {
        global: { headers: { Authorization: `Bearer ${anaToken}` } },
      });
      const totals = await mine.rpc('journey_totals', {
        p_crew_id: crew.id,
        p_from: '2027-03-01',
        p_to: '2027-03-01',
      });
      assertEquals(totals.data, [{ user_id: ana!.id, distance_m: Math.ceil(60 * 1609.344) }]);
      const write = await mine.from('journeys').delete().eq('crew_id', crew.id);
      assertEquals(write.error !== null, true);
    } finally {
      await crew.remove();
      await clearFakeNow(db);
    }
  },
);

// deno-lint-ignore-file no-non-null-assertion
/* eslint-disable @typescript-eslint/no-non-null-assertion -- rows the test just created */
/** §5.10: a flagged day goes to review for 24 hours; the crew's vote decides it. */
import { assertEquals } from '../_shared/asserts.ts';
import {
  clearFakeNow,
  createTestCrew,
  setFakeNow,
  testDb,
  type TestCrew,
} from '../_shared/test_support.ts';
import { createApiHandler } from '../api/handler.ts';
import { createTickJobHandler } from './handler.ts';

const db = await testDb();
const job = createTickJobHandler({ db, cronSecret: 's' });
const api = createApiHandler({ db });
const TZ = 'America/New_York';
const DATE = '2027-01-10';

function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

async function runAt(iso: string): Promise<void> {
  await setFakeNow(db, iso);
  const res = await job(
    new Request('http://localhost/jobs-tick', { method: 'POST', headers: { CRON_SECRET: 's' } }),
  );
  assertEquals(res.status, 200);
  await res.body?.cancel();
}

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

/** Four players, two games, the first player with 45,000 steps. */
async function flaggedSeason(crew: TestCrew) {
  const season = must(
    await db
      .from('seasons')
      .insert({
        crew_id: crew.id,
        month: '2027-01-01',
        start_date: '2027-01-01',
        status: 'live',
        rosters_locked_at: '2027-01-01T00:00:00Z',
      })
      .select('id')
      .single(),
  );
  const ids = crew.users.map((u) => u.id);
  must(
    await db
      .from('season_players')
      .insert(ids.map((user_id) => ({ season_id: season.id, user_id, home_tz: TZ })))
      .select(),
  );
  must(
    await db
      .from('games')
      .insert([
        { season_id: season.id, date: DATE, player_a: ids[0]!, player_b: ids[1]! },
        { season_id: season.id, date: DATE, player_a: ids[2]!, player_b: ids[3]! },
      ])
      .select(),
  );
  for (const [i, steps] of [45_000, 8_000, 6_000, 5_000].entries()) {
    const user_id = ids[i]!;
    must(
      await db
        .from('daily_stats')
        .insert({ user_id, local_date: DATE, home_tz: TZ, steps })
        .select(),
    );
    // Spread over four hours so only the daily total trips the flag.
    must(
      await db
        .from('hours')
        .insert(
          [14, 15, 16, 17].map((h) => ({
            user_id,
            hour_start_utc: `${DATE}T${h}:00:00Z`,
            steps: steps / 4,
          })),
        )
        .select(),
    );
  }
  return { seasonId: season.id, ids };
}

async function read(seasonId: string, userId: string) {
  const flag = must(await db.from('day_flags').select('*').eq('season_id', seasonId))[0]!;
  const day = must(
    await db.from('daily_stats').select('status').eq('user_id', userId).eq('local_date', DATE),
  )[0]!;
  const game = must(
    await db.from('games').select('*').eq('season_id', seasonId).eq('player_a', userId),
  )[0]!;
  const crewRows = must(await db.from('crew_games').select('user_id').eq('season_id', seasonId));
  return { flag, day: day.status, game, crewRows: crewRows.length };
}

for (const voids of [0, 1, 2]) {
  Deno.test(`a review with ${voids} of 3 void votes`, async () => {
    await setFakeNow(db, '2027-01-01T12:00:00Z');
    const crew = await createTestCrew(db, 4);
    try {
      const { seasonId, ids } = await flaggedSeason(crew);
      await runAt('2027-01-11T17:00:00Z'); // noon ET: lock and flag
      let s = await read(seasonId, ids[0]!);
      assertEquals([s.day, s.game.status, s.crewRows], ['review', 'review', 0]);
      assertEquals(s.flag.reasons, ['over_40k']);
      assertEquals(Date.parse(s.flag.closes_at), Date.parse('2027-01-12T17:00:00Z'));

      const [owner, ...others] = await Promise.all(crew.users.map((u) => u.accessToken()));
      const id = s.flag.id;
      assertEquals(await call(owner!, 'review/vote', { day_id: id, vote: 'stand' }), 403);
      assertEquals(await call(owner!, 'day/note', { day_id: id, text: 'hiked' }), 200);
      assertEquals(await call(others[0]!, 'day/note', { day_id: id, text: 'no' }), 404);
      for (const token of others.slice(0, voids)) {
        assertEquals(await call(token, 'review/vote', { day_id: id, vote: 'void' }), 200);
      }

      await runAt('2027-01-12T16:45:00Z');
      assertEquals((await read(seasonId, ids[0]!)).flag.outcome, null);
      await runAt('2027-01-12T17:00:00Z');
      s = await read(seasonId, ids[0]!);
      // More than half of 3 means 2.
      const voided = voids >= 2;
      assertEquals(
        [s.flag.outcome, s.day, s.game.status, s.game.score_a, s.crewRows],
        [
          voided ? 'voided' : 'stands',
          voided ? 'voided' : 'locked',
          'final',
          voided ? 0 : 30_500,
          4,
        ],
      );
      assertEquals(await call(others[0]!, 'review/vote', { day_id: id, vote: 'void' }), 409);
    } finally {
      await crew.remove();
      await clearFakeNow(db);
    }
  });
}

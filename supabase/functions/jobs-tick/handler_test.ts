// deno-lint-ignore-file no-non-null-assertion
/* eslint-disable @typescript-eslint/no-non-null-assertion -- rows the test just created */
/** Lock and finalize timings from the docs/PLAN.md §4 example, on the fake clock. */
import { assertEquals } from '../_shared/asserts.ts';
import {
  clearFakeNow,
  createTestCrew,
  setFakeNow,
  testDb,
  type TestCrew,
} from '../_shared/test_support.ts';
import { createTickJobHandler } from './handler.ts';

const db = await testDb();
const job = createTickJobHandler({ db, cronSecret: 'test-secret' });

async function runAt(iso: string): Promise<void> {
  await setFakeNow(db, iso);
  const res = await job(
    new Request('http://localhost/jobs-tick', {
      method: 'POST',
      headers: { CRON_SECRET: 'test-secret' },
    }),
  );
  assertEquals(res.status, 200);
  await res.body?.cancel();
}

function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

const ZONES = ['America/New_York', 'America/Vancouver', 'America/Halifax', 'America/New_York'];
/** Games for one date: ET v Vancouver, and Halifax v ET. */
const PAIRS = [
  [0, 1],
  [2, 3],
] as const;

async function liveSeason(crew: TestCrew, month: string, date: string): Promise<string> {
  const season = must(
    await db
      .from('seasons')
      .insert({
        crew_id: crew.id,
        month,
        start_date: month,
        status: 'live',
        rosters_locked_at: `${month}T00:00:00Z`,
      })
      .select('id')
      .single(),
  );
  const season_id = season.id;
  must(
    await db
      .from('season_players')
      .insert(crew.users.map((u, i) => ({ season_id, user_id: u.id, home_tz: ZONES[i]! })))
      .select(),
  );
  must(
    await db
      .from('games')
      .insert(
        PAIRS.map(([a, b]) => ({
          season_id,
          date,
          player_a: crew.users[a]!.id,
          player_b: crew.users[b]!.id,
        })),
      )
      .select(),
  );
  // Three players synced; the last one never did.
  for (const [i, steps] of [8000, 12000, 6000].entries()) {
    const user_id = crew.users[i]!.id;
    must(
      await db
        .from('daily_stats')
        .insert({ user_id, local_date: date, home_tz: ZONES[i]!, steps })
        .select(),
    );
    must(
      await db
        .from('hours')
        .insert({ user_id, hour_start_utc: `${date}T17:00:00Z`, steps })
        .select(),
    );
  }
  return season_id;
}

const games = async (seasonId: string, crew: TestCrew) => {
  const rows = must(await db.from('games').select('*').eq('season_id', seasonId));
  return PAIRS.map(([a]) => rows.find((g) => g.player_a === crew.users[a]!.id)!);
};

async function state(seasonId: string, crew: TestCrew) {
  const ids = crew.users.map((u) => u.id);
  return {
    games: must(await db.from('games').select('*').eq('season_id', seasonId).order('id')),
    crew: must(await db.from('crew_games').select('*').eq('season_id', seasonId).order('user_id')),
    players: must(
      await db.from('season_players').select('*').eq('season_id', seasonId).order('user_id'),
    ),
    days: must(await db.from('daily_stats').select('*').in('user_id', ids).order('user_id')),
    audit: (await db.from('audit_log').select('*', { count: 'exact', head: true })).count,
  };
}

function tickTest(name: string, fn: (crew: TestCrew) => Promise<void>): void {
  Deno.test(name, async () => {
    await setFakeNow(db, '2027-01-01T12:00:00Z');
    const crew = await createTestCrew(db, 4);
    try {
      await fn(crew);
    } finally {
      await crew.remove();
      await clearFakeNow(db);
    }
  });
}

tickTest('January: Halifax locks 11 AM ET, ET v Vancouver is final at 2 PM ET', async (crew) => {
  const season = await liveSeason(crew, '2027-01-01', '2027-01-10');
  await runAt('2027-01-10T18:00:00Z');
  assertEquals(
    (await games(season, crew)).map((g) => g.status),
    ['live', 'live'],
  );

  await runAt('2027-01-11T15:00:00Z'); // 10:59 is past; 10:00 AM ET
  let days = (await state(season, crew)).days;
  assertEquals(
    days.map((d) => d.status),
    ['finalizing', 'finalizing', 'finalizing'],
  );

  await runAt('2027-01-11T15:15:00Z');
  await runAt('2027-01-11T16:00:00Z'); // 11 AM ET = noon in Halifax
  days = (await state(season, crew)).days;
  const halifax = days.find((d) => d.user_id === crew.users[2]!.id)!;
  assertEquals(halifax.status, 'locked');
  assertEquals((await games(season, crew))[1]!.status, 'finalizing');

  await runAt('2027-01-11T18:59:00Z'); // 1:59 PM ET
  let etVancouver = (await games(season, crew))[0];
  const halifaxGame = (await games(season, crew))[1];
  assertEquals(etVancouver!.status, 'finalizing');
  // Halifax v the ET player who never synced: final at ET noon, who scores 0 steps.
  assertEquals(
    [halifaxGame!.status, halifaxGame!.score_a, halifaxGame!.score_b],
    ['final', 6000, -1000],
  );
  assertEquals((await state(season, crew)).crew.length, 0);

  await runAt('2027-01-11T19:00:00Z'); // 2:00 PM ET = noon in Vancouver
  [etVancouver] = await games(season, crew);
  assertEquals(
    [etVancouver!.status, etVancouver!.score_a, etVancouver!.score_b, etVancouver!.winner],
    ['final', 8000, 12500, crew.users[1]!.id],
  );
  const after = await state(season, crew);
  assertEquals(after.crew.length, 4);
  const winner = after.players.find((p) => p.user_id === crew.users[1]!.id)!;
  assertEquals([winner.rank, winner.h2h_w, winner.crew_w, winner.points_for], [1, 1, 1, 12500]);
  assertEquals(
    must(await db.from('seasons').select('status').eq('id', season).single()).status,
    'rest',
  );

  await runAt('2027-01-11T19:00:00Z');
  await runAt('2027-01-11T19:15:00Z');
  assertEquals(await state(season, crew), after);
});

tickTest('July: the same game is final at 3 PM ET', async (crew) => {
  const season = await liveSeason(crew, '2027-07-01', '2027-07-10');
  await runAt('2027-07-11T18:59:00Z'); // 2:59 PM EDT
  assertEquals((await games(season, crew))[0]!.status, 'finalizing');
  await runAt('2027-07-11T19:00:00Z');
  assertEquals((await games(season, crew))[0]!.status, 'final');
});

tickTest('a run after hours of missed runs catches up', async (crew) => {
  const season = await liveSeason(crew, '2027-01-01', '2027-01-10');
  await runAt('2027-01-12T20:00:00Z');
  assertEquals(
    (await games(season, crew)).map((g) => g.status),
    ['final', 'final'],
  );
  const { days, crew: crewRows } = await state(season, crew);
  assertEquals(
    days.map((d) => d.status),
    ['locked', 'locked', 'locked', 'locked'],
  );
  assertEquals(crewRows.length, 4);
});

tickTest('one run long afterwards plays the whole bracket', async (crew) => {
  const season = await liveSeason(crew, '2027-01-01', '2027-01-10');
  must(await db.from('seasons').update({ bracket_size: 2 }).eq('id', season).select());
  await runAt('2027-02-03T12:00:00Z');
  assertEquals(
    must(await db.from('seasons').select('status').eq('id', season).single()).status,
    'final',
  );
});

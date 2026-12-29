/**
 * POST /functions/v1/jobs-tick (docs/PLAN.md §12.3). Every 15 minutes: lock days that reached local
 * noon, finalize games and Crew Games, and update standings. Catch-up and idempotent.
 */
import { computeSeasonResults, flagReasons, voidsDay } from '../../../packages/engine/src/index.ts';
import { runChallenges } from '../_shared/challenges_job.ts';
import { refuseCron } from '../_shared/cron.ts';
import type { Db } from '../_shared/db.ts';
import { json } from '../_shared/http.ts';
import { runJourneys } from '../_shared/journey_job.ts';
import { notify, type PushSender } from '../_shared/notify.ts';
import { loadSeason } from '../_shared/season_data.ts';

/** More than enough passes for a whole bracket; stops a bug from looping forever. */
const MAX_PASSES = 10;

export async function runTickJob(db: Db): Promise<void> {
  // One step can open the next (rest days, then each playoff game), so repeat until nothing moves.
  let before = await seasonProgress(db);
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    await advanceSeasons(db);
    const after = await seasonProgress(db);
    if (after === before) break;
    before = after;
  }
  await runChallenges(db);
  await runJourneys(db);
}

/**
 * Season statuses and finished playoff games: what can open more work within the same run. Regular
 * games are all decided in one pass, so they don't count (an extra pass costs function CPU time).
 */
async function seasonProgress(db: Db): Promise<string> {
  const [seasons, finals] = await Promise.all([
    db.from('seasons').select('id, status, champion_id').order('id'),
    db
      .from('games')
      .select('id', { count: 'exact', head: true })
      .eq('phase', 'playoff')
      .eq('status', 'final'),
  ]);
  if (seasons.error) throw new Error(seasons.error.message);
  if (finals.error) throw new Error(finals.error.message);
  return JSON.stringify([seasons.data, finals.count]);
}

async function advanceSeasons(db: Db): Promise<void> {
  const locked = await db.rpc('tick_days');
  if (locked.error) throw new Error(locked.error.message);

  await runReviews(db);

  const seasons = await db.from('seasons').select('id').in('status', ['scheduled', 'live']);
  if (seasons.error) throw new Error(seasons.error.message);
  for (const { id } of seasons.data) {
    const results = computeSeasonResults(await loadSeason(db, id));
    const applied = await db.rpc('season_apply_results', {
      p_season_id: id,
      p_games: results.games.map((g) => ({ ...g })),
      p_crew: results.crew.map((c) => ({ ...c })),
      p_players: results.standings.rows.map((r) => ({
        user_id: r.playerId,
        rank: r.rank,
        h2h_w: r.h2h.w,
        h2h_l: r.h2h.l,
        h2h_t: r.h2h.t,
        crew_w: r.crew.w,
        crew_l: r.crew.l,
        crew_t: r.crew.t,
        win_pct_thousandths: r.winPctThousandths,
        points_for: r.pointsFor,
        points_against: r.pointsAgainst,
        steps: r.steps,
        streak_result: r.streak?.result ?? null,
        streak_length: r.streak?.length ?? 0,
      })),
      p_draws: results.standings.draws,
    });
    if (applied.error) throw new Error(applied.error.message);
  }
  await runPlayoffs(db);
}

/** Flags newly locked days and closes reviews past their 24 hours (§5.10), before any result. */
async function runReviews(db: Db): Promise<void> {
  const candidates = await db.rpc('flag_candidates');
  if (candidates.error) throw new Error(candidates.error.message);
  const days = candidates.data as unknown as {
    user_id: string;
    date: string;
    steps: number;
    max_hour: number;
    history: number[];
  }[];
  for (const day of days) {
    const applied = await db.rpc('day_flag_apply', {
      p_user_id: day.user_id,
      p_date: day.date,
      p_reasons: flagReasons({ steps: day.steps, maxHour: day.max_hour, history: day.history }),
    });
    if (applied.error) throw new Error(applied.error.message);
  }
  const due = await db.rpc('reviews_due');
  if (due.error) throw new Error(due.error.message);
  for (const review of due.data) {
    const closed = await db.rpc('review_close', {
      p_flag_id: review.flag_id,
      p_voided: voidsDay(review.void_votes, review.other_players),
    });
    if (closed.error) throw new Error(closed.error.message);
  }
}

/** Seeds the bracket once the regular season is decided, then plays it out (§5.7). */
async function runPlayoffs(db: Db): Promise<void> {
  const seasons = await db.from('seasons').select('id').in('status', ['rest', 'playoffs']);
  if (seasons.error) throw new Error(seasons.error.message);
  for (const { id } of seasons.data) {
    const { playoffs } = computeSeasonResults(await loadSeason(db, id));
    if (!playoffs) continue;
    const applied = await db.rpc('season_apply_playoffs', {
      p_season_id: id,
      p_playoffs: JSON.parse(JSON.stringify(playoffs)),
    });
    if (applied.error) throw new Error(applied.error.message);
  }
}

export function createTickJobHandler({
  db,
  cronSecret,
  send = null,
}: {
  db: Db;
  cronSecret: string;
  send?: PushSender | null;
}) {
  return async (req: Request): Promise<Response> => {
    const refused = refuseCron(req, cronSecret);
    if (refused) return refused;
    await runTickJob(db);
    await notify(db, send);
    return json(200, { ok: true });
  };
}

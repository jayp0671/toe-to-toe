/**
 * POST /functions/v1/jobs-tick (docs/PLAN.md §12.3). Every 15 minutes: lock days that reached local
 * noon, finalize games and Crew Games, and update standings. Catch-up and idempotent.
 */
import { computeSeasonResults } from '../../../packages/engine/src/index.ts';
import { refuseCron } from '../_shared/cron.ts';
import type { Db } from '../_shared/db.ts';
import { json } from '../_shared/http.ts';
import { notify, type PushSender } from '../_shared/notify.ts';
import { loadSeason } from '../_shared/season_data.ts';

export async function runTickJob(db: Db): Promise<void> {
  const locked = await db.rpc('tick_days');
  if (locked.error) throw new Error(locked.error.message);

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

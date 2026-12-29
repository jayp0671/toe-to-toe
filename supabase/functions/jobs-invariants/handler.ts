/**
 * POST /functions/v1/jobs-invariants (docs/PLAN.md Appendix A3 layer 10). Nightly: recompute every
 * season from stored hours and compare with what is stored. Results go to invariant_runs.
 */
import { checkInvariants, type StoredSeason } from '../../../packages/engine/src/index.ts';
import { refuseCron } from '../_shared/cron.ts';
import type { Db } from '../_shared/db.ts';
import { json } from '../_shared/http.ts';
import { loadSeason } from '../_shared/season_data.ts';
import { runTickJob } from '../jobs-tick/handler.ts';

function ok<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

/** Problems with one season; an empty list when it adds up. */
export async function checkSeason(db: Db, seasonId: string): Promise<string[]> {
  const input = await loadSeason(db, seasonId);
  // A deleted account takes its hours with it, so the season can't be recomputed.
  const ids = input.players.map((p) => p.id);
  const users = ok(await db.from('users').select('id').in('id', ids));
  if (users.length < ids.length) return [];

  const [games, crew, players, byes, season] = await Promise.all([
    db.from('games').select('*').eq('season_id', seasonId).order('date').then(ok),
    db.from('crew_games').select('*').eq('season_id', seasonId).then(ok),
    db.from('season_players').select('*').eq('season_id', seasonId).then(ok),
    db.from('byes').select('date, user_id').eq('season_id', seasonId).then(ok),
    db.from('seasons').select('champion_id').eq('id', seasonId).single().then(ok),
  ]);
  const stored: StoredSeason = {
    games: games
      .filter((g) => g.phase === 'regular')
      .map((g) => ({
        id: g.id,
        status: g.status,
        scoreA: g.score_a,
        scoreB: g.score_b,
        winner: g.winner,
        isForfeit: g.is_forfeit,
      })),
    crew: crew.map((c) => ({
      date: c.date,
      playerId: c.user_id,
      score: c.score,
      beaten: c.beaten,
      beatenBy: c.beaten_by,
      result: c.result as 'W' | 'L' | 'T',
    })),
    players: players.map((p) => ({
      playerId: p.user_id,
      rank: p.rank ?? 0,
      h2h: { w: p.h2h_w, l: p.h2h_l, t: p.h2h_t },
      crew: { w: p.crew_w, l: p.crew_l, t: p.crew_t },
      winPctThousandths: p.win_pct_thousandths,
      pointsFor: p.points_for,
      pointsAgainst: p.points_against,
      steps: p.steps,
    })),
    byes: byes.map((b) => ({ date: b.date, playerId: b.user_id })),
    playoffs: {
      games: games
        .filter((g) => g.phase === 'playoff')
        .map((g) => ({
          date: g.date,
          a: g.player_a,
          b: g.player_b,
          status: g.status,
          scoreA: g.score_a,
          scoreB: g.score_b,
          winner: g.winner,
        })),
      champion: season.champion_id,
    },
  };
  return checkInvariants(input, stored);
}

export async function runInvariantsJob(db: Db): Promise<string[]> {
  // Catch up first, so a day that locked minutes ago is not reported as undecided.
  await runTickJob(db);
  const seasons = ok(
    await db.from('seasons').select('id').in('status', ['live', 'rest', 'playoffs', 'final']),
  );
  const problems: string[] = [];
  for (const { id } of seasons) {
    problems.push(...(await checkSeason(db, id)).map((p) => `season ${id}: ${p}`));
  }
  ok(
    await db
      .rpc('record_invariant_run', { p_seasons: seasons.length, p_problems: problems })
      .then((r) => ({ data: true, error: r.error })),
  );
  // Until push exists (P4.1) the commissioner learns of this from the log and the admin page.
  if (problems.length > 0) console.error('invariants failed', problems);
  return problems;
}

export function createInvariantsJobHandler({ db, cronSecret }: { db: Db; cronSecret: string }) {
  return async (req: Request): Promise<Response> => {
    const refused = refuseCron(req, cronSecret);
    if (refused) return refused;
    const problems = await runInvariantsJob(db);
    return json(200, { ok: true, problems: problems.length });
  };
}

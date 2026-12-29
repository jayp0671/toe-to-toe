/**
 * POST /functions/v1/jobs-season (docs/PLAN.md §5.1, §12.3). Every 15 minutes: open sign-ups, lock
 * rosters, publish schedules and start seasons. Each step runs whatever is due on app_now(), so a
 * missed or doubled run changes nothing (golden rule 8).
 */
import {
  buildSeason,
  drawModifiers,
  ModifierConfigSchema,
  playoffDates,
  ScoringConfigSchema,
  seasonShape,
} from '../../../packages/engine/src/index.ts';
import { refuseCron } from '../_shared/cron.ts';
import type { Db } from '../_shared/db.ts';
import { json } from '../_shared/http.ts';

export interface JobDeps {
  db: Db;
  cronSecret: string;
}

function ok<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

export async function runSeasonJob(db: Db): Promise<void> {
  ok(await db.rpc('seasons_open_due'));

  const pending = ok(
    await db
      .from('seasons')
      .select('id, start_date, scoring_config, modifier_config, rosters_locked_at')
      .eq('status', 'signup'),
  );
  for (const season of pending) {
    const scoring = ScoringConfigSchema.parse(season.scoring_config);
    const modifiers = ModifierConfigSchema.parse(season.modifier_config);
    if (!season.rosters_locked_at) {
      const locked = ok(
        await db.rpc('season_lock', {
          p_season_id: season.id,
          p_draw_seed: crypto.randomUUID(),
          p_scoring: scoring,
          p_modifiers: modifiers,
        }),
      );
      if (locked !== 'locked') continue;
    }
    const drawn = ok(
      await db.from('seasons').select('draw_seed').eq('id', season.id).single(),
    ).draw_seed;
    const players = ok(
      await db.from('season_players').select('user_id').eq('season_id', season.id),
    ).map((p) => p.user_id);
    if (!drawn) throw new Error(`Season ${season.id} has no draw seed`);

    // Days from the first game to the end of the month.
    const start = new Date(`${season.start_date}T00:00:00Z`);
    const monthDays = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const daysInMonth = monthDays - start.getUTCDate() + 1;
    // Players who left after the lock can drop a season below a buildable size.
    if (!seasonShape(players.length, daysInMonth)) continue;
    const schedule = buildSeason({
      players,
      monthStart: season.start_date,
      daysInMonth,
      seed: drawn,
    });
    ok(
      await db.rpc('season_publish', {
        p_season_id: season.id,
        p_days: schedule.days.map((d) => ({ date: d.date, games: d.games, byes: d.byes })),
        p_modifiers: drawModifiers({
          dates: [
            ...schedule.days.map((d) => d.date),
            // Playoff days only when the commissioner turned modifiers on for them (§5.4).
            ...(modifiers.playoffs
              ? playoffDates(season.start_date, players.length <= 5 ? 2 : 4)
              : []),
          ],
          config: modifiers,
          flightsOn: scoring.flightsOn,
          seed: drawn,
        }),
      }),
    );
  }

  ok(await db.rpc('seasons_start_due'));
}

export function createSeasonJobHandler({ db, cronSecret }: JobDeps) {
  return async (req: Request): Promise<Response> => {
    const refused = refuseCron(req, cronSecret);
    if (refused) return refused;
    await runSeasonJob(db);
    return json(200, { ok: true });
  };
}

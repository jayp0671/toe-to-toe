/** One season's stored data, shaped for the engine. Used by jobs-tick and the simulator. */
import {
  ScoringConfigSchema,
  type LocalDate,
  type ModifierId,
  type SeasonResultsInput,
} from '../../../packages/engine/src/index.ts';
import type { Db } from './db.ts';

interface TickData {
  scoring_config: unknown;
  crew_game_on: boolean;
  players: { id: string; inactive_from: LocalDate | null }[];
  dates: LocalDate[];
  games: {
    id: string;
    date: LocalDate;
    a: string;
    b: string;
    status: string;
    score_a: number | null;
    score_b: number | null;
  }[];
  crew: { user_id: string; date: LocalDate; score: number }[];
  modifiers: Record<LocalDate, ModifierId>;
  days: {
    user_id: string;
    date: LocalDate;
    home_tz: string;
    steps: number;
    flights: number;
    voided: boolean;
    hours: { hourStartUtc: string; steps: number }[];
  }[];
}

export async function loadSeason(db: Db, seasonId: string): Promise<SeasonResultsInput> {
  const { data, error } = await db.rpc('season_tick_data', { p_season_id: seasonId });
  if (error) throw new Error(error.message);
  const d = data as unknown as TickData;
  return {
    players: d.players.map((p) => ({ id: p.id, inactiveFrom: p.inactive_from ?? undefined })),
    days: d.days.map(({ user_id, home_tz, ...day }) => ({
      ...day,
      playerId: user_id,
      homeTz: home_tz,
    })),
    games: d.games.map((g) => ({
      id: g.id,
      date: g.date,
      a: g.a,
      b: g.b,
      final: g.status === 'final' ? { scoreA: g.score_a, scoreB: g.score_b } : null,
    })),
    crewDates: d.dates,
    crewFinal: [...new Set(d.crew.map((c) => c.date))],
    storedCrew: d.crew.map((c) => ({ playerId: c.user_id, date: c.date, score: c.score })),
    crewGameOn: d.crew_game_on,
    config: ScoringConfigSchema.parse(d.scoring_config),
    modifiers: d.modifiers,
    seed: seasonId,
  };
}

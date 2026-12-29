import { crewGame, type CrewGameResult } from './crew-game.ts';
import { computePlayoffs, type FinalPlayoffGame, type Playoffs, type Ranked } from './playoffs.ts';
import { ScoringConfigSchema, type ScoringConfig } from './schemas/scoring.ts';
import { scoreDay, type HourSteps, type ModifierId } from './scoring.ts';
import { computeStandings, gameResult, type PlayerDay, type Standings } from './standings.ts';
import type { LocalDate } from './time.ts';

/**
 * Everything a season's locked days decide: game results, Crew Games and standings (docs/PLAN.md
 * §5). jobs-tick writes it; the invariants recompute it.
 */

export interface LockedDay {
  playerId: string;
  date: LocalDate;
  homeTz: string;
  steps: number;
  flights: number;
  /** Voided by crew review: scored as 0 steps, no penalties (§5.10). */
  voided: boolean;
  hours: readonly HourSteps[];
}

export interface SeasonResultsInput {
  players: readonly { id: string; inactiveFrom?: LocalDate | undefined }[];
  days: readonly LockedDay[];
  games: readonly {
    id: string;
    date: LocalDate;
    a: string;
    b: string;
    /** Stored scores of a game that is already final: locked forever. */
    final: { scoreA: number | null; scoreB: number | null } | null;
  }[];
  /** Regular-season dates. */
  crewDates: readonly LocalDate[];
  /** Dates whose Crew Game is already stored. */
  crewFinal: readonly LocalDate[];
  /** Stored Crew Game scores, used when a day is gone (deleted account). */
  storedCrew?: readonly { playerId: string; date: LocalDate; score: number }[];
  crewGameOn: boolean;
  config: ScoringConfig;
  modifiers: Readonly<Record<LocalDate, ModifierId>>;
  seed: string;
  /** Set once the regular season is decided. */
  playoffs?:
    | {
        bracketSize: 2 | 4;
        dates: readonly LocalDate[];
        /** Stored standings; a fresh recompute is used when absent. */
        ranks?: readonly Ranked[] | undefined;
        final: readonly FinalPlayoffGame[];
      }
    | undefined;
}

export interface GameOutcome {
  id: string;
  scoreA: number | null;
  scoreB: number | null;
  /** A player id, or null for a tie (or a forfeit with nobody left). */
  winner: string | null;
  isForfeit: boolean;
}

export interface SeasonResults {
  /** Games that became final. */
  games: GameOutcome[];
  /** Crew Games that became final. */
  crew: (CrewGameResult & { date: LocalDate })[];
  standings: Standings;
  playoffs: Playoffs | null;
}

const key = (playerId: string, date: LocalDate) => `${playerId}|${date}`;

export function computeSeasonResults(input: SeasonResultsInput): SeasonResults {
  const inactiveFrom = Object.fromEntries(
    input.players.flatMap((p) => (p.inactiveFrom ? [[p.id, p.inactiveFrom] as const] : [])),
  );
  const activeOn = (playerId: string, date: LocalDate) => {
    const from = inactiveFrom[playerId];
    return from === undefined || date < from;
  };

  const days = new Map<string, PlayerDay>();
  for (const day of input.days) {
    if (!activeOn(day.playerId, day.date)) continue;
    const score = day.voided
      ? 0
      : scoreDay({
          homeTz: day.homeTz,
          hours: day.hours,
          flights: day.flights,
          config: input.config,
          modifier: input.modifiers[day.date] ?? null,
        }).totalHundredths;
    days.set(key(day.playerId, day.date), {
      playerId: day.playerId,
      date: day.date,
      score,
      steps: day.voided ? 0 : day.steps,
    });
  }
  // Results already stored win over anything recomputed.
  const keep = (playerId: string, date: LocalDate, score: number) => {
    const day = days.get(key(playerId, date));
    days.set(key(playerId, date), { playerId, date, steps: day?.steps ?? 0, score });
  };
  for (const row of input.storedCrew ?? []) keep(row.playerId, row.date, row.score);
  for (const game of input.games) {
    if (game.final?.scoreA != null) keep(game.a, game.date, game.final.scoreA);
    if (game.final?.scoreB != null) keep(game.b, game.date, game.final.scoreB);
  }

  const scores = new Map([...days].map(([k, day]) => [k, day.score]));
  const games: GameOutcome[] = [];
  for (const game of input.games) {
    if (game.final) continue;
    const aIn = activeOn(game.a, game.date);
    const bIn = activeOn(game.b, game.date);
    const scoreA = aIn ? (scores.get(key(game.a, game.date)) ?? null) : null;
    const scoreB = bIn ? (scores.get(key(game.b, game.date)) ?? null) : null;
    if ((aIn && scoreA === null) || (bIn && scoreB === null)) continue;
    const result = gameResult(game, scores, inactiveFrom);
    games.push({
      id: game.id,
      scoreA,
      scoreB,
      winner: result === 'a' ? game.a : result === 'b' ? game.b : null,
      isForfeit: !aIn || !bIn,
    });
  }

  const crew: SeasonResults['crew'] = [];
  const crewDates: LocalDate[] = [...input.crewFinal];
  if (input.crewGameOn) {
    for (const date of input.crewDates) {
      if (input.crewFinal.includes(date)) continue;
      const active = input.players.filter((p) => activeOn(p.id, date));
      const played = active.flatMap((p) => {
        const score = scores.get(key(p.id, date));
        return score === undefined ? [] : [{ playerId: p.id, score }];
      });
      if (played.length === 0 || played.length < active.length) continue;
      crew.push(...crewGame(played).map((row) => ({ ...row, date })));
      crewDates.push(date);
    }
  }

  const standings = computeStandings({
    players: input.players.map((p) => p.id),
    days: [...days.values()].filter((d) => input.crewDates.includes(d.date)),
    games: input.games,
    crewDates,
    inactiveFrom,
    seed: input.seed,
  });
  const playoffs = input.playoffs
    ? computePlayoffs({
        bracketSize: input.playoffs.bracketSize,
        dates: input.playoffs.dates,
        standings: input.playoffs.ranks ?? standings.rows,
        days: [...days.values()].filter((d) => input.playoffs?.dates.includes(d.date)),
        final: input.playoffs.final,
        inactiveFrom,
      })
    : null;
  return { games, crew, standings, playoffs };
}

/** The document returned by the season_tick_data database function. */
export interface TickData {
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
    hours: HourSteps[];
  }[];
  playoffs?: {
    bracket_size: 2 | 4;
    dates: LocalDate[];
    ranks: { id: string; rank: number }[];
    games: {
      date: LocalDate;
      a: string;
      b: string;
      score_a: number | null;
      score_b: number | null;
      winner: string | null;
    }[];
  } | null;
}

/** Database rows to engine input. The season id seeds the last-resort draw. */
export function toResultsInput(d: TickData, seasonId: string): SeasonResultsInput {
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
    playoffs: d.playoffs
      ? {
          bracketSize: d.playoffs.bracket_size,
          dates: d.playoffs.dates,
          ranks: d.playoffs.ranks.map((r) => ({ playerId: r.id, rank: r.rank })),
          final: d.playoffs.games.map((g) => ({
            date: g.date,
            a: g.a,
            b: g.b,
            scoreA: g.score_a,
            scoreB: g.score_b,
            winner: g.winner,
          })),
        }
      : undefined,
  };
}

import { crewGame, type CrewGameResult } from './crew-game.ts';
import type { ScoringConfig } from './schemas/scoring.ts';
import { scoreDay, type ModifierId } from './scoring.ts';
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
  hours: readonly { hourStartUtc: string; steps: number }[];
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
    days: [...days.values()],
    games: input.games,
    crewDates,
    inactiveFrom,
    seed: input.seed,
  });
  return { games, crew, standings };
}

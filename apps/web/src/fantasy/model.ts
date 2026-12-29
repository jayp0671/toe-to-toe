import {
  crewGame,
  DEFAULT_SCORING_CONFIG,
  formatPoints,
  scoreDay,
  stepsToLead,
  type DayScore,
  type ScoringInput,
} from '@t2t/engine';
import type { FantasyData, FantasyPlayer, Game } from './fantasy-data.ts';

export const MODIFIER_NAMES: Record<string, string> = {
  double_steps: 'Double Steps',
  jackpot_10k: '10K Jackpot',
  pure_steps: 'Pure Steps',
  no_excuses: 'No Excuses',
  final_push: 'Final Push',
  early_bird: 'Early Bird',
  stairs_day: 'Stairs Day',
};

export const playerOf = (data: FantasyData, id: string): FantasyPlayer =>
  data.players.find((p) => p.id === id) ?? {
    id,
    name: 'Former player',
    tz: 'America/New_York',
    avatarUrl: null,
    color: 0,
    former: true,
  };

export function scoringInput(data: FantasyData, playerId: string, date: string): ScoringInput {
  const day = data.days.find((d) => d.playerId === playerId && d.date === date);
  return {
    homeTz: playerOf(data, playerId).tz,
    hours: day?.hours ?? [],
    flights: day?.flights ?? 0,
    config: data.season?.config ?? DEFAULT_SCORING_CONFIG,
    modifier: data.modifiers[date] ?? null,
  };
}

export const liveScore = (data: FantasyData, playerId: string, date: string): DayScore =>
  scoreDay(scoringInput(data, playerId, date));

export interface Matchup {
  game: Game;
  me: string;
  them: string;
  mine: number | null;
  theirs: number | null;
  status: 'live' | 'finalizing' | 'review' | 'final';
  helper: string;
}

/** A game seen from one player, with final scores once stored and live ones before. */
export function matchup(data: FantasyData, game: Game, userId: string, now: string): Matchup {
  const asA = game.a === userId;
  const me = userId;
  const them = asA ? game.b : game.a;
  const final = game.status === 'final';
  const stored = (mineSide: boolean) => (mineSide === asA ? game.scoreA : game.scoreB);
  const mine = final ? stored(true) : liveScore(data, me, game.date).totalHundredths;
  const theirs = final ? stored(false) : liveScore(data, them, game.date).totalHundredths;
  const status = game.status === 'scheduled' ? 'live' : game.status;

  let helper = '';
  if (final) {
    const outcome = game.winner === null ? 'Tie' : game.winner === me ? 'You won' : 'You lost';
    helper = game.isForfeit ? `${outcome} by forfeit` : outcome;
  } else if (mine !== null && theirs !== null) {
    if (mine > theirs) helper = `You lead by ${formatPoints(mine - theirs)}`;
    else if (status === 'live') {
      const need = stepsToLead(scoringInput(data, me, game.date), theirs, now);
      helper =
        need === null
          ? 'You can’t pass them today'
          : `${need.toLocaleString('en-US')} steps to take the lead`;
    } else helper = mine === theirs ? 'Level' : `You trail by ${formatPoints(theirs - mine)}`;
  }
  return { game, me, them, mine, theirs, status, helper };
}

/** Your place in today's Crew Game among active players. */
export function crewRank(data: FantasyData, userId: string, date: string) {
  const rows = crewGame(
    data.players
      .filter((p) => !p.former)
      .map((p) => ({ playerId: p.id, score: liveScore(data, p.id, date).totalHundredths })),
  );
  const mine = rows.find((r) => r.playerId === userId);
  return mine && { rank: mine.beatenBy + 1, of: rows.length, result: mine.result };
}

export const myGames = (data: FantasyData, userId: string) =>
  data.games.filter((g) => g.a === userId || g.b === userId);

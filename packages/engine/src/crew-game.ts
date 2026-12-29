/** The Crew Game (docs/PLAN.md §5.5): each active player against everyone else on one date. */
export type Result = 'W' | 'L' | 'T';

export interface CrewGameResult {
  playerId: string;
  score: number;
  beaten: number;
  beatenBy: number;
  result: Result;
}

/** Pass active players only (bye players included). */
export function crewGame(scores: readonly { playerId: string; score: number }[]): CrewGameResult[] {
  return scores.map(({ playerId, score }) => {
    const beaten = scores.filter((other) => other.score < score).length;
    const beatenBy = scores.filter((other) => other.score > score).length;
    const result: Result = beaten > beatenBy ? 'W' : beaten < beatenBy ? 'L' : 'T';
    return { playerId, score, beaten, beatenBy, result };
  });
}

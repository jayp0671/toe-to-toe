import { describe, expect, it } from 'vitest';
import { crewGame } from './crew-game.ts';

const day = (scores: number[]) => scores.map((score, i) => ({ playerId: `p${i}`, score }));
const results = (scores: number[]) =>
  crewGame(day(scores))
    .map((r) => r.result)
    .join('');

describe('crewGame (§5.5)', () => {
  it('8 players: the top 4 win', () => {
    expect(results([8, 7, 6, 5, 4, 3, 2, 1])).toBe('WWWWLLLL');
  });

  it('9 players: the exact middle ties', () => {
    expect(results([9, 8, 7, 6, 5, 4, 3, 2, 1])).toBe('WWWWTLLLL');
  });

  it('equal scores at the boundary tie', () => {
    expect(results([8, 7, 6, 5, 5, 3, 2, 1])).toBe('WWWTTLLL');
    expect(results([3, 3, 3, 3])).toBe('TTTT');
  });

  it('reports how many were beaten', () => {
    expect(crewGame(day([10, 20, 20]))[0]).toMatchObject({ beaten: 0, beatenBy: 2, result: 'L' });
  });
});

import type { DateTime } from 'luxon';
import {
  computeSeasonResults,
  type GameOutcome,
  type SeasonResults,
  type SeasonResultsInput,
} from './season-results.ts';
import type { StandingsRow } from './standings.ts';
import { dayWindow, type LocalDate } from './time.ts';

/** Pure checks of stored results against a fresh recompute (docs/PLAN.md Appendix A3 layer 10). */
export interface StoredSeason {
  games: (GameOutcome & { status: string })[];
  crew: SeasonResults['crew'];
  players: Omit<StandingsRow, 'streak' | 'inactive'>[];
  byes: { date: LocalDate; playerId: string }[];
  playoffs?: {
    games: {
      date: LocalDate;
      a: string;
      b: string;
      status: string;
      scoreA: number | null;
      scoreB: number | null;
      winner: string | null;
    }[];
    champion: string | null;
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function checkInvariants(input: SeasonResultsInput, stored: StoredSeason): string[] {
  const problems: string[] = [];

  // Everyone plays the same number of games and gets the same number of byes.
  for (const [label, ids] of [
    ['games', input.games.flatMap((g) => [g.a, g.b])],
    ['byes', stored.byes.map((b) => b.playerId)],
  ] as const) {
    const counts = input.players.map((p) => ids.filter((id) => id === p.id).length);
    if (new Set(counts).size > 1) problems.push(`unequal ${label}: ${counts.join(' ')}`);
  }

  // Recompute from hourly totals, trusting nothing already stored.
  const fresh = computeSeasonResults({
    ...input,
    games: input.games.map((g) => ({ ...g, final: null })),
    crewFinal: [],
    storedCrew: [],
    playoffs: input.playoffs && { ...input.playoffs, final: [] },
  });
  if (stored.playoffs) {
    const line = (g: { date: string; a: string; b: string } & Record<string, unknown>) =>
      [g.date, g.a, g.b, g['scoreA'], g['scoreB'], g['winner']].join();
    const expected = (fresh.playoffs?.series ?? []).flatMap((s) =>
      s.games.flatMap(({ date, result }) =>
        result ? [line({ date, a: s.a.playerId, b: s.b.playerId, ...result })] : [],
      ),
    );
    const actual = stored.playoffs.games.filter((g) => g.status === 'final').map(line);
    if (!same([...actual].sort(), [...expected].sort())) {
      problems.push(`playoff games differ (${actual.length} vs ${expected.length})`);
    }
    if (stored.playoffs.champion !== (fresh.playoffs?.champion ?? null)) {
      problems.push('champion differs from a recompute');
    }
  }
  const game = (g: GameOutcome) => [g.scoreA, g.scoreB, g.winner, g.isForfeit];
  const byId = new Map(fresh.games.map((g) => [g.id, g]));
  for (const row of stored.games) {
    const expected = byId.get(row.id);
    if (row.status !== 'final') {
      if (expected) problems.push(`game ${row.id} is decided but not final`);
    } else if (!expected) {
      problems.push(`game ${row.id} is final but not decided`);
    } else if (!same(game(row), game(expected))) {
      problems.push(`game ${row.id}: stored ${game(row).join()} != ${game(expected).join()}`);
    }
  }

  const crewRow = (c: SeasonResults['crew'][number]) =>
    [c.date, c.playerId, c.score, c.beaten, c.beatenBy, c.result].join();
  const lines = (rows: SeasonResults['crew']) => rows.map(crewRow).sort();
  if (!same(lines(stored.crew), lines(fresh.crew))) {
    problems.push(`Crew Game rows differ (${stored.crew.length} vs ${fresh.crew.length})`);
  }

  const standing = (r: StoredSeason['players'][number]) =>
    [
      r.playerId,
      r.rank,
      r.h2h.w,
      r.h2h.l,
      r.h2h.t,
      r.crew.w,
      r.crew.l,
      r.crew.t,
      r.winPctThousandths,
      r.pointsFor,
      r.pointsAgainst,
      r.steps,
    ].join();
  const table = (rows: StoredSeason['players']) => rows.map(standing).sort();
  if (!same(table(stored.players), table(fresh.standings.rows))) {
    problems.push('standings differ from a recompute');
  }
  return problems;
}

/** Modifiers a player can see that are not due yet (8 PM the night before, §5.4). */
export function checkModifierExposure(
  visible: readonly { date: LocalDate; homeTz: string }[],
  now: DateTime<true>,
): string[] {
  return visible
    .filter(({ date, homeTz }) => {
      const reveal = dayWindow(date, homeTz)
        .start.setZone(homeTz)
        .minus({ days: 1 })
        .set({ hour: 20 });
      return now < reveal;
    })
    .map(({ date }) => `modifier for ${date} is visible before 8 PM`);
}

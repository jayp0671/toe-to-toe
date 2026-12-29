import { localDateOf } from '@t2t/engine';
import { Trophy } from 'lucide-react';
import { Link } from 'react-router';
import { Confetti } from '../components/confetti.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { GameDots } from '../components/game-dots.tsx';
import type { BracketSeries, FantasyData } from './fantasy-data.ts';
import { playerOf } from './model.ts';

interface Props {
  data: FantasyData;
  userId: string;
  now: string;
  /** No confetti, for the season archive. */
  quiet?: boolean;
}

interface Side {
  seed: number;
  playerId: string | null;
}

export function BracketTab({ data, userId, now, quiet }: Props) {
  const size = data.season?.bracketSize;
  if (!data.season || !size) return <EmptyState message="The bracket appears with a season." />;
  const series = data.series ?? [];
  const projected = series.length === 0;
  const today = localDateOf(now, playerOf(data, userId).tz);
  const champion = data.season.championId ?? null;

  // Before seeding, pair the current top of the standings.
  const top = [...data.standings]
    .filter((row) => row.rank !== null)
    .sort((x, y) => (x.rank as number) - (y.rank as number))
    .slice(0, size);
  const projectedSide = (seed: number): Side => ({
    seed,
    playerId: top[seed - 1]?.playerId ?? null,
  });
  const round = (n: number) =>
    series.filter((s) => s.round === n).sort((x, y) => x.a.seed - y.a.seed);
  const semis = round(1);
  const final = round(2)[0];

  const card = (key: string, a: Side, b: Side, actual?: BracketSeries) => {
    const game = actual
      ? data.games.find((g) => g.seriesId === actual.id && g.date === today && g.status !== 'final')
      : undefined;
    return (
      <div
        key={key}
        className={`rounded-card bg-surface shadow-card border-2 p-2 ${game ? 'border-accent' : 'border-transparent'}`}
      >
        {[
          { side: a, wins: actual?.winsA ?? 0 },
          { side: b, wins: actual?.winsB ?? 0 },
        ].map(({ side, wins }, i) => (
          <div
            key={i}
            className={`flex min-h-8 items-center gap-2 ${actual?.winner && actual.winner !== side.playerId ? 'text-text-2' : ''}`}
          >
            <span className="text-caption text-text-2 w-3">{side.seed || ''}</span>
            <span
              className={`min-w-0 flex-1 truncate ${actual?.winner === side.playerId && side.playerId ? 'font-semibold' : ''}`}
            >
              {side.playerId ? playerOf(data, side.playerId).name : 'TBD'}
            </span>
            {actual && <GameDots wins={wins} />}
          </div>
        ))}
        {game && (
          <Link
            to={`/fantasy/game/${game.id}`}
            className="text-footnote text-accent-text flex min-h-11 items-center justify-center"
          >
            Today’s game
          </Link>
        )}
      </div>
    );
  };
  const tbd: Side = { seed: 0, playerId: null };

  return (
    <>
      {champion && (
        <div className="rounded-card bg-surface shadow-card flex flex-col items-center gap-2 p-4">
          {!quiet && <Confetti />}
          <Trophy aria-hidden className="text-accent-text size-12" />
          <p className="text-caption text-text-2">Champion</p>
          <p className="text-title">{playerOf(data, champion).name}</p>
        </div>
      )}
      {projected && (
        <p className="text-footnote text-text-2">
          Projected bracket, based on the standings today. It is set when the regular season ends.
        </p>
      )}
      <div className={size === 4 ? 'grid grid-cols-2 items-center gap-3' : 'flex flex-col'}>
        {size === 4 && (
          <section aria-label="Semifinals" className="flex min-w-0 flex-col gap-3">
            <h2 className="text-caption text-text-2">Semifinals</h2>
            {projected
              ? [
                  [1, 4],
                  [2, 3],
                ].map(([x, y]) =>
                  card(`${x}`, projectedSide(x as number), projectedSide(y as number)),
                )
              : semis.map((s) => card(s.id, s.a, s.b, s))}
          </section>
        )}
        <section aria-label="Final" className="flex min-w-0 flex-col gap-3">
          <h2 className="text-caption text-text-2">Final</h2>
          {final
            ? card(final.id, final.a, final.b, final)
            : projected && size === 2
              ? card('final', projectedSide(1), projectedSide(2))
              : card('final', tbd, tbd)}
        </section>
      </div>
    </>
  );
}

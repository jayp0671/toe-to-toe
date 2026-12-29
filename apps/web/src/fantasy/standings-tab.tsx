import { formatPoints } from '@t2t/engine';
import { useState } from 'react';
import { EmptyState } from '../components/empty-state.tsx';
import { Sheet } from '../components/sheet.tsx';
import type { FantasyData } from './fantasy-data.ts';
import { playerOf } from './model.ts';

const percent = (thousandths: number) => (thousandths / 1000).toFixed(3);

export function StandingsTab({ data, userId }: { data: FantasyData; userId: string }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!data.season) return <EmptyState message="Standings appear when a season starts." />;
  const rows = [...data.standings].sort(
    (x, y) =>
      (x.rank ?? 99) - (y.rank ?? 99) ||
      playerOf(data, x.playerId).name.localeCompare(playerOf(data, y.playerId).name),
  );
  const cut = data.season.bracketSize ?? 0;
  const picked = rows.find((r) => r.playerId === open);

  return (
    <div className="rounded-card bg-surface shadow-card p-2">
      <table className="w-full table-fixed text-left">
        <caption className="sr-only">Standings. The top {cut} go to the playoffs.</caption>
        <thead className="text-caption text-text-2">
          <tr>
            <th className="w-7 py-1">#</th>
            <th>Player</th>
            <th className="w-16">H2H</th>
            <th className="w-16">Crew</th>
            <th className="w-12">Win%</th>
            <th className="w-20 text-right">PF</th>
          </tr>
        </thead>
        <tbody className="text-footnote">
          {rows.map((row, i) => (
            <tr
              key={row.playerId}
              className={`${row.playerId === userId ? 'bg-surface-2' : ''} ${i === cut && cut > 0 ? 'border-accent-text border-t-2 border-dashed' : ''}`}
            >
              <td>{row.rank ?? '–'}</td>
              <td className="truncate">
                <button
                  type="button"
                  onClick={() => setOpen(row.playerId)}
                  className="min-h-11 max-w-full truncate text-left"
                >
                  {playerOf(data, row.playerId).name}
                </button>
              </td>
              <td>{row.h2h}</td>
              <td>{row.crew}</td>
              <td>{percent(row.winPct)}</td>
              <td className="text-right">{formatPoints(row.pointsFor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {cut > 0 && <p className="text-caption text-text-2 p-1">Dashed line: playoff cut.</p>}
      <Sheet
        open={!!picked}
        title={picked ? playerOf(data, picked.playerId).name : ''}
        onClose={() => setOpen(null)}
      >
        {picked && (
          <dl className="grid grid-cols-2 gap-2 py-2">
            <dt>Head to head</dt>
            <dd>{picked.h2h}</dd>
            <dt>Crew Game</dt>
            <dd>{picked.crew}</dd>
            <dt>Points for</dt>
            <dd>{formatPoints(picked.pointsFor)}</dd>
            <dt>Points against</dt>
            <dd>{formatPoints(picked.pointsAgainst)}</dd>
            <dt>Streak</dt>
            <dd>{picked.streak}</dd>
          </dl>
        )}
      </Sheet>
    </div>
  );
}

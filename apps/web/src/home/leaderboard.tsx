import { formatPoints, type Ranked } from '@t2t/engine';
import { useState } from 'react';
import { Avatar } from '../components/avatar.tsx';
import { avatarProps } from '../profile/avatar-value.ts';
import type { HomePlayer } from './home-data.ts';

const TOP = 5;

/** Top 5 plus your row; "See all" shows everyone. */
export function Leaderboard({ rows, userId }: { rows: Ranked<HomePlayer>[]; userId: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.filter((row, i) => i < TOP || row.id === userId);
  return (
    <>
      <ol aria-label="Leaderboard" className="flex flex-col gap-1">
        {shown.map((row) => (
          <li
            key={row.id}
            aria-label={`${row.rank}, ${row.name}${row.id === userId ? ' (you)' : ''}, ${row.steps.toLocaleString('en-US')} steps, ${formatPoints(row.points)} points`}
            className={`rounded-chip flex items-center gap-3 border-l-4 px-2 py-2 ${row.id === userId ? 'border-accent bg-surface-2' : 'border-transparent'}`}
          >
            <span className="text-text-2 w-6 text-right">{row.rank}</span>
            <Avatar name={row.name} color={row.color} {...avatarProps(row.avatar_url)} />
            <span className="min-w-0 flex-1 truncate">{row.name}</span>
            <span className="text-right">
              <span className="block">{row.steps.toLocaleString('en-US')}</span>
              <span className="text-footnote text-text-2">{formatPoints(row.points)} pts</span>
            </span>
          </li>
        ))}
      </ol>
      {rows.length > shown.length || all ? (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="text-accent-text min-h-11 w-full"
        >
          {all ? 'Show less' : 'See all'}
        </button>
      ) : null}
    </>
  );
}

import { localDateOf } from '@t2t/engine';
import { DateTime } from 'luxon';
import { Link } from 'react-router';
import { EmptyState } from '../components/empty-state.tsx';
import type { FantasyData } from './fantasy-data.ts';
import { matchup, myGames, playerOf } from './model.ts';

interface Props {
  data: FantasyData;
  userId: string;
  now: string;
}

export function ScheduleTab({ data, userId, now }: Props) {
  if (!data.season) return <EmptyState message="The schedule appears when a season starts." />;
  const today = localDateOf(now, playerOf(data, userId).tz);
  const first = DateTime.fromISO(data.season.month, { zone: 'utc' });
  const playoffDays = data.season.bracketSize === 2 ? 3 : 6;
  const games = new Map(myGames(data, userId).map((g) => [g.date, g]));
  const byes = new Set(data.byes.filter((b) => b.playerId === userId).map((b) => b.date));
  const regular = new Set([
    ...data.games.filter((g) => !g.seriesId).map((g) => g.date),
    ...data.byes.map((b) => b.date),
  ]);

  return (
    <ul aria-label="Schedule" className="rounded-card bg-surface shadow-card flex flex-col p-2">
      {Array.from({ length: first.daysInMonth ?? 0 }, (_, i) => {
        const day = first.plus({ days: i });
        const date = day.toISODate() ?? '';
        const game = games.get(date);
        const off = !regular.has(date);
        const playoff = i >= (first.daysInMonth ?? 0) - playoffDays;
        let text = byes.has(date) ? 'Bye' : '';
        let result = '';
        if (game) {
          text = `vs ${playerOf(data, game.a === userId ? game.b : game.a).name}`;
          if (game.status === 'final') {
            const view = matchup(data, game, userId, now);
            result = view.helper;
          }
        } else if (off) {
          text = playoff ? 'Playoffs' : 'Rest';
        }
        return (
          <li
            key={date}
            aria-current={date === today ? 'date' : undefined}
            className={`rounded-chip flex min-h-11 items-center gap-3 border-l-4 px-2 ${date === today ? 'border-accent' : 'border-transparent'} ${off ? 'bg-surface-2 text-text-2' : ''}`}
          >
            <span className="text-footnote text-text-2 w-16">
              {day.toFormat('ccc d', { locale: 'en-US' })}
            </span>
            {game ? (
              <Link
                to={`/fantasy/game/${game.id}`}
                className="flex min-h-11 min-w-0 flex-1 items-center truncate"
              >
                {text}
              </Link>
            ) : (
              <span className="flex-1">{text}</span>
            )}
            <span className="text-footnote">{date === today && !result ? 'Today' : result}</span>
          </li>
        );
      })}
    </ul>
  );
}

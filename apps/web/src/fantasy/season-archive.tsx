import { formatPoints, systemClock } from '@t2t/engine';
import { Link } from 'react-router';
import { Card } from '../components/card.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { dayLabel } from '../history/labels.ts';
import type { Client } from '../lib/supabase.ts';
import { BracketTab } from './bracket-tab.tsx';
import { useFantasyData } from './fantasy-data.ts';
import { playerOf } from './model.ts';
import { StandingsTab } from './standings-tab.tsx';

/** One past or running season: standings, bracket and every score. */
export function SeasonArchive(props: { client: Client; userId: string; seasonId: string }) {
  const query = useFantasyData(props.client, props.userId, undefined, props.seasonId);
  const data = query.data;
  if (!data) return <Skeleton />;
  const name = (id: string) => playerOf(data, id).name;
  const score = (value: number | null) => (value === null ? '–' : formatPoints(value));
  const finished = data.games.filter((g) => g.status === 'final');
  return (
    <>
      <StandingsTab data={data} userId={props.userId} />
      {(data.series?.length ?? 0) > 0 && (
        <BracketTab data={data} userId={props.userId} now={systemClock.now().toISO() ?? ''} quiet />
      )}
      <Card title="Scores">
        {finished.length === 0 && <p className="text-text-2">No finished games.</p>}
        <ul aria-label="Scores" className="text-footnote flex flex-col">
          {finished.map((g) => (
            <li key={g.id}>
              <Link to={`/fantasy/game/${g.id}`} className="flex min-h-11 items-center gap-2">
                <span className="text-text-2 w-24 shrink-0">{dayLabel(g.date)}</span>
                <span className="min-w-0 flex-1">
                  {name(g.a)} {score(g.scoreA)} – {score(g.scoreB)} {name(g.b)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

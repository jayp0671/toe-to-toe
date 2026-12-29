import { formatPoints, MODIFIER_INFO, type ScoreLineKind } from '@t2t/engine';
import { DateTime } from 'luxon';
import type { ReactNode } from 'react';
import { Card } from '../components/card.tsx';
import type { FantasyData, Game } from './fantasy-data.ts';
import { HourBars } from './hour-bars.tsx';
import { crewRank, liveScore, matchup, playerOf } from './model.ts';
import { ScoreCard } from './score-card.tsx';

const LINES: [ScoreLineKind, string][] = [
  ['steps', 'Steps'],
  ['cap', 'Over 30,000 cap'],
  ['modifier', 'Modifier'],
  ['bonus', '10K bonus'],
  ['penalty_under_5000', 'Under 5,000'],
  ['penalty_under_2500', 'Under 2,500'],
  ['flights', 'Flights'],
];

interface Props {
  data: FantasyData;
  game: Game;
  userId: string;
  now: string;
  /** Reactions, trash talk and nudge. */
  social?: ReactNode;
}

export function GameDetail({ data, game, userId, now, social }: Props) {
  // Someone else's game is shown from its first player's side.
  const me = game.a === userId || game.b === userId ? userId : game.a;
  const view = matchup(data, game, me, now);
  const ids = [view.me, view.them];
  const names = ids.map((id) => (id === userId ? 'You' : playerOf(data, id).name));
  const scores = ids.map((id) => liveScore(data, id, game.date));
  const rows = Array.from({ length: 24 }, (_, hour) => {
    const [you = 0, them = 0] = ids.map((id) =>
      (data.days.find((d) => d.playerId === id && d.date === game.date)?.hours ?? [])
        .filter(
          (h) => DateTime.fromISO(h.hourStartUtc).setZone(playerOf(data, id).tz).hour === hour,
        )
        .reduce((sum, h) => sum + h.steps, 0),
    );
    return { hour, you, them };
  });
  const value = (i: number, kind: ScoreLineKind) =>
    scores[i]?.breakdown.find((l) => l.kind === kind)?.hundredths;
  const rank = data.season?.crewGameOn && !game.seriesId ? crewRank(data, me, game.date) : null;
  const synced = ids.map((id) => data.syncedAt[id]).filter((s): s is string => !!s);
  const updated = synced.sort().at(-1);
  const modifier = data.modifiers[game.date];

  return (
    <>
      <ScoreCard data={data} view={view} now={now} caption={game.date} />
      <Card title="By hour">
        <HourBars
          rows={rows}
          modifier={modifier}
          summary={`${names[0]}: ${scores[0]?.steps.toLocaleString('en-US')} steps. ${names[1]}: ${scores[1]?.steps.toLocaleString('en-US')} steps.`}
        />
      </Card>
      <Card title="Score breakdown">
        {modifier && <p className="text-modifier mb-1">{MODIFIER_INFO[modifier].name}</p>}
        <table className="w-full text-right">
          <thead className="text-caption text-text-2">
            <tr>
              <th className="text-left">Line</th>
              <th>{names[0]}</th>
              <th>{names[1]}</th>
            </tr>
          </thead>
          <tbody>
            {LINES.filter(([kind]) => ids.some((_, i) => value(i, kind) !== undefined)).map(
              ([kind, label]) => (
                <tr key={kind}>
                  <th scope="row" className="text-left font-normal">
                    {label}
                  </th>
                  <td>{formatPoints(value(0, kind) ?? 0)}</td>
                  <td>{formatPoints(value(1, kind) ?? 0)}</td>
                </tr>
              ),
            )}
            <tr className="border-border border-t font-semibold">
              <th scope="row" className="text-left">
                Total
              </th>
              <td>{view.mine === null ? '–' : formatPoints(view.mine)}</td>
              <td>{view.theirs === null ? '–' : formatPoints(view.theirs)}</td>
            </tr>
          </tbody>
        </table>
      </Card>
      {rank && (
        <Card caption="Crew Game that day">
          <p>
            Rank {rank.rank} of {rank.of}
          </p>
        </Card>
      )}
      {social}
      {updated && (
        <p className="text-footnote text-text-2 text-center">
          Updated {DateTime.fromISO(updated).toRelative({ base: DateTime.fromISO(now) })}
        </p>
      )}
    </>
  );
}

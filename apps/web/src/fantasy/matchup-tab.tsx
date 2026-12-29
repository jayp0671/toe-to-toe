import { formatPoints, localDateOf, toInstant } from '@t2t/engine';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { ModifierBadge } from '../components/modifier-badge.tsx';
import type { FantasyData } from './fantasy-data.ts';
import { crewRank, liveScore, matchup, myGames, playerOf } from './model.ts';
import { ScoreCard } from './score-card.tsx';

const ordinal = (n: number) =>
  `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

interface Props {
  data: FantasyData;
  userId: string;
  now: string;
}

export function MatchupTab({ data, userId, now }: Props) {
  if (!data.season) return <EmptyState message="No season yet." />;
  const tz = playerOf(data, userId).tz;
  const today = localDateOf(now, tz);
  const yesterday = localDateOf(toInstant(now).minus({ days: 1 }), tz);
  const games = myGames(data, userId);
  const playing = data.players.some((p) => p.id === userId);
  const todays = games.find((g) => g.date === today);
  const last = games.find((g) => g.date === yesterday);
  const bye = data.byes.some((b) => b.date === today && b.playerId === userId);
  const inSeason = today.slice(0, 7) === data.season.month.slice(0, 7);
  // No Crew Game in the playoffs (§5.5).
  const rank =
    data.season.crewGameOn && ((todays && !todays.seriesId) || bye)
      ? crewRank(data, userId, today)
      : null;
  const results = games.filter((g) => g.status === 'final').reverse();

  if (!playing) return <EmptyState message="You are not in this season." />;
  const tomorrow = localDateOf(toInstant(now).plus({ days: 1 }), tz);
  // Only revealed modifiers ever reach the client.
  const todayModifier = data.modifiers[today];
  const nextModifier = data.modifiers[tomorrow];
  return (
    <>
      {todayModifier && <ModifierBadge type={todayModifier} when="Today" />}
      {nextModifier && <ModifierBadge type={nextModifier} when="Tomorrow" />}
      {todays ? (
        <ScoreCard
          data={data}
          view={matchup(data, todays, userId, now)}
          now={now}
          caption="Today"
        />
      ) : bye ? (
        <Card caption="Today" title="Bye">
          <p>
            No opponent. Your {formatPoints(liveScore(data, userId, today).totalHundredths)} points
            still count.
          </p>
        </Card>
      ) : (
        <Card caption="Today" title={inSeason ? 'No game today' : 'Season over'} />
      )}
      {last && (
        <ScoreCard
          data={data}
          view={matchup(data, last, userId, now)}
          now={now}
          caption="Yesterday"
        />
      )}
      {rank && (
        <Card caption="Crew Game today">
          <p>
            {ordinal(rank.rank)} of {rank.of},{' '}
            {rank.result === 'W' ? 'winning' : rank.result === 'L' ? 'losing' : 'tied'}
          </p>
        </Card>
      )}
      <Card title="Results">
        {results.length === 0 ? (
          <p className="text-text-2">No finished games yet.</p>
        ) : (
          <ul aria-label="Results" className="flex flex-col gap-2">
            {results.map((game) => {
              const view = matchup(data, game, userId, now);
              const letter = game.winner === null ? 'T' : game.winner === userId ? 'W' : 'L';
              const tone = { W: 'text-win', L: 'text-loss', T: 'text-tie' }[letter];
              return (
                <li key={game.id} className="flex items-center gap-3">
                  <span
                    className={`rounded-chip bg-surface-2 w-8 text-center font-semibold ${tone}`}
                  >
                    {letter}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {playerOf(data, view.them).name}
                    {game.isForfeit && ' (forfeit)'}
                  </span>
                  <span className="text-footnote text-text-2">
                    {view.mine === null ? '–' : formatPoints(view.mine)} to{' '}
                    {view.theirs === null ? '–' : formatPoints(view.theirs)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}

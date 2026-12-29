import { formatPoints, localDateOf, systemClock } from '@t2t/engine';
import { Link } from 'react-router';
import { Card } from '../components/card.tsx';
import { useFantasyData } from '../fantasy/fantasy-data.ts';
import { crewRank, liveScore, matchup, myGames, playerOf } from '../fantasy/model.ts';
import { ScoreCard } from '../fantasy/score-card.tsx';
import type { Client } from '../lib/supabase.ts';
import { ordinal } from '../challenges/model.ts';

/** Today's matchup (or bye) and Crew Game rank (Appendix B7 "Home"). Hidden out of season. */
export function HomeMatchup({ client, userId }: { client: Client; userId: string }) {
  const { data } = useFantasyData(client, userId);
  if (!data?.season || !data.players.some((p) => p.id === userId)) return null;
  const now = systemClock.now().toISO() ?? '';
  const today = localDateOf(now, playerOf(data, userId).tz);
  const game = myGames(data, userId).find((g) => g.date === today);
  const bye = data.byes.some((b) => b.date === today && b.playerId === userId);
  if (!game && !bye) return null;
  const rank =
    data.season.crewGameOn && !game?.seriesId ? crewRank(data, userId, today) : undefined;
  return (
    <>
      {game ? (
        <Link to={`/fantasy/game/${game.id}`} aria-label="Today's matchup" className="block">
          <ScoreCard
            data={data}
            view={matchup(data, game, userId, now)}
            now={now}
            caption="Today's game"
          />
        </Link>
      ) : (
        <Card caption="Today" title="Bye today">
          <p>
            You still play the Crew Game. You have{' '}
            {formatPoints(liveScore(data, userId, today).totalHundredths)} points.
          </p>
        </Card>
      )}
      {rank && (
        <Card caption="Crew Game">
          <p>
            {ordinal(rank.rank)} of {rank.of}: on pace for a Crew{' '}
            {rank.result === 'W' ? 'win' : rank.result === 'L' ? 'loss' : 'tie'}
          </p>
        </Card>
      )}
    </>
  );
}

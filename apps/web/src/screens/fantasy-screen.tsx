import { systemClock } from '@t2t/engine';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useMe } from '../auth/session.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { useFantasyData } from '../fantasy/fantasy-data.ts';
import { FantasyTabs, type FantasyTab } from '../fantasy/fantasy-tabs.tsx';
import { GameDetail } from '../fantasy/game-detail.tsx';
import { MatchupTab } from '../fantasy/matchup-tab.tsx';
import { ScheduleTab } from '../fantasy/schedule-tab.tsx';
import { SignupCard } from '../fantasy/signup-card.tsx';
import { StandingsTab } from '../fantasy/standings-tab.tsx';
import { StatsTab } from '../fantasy/stats-tab.tsx';
import { BracketTab } from '../fantasy/bracket-tab.tsx';
import { HistoryTab } from '../fantasy/history-tab.tsx';
import { ReviewsTab } from '../fantasy/reviews-tab.tsx';
import { SettingsGear } from '../fantasy/settings-gear.tsx';
import { Social } from '../fantasy/social.tsx';
import { apiPost } from '../lib/api.ts';

type Me = NonNullable<ReturnType<typeof useMe>>;

/** Keeps "steps to take the lead" and sync ages current. */
function useNow(): string {
  const read = () => systemClock.now().toISO() ?? '';
  const [now, setNow] = useState(read);
  useEffect(() => {
    const timer = setInterval(() => setNow(read()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function FantasyScreen() {
  const me = useMe();
  return (
    <Screen title="Fantasy" action={me && <SettingsGear {...me} />}>
      {me ? <Fantasy {...me} /> : <EmptyState message="Sign in to play." />}
    </Screen>
  );
}

function Fantasy({ client, profile }: Me) {
  const query = useFantasyData(client, profile.id);
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') ?? 'Matchup') as FantasyTab;
  const now = useNow();

  if (query.isError && !query.data) {
    return (
      <EmptyState
        message="Could not load Fantasy."
        actionLabel="Try again"
        onAction={() => void query.refetch()}
      />
    );
  }
  const data = query.data;
  if (!data) return <Skeleton />;
  const post = async (path: string, body: unknown) => {
    await apiPost(client, path, body);
    await query.refetch();
  };

  return (
    <>
      <FantasyTabs value={tab} onChange={(next) => setParams({ tab: next }, { replace: true })} />
      {data.signups.map((signup) => (
        <SignupCard
          key={signup.id}
          signup={signup}
          homeTz={profile.default_tz}
          onJoin={() =>
            post('season/signup', { season_id: signup.id, home_tz: profile.default_tz })
          }
          onLeave={() => post('season/leave', { season_id: signup.id })}
        />
      ))}
      {tab === 'Matchup' ? (
        <MatchupTab data={data} userId={profile.id} now={now} />
      ) : tab === 'Schedule' ? (
        <ScheduleTab data={data} userId={profile.id} now={now} />
      ) : tab === 'Standings' ? (
        <StandingsTab data={data} userId={profile.id} />
      ) : tab === 'Bracket' ? (
        <BracketTab data={data} userId={profile.id} now={now} />
      ) : tab === 'History' ? (
        <HistoryTab client={client} userId={profile.id} />
      ) : tab === 'Reviews' ? (
        <ReviewsTab client={client} data={data} userId={profile.id} now={now} />
      ) : (
        <StatsTab client={client} data={data} userId={profile.id} />
      )}
    </>
  );
}

export function GameScreen() {
  const me = useMe();
  const { id = '' } = useParams();
  return (
    <Screen title="Game">
      {me ? <OneGame {...me} id={id} /> : <EmptyState message="Sign in to play." />}
    </Screen>
  );
}

function OneGame({ client, profile, id }: Me & { id: string }) {
  const own = useQuery({
    queryKey: ['game-season', id],
    queryFn: async () => {
      const { data, error } = await client.from('games').select('season_id').eq('id', id);
      if (error) throw new Error(error.message);
      return data[0]?.season_id ?? '';
    },
  });
  const seasonId = own.data || undefined;
  const season = useFantasyData(client, profile.id, undefined, seasonId);
  const date = season.data?.games.find((g) => g.id === id)?.date;
  const query = useFantasyData(client, profile.id, date, seasonId);
  const now = useNow();
  const data = date ? query.data : season.data;
  if (!data)
    return season.isError ? (
      <EmptyState
        message="Could not load the game."
        actionLabel="Try again"
        onAction={() => void season.refetch()}
      />
    ) : (
      <Skeleton />
    );
  const game = data.games.find((g) => g.id === id);
  if (!game || !data.season) return <EmptyState message="That game was not found." />;
  return (
    <GameDetail
      data={data}
      game={game}
      userId={profile.id}
      now={now}
      social={<Social client={client} data={data} game={game} userId={profile.id} />}
    />
  );
}

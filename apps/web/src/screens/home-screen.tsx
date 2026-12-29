import { systemClock } from '@t2t/engine';
import { useEffect, useState } from 'react';
import { useMe } from '../auth/session.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { HomeExtras } from '../home/home-extras.tsx';
import { HomeMatchup } from '../home/home-matchup.tsx';
import { useHomeData } from '../home/home-data.ts';
import { HomeView } from '../home/home-view.tsx';

export function HomeScreen() {
  const me = useMe();
  return (
    <Screen title="Today">
      {me ? <SignedInHome {...me} /> : <EmptyState message="Sign in to see today." />}
    </Screen>
  );
}

function SignedInHome({ client, profile }: NonNullable<ReturnType<typeof useMe>>) {
  const query = useHomeData(client, profile.id);
  // Keeps "synced 4 min ago" and the local date current.
  const [now, setNow] = useState(() => systemClock.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(systemClock.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  if (query.data) {
    return (
      <>
        {query.isError && (
          <p role="status" className="text-warn text-footnote">
            Showing saved data from{' '}
            {new Date(query.dataUpdatedAt).toLocaleTimeString([], { timeStyle: 'short' })}
          </p>
        )}
        <HomeView
          data={query.data}
          userId={profile.id}
          now={now}
          matchup={<HomeMatchup client={client} userId={profile.id} />}
        >
          <HomeExtras client={client} userId={profile.id} tz={profile.default_tz} />
        </HomeView>
      </>
    );
  }
  if (query.isError) {
    return (
      <EmptyState
        message="Could not load today."
        actionLabel="Try again"
        onAction={() => void query.refetch()}
      />
    );
  }
  return <Skeleton />;
}

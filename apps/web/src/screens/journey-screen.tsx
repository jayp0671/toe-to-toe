import { journeyProgress, localDateOf, systemClock } from '@t2t/engine';
import { lazy, Suspense, useState } from 'react';
import { useMe } from '../auth/session.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { useJourney, useJourneyTotals } from '../journey/journey-data.ts';
import {
  Contributions,
  Milestones,
  ProgressSummary,
  RoutePicker,
} from '../journey/journey-panel.tsx';
import { filterRange, type PeriodLabel } from '../journey/model.ts';
import { apiPost } from '../lib/api.ts';

// The map library is large, so it loads only here.
const RouteMap = lazy(() => import('../journey/route-map.tsx'));

type Me = NonNullable<ReturnType<typeof useMe>>;

export function JourneyScreen() {
  const me = useMe();
  return (
    <Screen title="Journey">
      {me ? <Journey {...me} /> : <EmptyState message="Sign in to see the Journey." />}
    </Screen>
  );
}

function Journey({ client, profile }: Me) {
  const query = useJourney(client, profile.id);
  const today = localDateOf(systemClock.now(), profile.default_tz);
  const [period, setPeriod] = useState<PeriodLabel>('All');
  const [custom, setCustom] = useState({ from: today, to: today });
  const range = filterRange(period, profile.default_tz, systemClock.now(), custom);
  const crew = query.data?.crew;
  const totals = useJourneyTotals(client, crew?.id ?? '', range);

  if (query.isError && !query.data) {
    return (
      <EmptyState
        message="Could not load the Journey."
        actionLabel="Try again"
        onAction={() => void query.refetch()}
      />
    );
  }
  if (!query.data) return <Skeleton />;
  if (!crew) return <EmptyState message="Join a crew to start a Journey." />;
  const { journey } = query.data;
  const commissioner = crew.members.some((m) => m.id === profile.id && m.commissioner);

  return (
    <>
      {journey && (
        <>
          <h2 className="text-headline">{journey.route.name}</h2>
          <div className="h-[45vh] min-h-64">
            <Suspense fallback={<Skeleton />}>
              <RouteMap
                route={journey.route}
                miles={journeyProgress(journey.route, journey.meters).miles}
              />
            </Suspense>
          </div>
          <ProgressSummary journey={journey} />
        </>
      )}
      {(!journey || journey.complete) && (
        <RoutePicker
          commissioner={commissioner}
          onStart={async (route_id) => {
            await apiPost(client, 'journey/start', { crew_id: crew.id, route_id });
            await query.refetch();
          }}
        />
      )}
      <Contributions
        members={crew.members}
        totals={totals.data}
        userId={profile.id}
        period={period}
        onPeriod={setPeriod}
        custom={custom}
        onCustom={setCustom}
      />
      {journey && <Milestones journey={journey} />}
    </>
  );
}

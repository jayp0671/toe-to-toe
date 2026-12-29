import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { useMe } from '../auth/session.tsx';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { CareerCard } from '../history/career-card.tsx';
import { useCrewHistory, type CrewHistory } from '../history/history-data.ts';
import { points } from '../history/labels.ts';
import { RecordBook } from '../history/record-book.tsx';

type Me = NonNullable<ReturnType<typeof useMe>>;

function WithHistory(props: Me & { children: (history: CrewHistory) => ReactNode }) {
  const query = useCrewHistory(props.client, props.profile.id);
  if (query.isError) return <EmptyState message="Could not load history." />;
  if (query.isPending) return <Skeleton />;
  if (!query.data) return <EmptyState message="Join a crew first." />;
  return <>{props.children(query.data)}</>;
}

export function MemberScreen() {
  const me = useMe();
  const { id = '' } = useParams();
  return (
    <Screen title="Player">
      {me ? (
        <WithHistory {...me}>
          {(history) => {
            const versus = history.versus.find(
              (v) => v.user_id === me.profile.id && v.opponent_id === id,
            );
            return (
              <>
                <h2 className="text-headline">{history.name(id)}</h2>
                {id !== me.profile.id && (
                  <Card title="Head to head, you against them">
                    {versus ? (
                      <p>
                        {versus.wins}-{versus.losses}-{versus.ties} · {points(versus.points_for)} to{' '}
                        {points(versus.points_against)}
                      </p>
                    ) : (
                      <p className="text-text-2">You haven’t played each other yet.</p>
                    )}
                  </Card>
                )}
                <CareerCard history={history} userId={id} />
              </>
            );
          }}
        </WithHistory>
      ) : (
        <EmptyState message="Sign in first." />
      )}
    </Screen>
  );
}

export function RecordsScreen() {
  const me = useMe();
  return (
    <Screen title="Records">
      {me ? (
        <WithHistory {...me}>{(history) => <RecordBook history={history} />}</WithHistory>
      ) : (
        <EmptyState message="Sign in first." />
      )}
    </Screen>
  );
}

import { localDateOf, systemClock } from '@t2t/engine';
import { Plus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMe } from '../auth/session.tsx';
import { ChallengeDetail } from '../challenges/challenge-detail.tsx';
import { ChallengeList } from '../challenges/challenge-list.tsx';
import { useChallengeDays, useChallenges } from '../challenges/challenges-data.ts';
import { CreateFlow } from '../challenges/create-flow.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { apiPost } from '../lib/api.ts';

type Me = NonNullable<ReturnType<typeof useMe>>;
type View = 'list' | 'new' | 'one';

export function ChallengesScreen({ view = 'list' }: { view?: View }) {
  const me = useMe();
  return (
    <Screen
      title={view === 'new' ? 'New challenge' : view === 'one' ? 'Challenge' : 'Challenges'}
      action={
        me &&
        view === 'list' && (
          <Link
            to="/challenges/new"
            aria-label="Start a challenge"
            className="flex size-11 items-center justify-center"
          >
            <Plus aria-hidden size={28} />
          </Link>
        )
      }
    >
      {me ? (
        <Challenges {...me} view={view} />
      ) : (
        <EmptyState message="Sign in to see challenges." />
      )}
    </Screen>
  );
}

function Challenges({ client, profile, view }: Me & { view: View }) {
  const query = useChallenges(client, profile.id);
  const navigate = useNavigate();
  const { id = '' } = useParams();
  const days = useChallengeDays(client, id);
  const today = localDateOf(systemClock.now(), profile.default_tz);

  if (query.isError && !query.data) {
    return (
      <EmptyState
        message="Could not load challenges."
        actionLabel="Try again"
        onAction={() => void query.refetch()}
      />
    );
  }
  if (!query.data) return <Skeleton />;
  const { crew, challenges } = query.data;
  if (!crew) return <EmptyState message="Join a crew to start challenges." />;

  if (view === 'new') {
    return (
      <CreateFlow
        crewId={crew.id}
        members={crew.members}
        userId={profile.id}
        today={today}
        onCreate={async (input) => {
          const made = await apiPost<{ challenge_id: string }>(client, 'challenge/create', input);
          await query.refetch();
          await navigate(`/challenges/${made.challenge_id}`, { replace: true });
        }}
      />
    );
  }
  if (view === 'one') {
    const challenge = challenges.find((c) => c.id === id);
    if (!challenge) return <EmptyState message="That challenge was not found." />;
    return (
      <ChallengeDetail
        challenge={challenge}
        members={crew.members}
        days={days.data ?? []}
        userId={profile.id}
        today={today}
        onRespond={(accept) =>
          void apiPost(client, 'challenge/respond', { challenge_id: id, accept }).finally(
            () => void query.refetch(),
          )
        }
      />
    );
  }
  return (
    <ChallengeList
      challenges={challenges}
      userId={profile.id}
      today={today}
      onStart={() => void navigate('/challenges/new')}
    />
  );
}

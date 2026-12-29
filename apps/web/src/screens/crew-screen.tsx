import { useMe } from '../auth/session.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { CreateCrewForm } from '../crew/create-crew-form.tsx';
import { CrewCard } from '../crew/crew-card.tsx';
import { useCrews } from '../crew/crew-data.ts';
import { JoinCrewForm } from '../crew/join-crew-form.tsx';
import { apiPost } from '../lib/api.ts';

export function CrewScreen() {
  const me = useMe();
  if (!me) {
    return (
      <Screen title="Crew">
        <EmptyState message="Sign in to see your crew." />
      </Screen>
    );
  }
  return <SignedInCrew {...me} />;
}

function SignedInCrew({ client, profile }: NonNullable<ReturnType<typeof useMe>>) {
  const crews = useCrews(client, profile.id);
  const reload = () => crews.refetch();
  return (
    <Screen title="Crew">
      {crews.isPending && <Skeleton />}
      {crews.isError && (
        <EmptyState message="Could not load your crew." actionLabel="Try again" onAction={reload} />
      )}
      {crews.data?.map((crew) => (
        <CrewCard
          key={crew.id}
          crew={crew}
          userId={profile.id}
          onLeave={async (crew_id) => {
            await apiPost(client, 'crew/leave', { crew_id });
            await reload();
          }}
        />
      ))}
      {crews.data?.length === 0 && (
        <>
          <p className="text-text-2">Join your friends with their code, or start a crew.</p>
          <JoinCrewForm client={client} onJoined={reload} />
          <CreateCrewForm client={client} onCreated={reload} />
        </>
      )}
    </Screen>
  );
}

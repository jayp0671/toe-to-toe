import { useMe } from '../auth/session.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { SyncSetup } from '../onboarding/sync-setup.tsx';

/** Settings → Sync health: reopen sync setup at any time. */
export function SyncSetupScreen() {
  const me = useMe();
  return (
    <Screen title="Sync setup">
      {me ? (
        <SyncSetup client={me.client} userId={me.profile.id} />
      ) : (
        <EmptyState message="Sign in to set up syncing." />
      )}
    </Screen>
  );
}

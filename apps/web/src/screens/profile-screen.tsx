import { Link } from 'react-router';
import { useMe } from '../auth/session.tsx';
import { Button } from '../components/button.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { ProfileForm } from '../profile/profile-form.tsx';

export function ProfileScreen() {
  const me = useMe();
  if (!me) {
    return (
      <Screen title="Profile">
        <EmptyState message="Sign in to see your profile." />
      </Screen>
    );
  }
  return (
    <Screen title="Profile">
      <ProfileForm
        client={me.client}
        id={me.profile.id}
        email={me.email}
        profile={me.profile}
        onSaved={me.reload}
      />
      <Link to="/sync-setup" className="text-accent-text flex min-h-11 items-center underline">
        Sync setup
      </Link>
      <Button variant="secondary" onClick={() => void me.client.auth.signOut()}>
        Sign out
      </Button>
    </Screen>
  );
}

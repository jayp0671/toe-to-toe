import { useState } from 'react';
import { Link } from 'react-router';
import { useMe } from '../auth/session.tsx';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { SegmentedControl } from '../components/segmented-control.tsx';
import { apiPost } from '../lib/api.ts';
import { ProfileForm } from '../profile/profile-form.tsx';
import { DeleteAccount } from '../settings/delete-account.tsx';
import { NotificationSettings } from '../settings/notification-settings.tsx';
import { SyncHealth } from '../settings/sync-health.tsx';
import { applyTheme, savedTheme, THEMES } from '../settings/theme.ts';

export function ProfileScreen() {
  const me = useMe();
  const [theme, setTheme] = useState(savedTheme);
  if (!me) {
    return (
      <Screen title="Profile">
        <EmptyState message="Sign in to see your profile." />
      </Screen>
    );
  }
  return (
    <Screen title="Profile">
      <Card title="Career">
        <p className="text-text-2">Stats appear after your first season.</p>
      </Card>
      <Card title="You and your home zone">
        <ProfileForm
          client={me.client}
          id={me.profile.id}
          email={me.email}
          profile={me.profile}
          onSaved={me.reload}
        />
      </Card>
      <SyncHealth client={me.client} userId={me.profile.id} />
      <NotificationSettings client={me.client} />
      <Card title="Appearance">
        <SegmentedControl
          label="Appearance"
          options={THEMES}
          value={theme}
          onChange={(next) => {
            applyTheme(next);
            setTheme(next);
          }}
        />
      </Card>
      <Link to="/privacy" className="text-accent-text flex min-h-11 items-center underline">
        Privacy
      </Link>
      <Button variant="secondary" onClick={() => void me.client.auth.signOut()}>
        Sign out
      </Button>
      <DeleteAccount
        onDelete={async () => {
          await apiPost(me.client, 'account/delete', { confirm: 'DELETE' });
          localStorage.clear();
          await me.client.auth.signOut({ scope: 'local' });
          window.location.assign('/');
        }}
      />
    </Screen>
  );
}

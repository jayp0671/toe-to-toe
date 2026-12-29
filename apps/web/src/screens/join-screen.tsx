import { useNavigate, useParams } from 'react-router';
import { useMe } from '../auth/session.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { JoinCrewForm } from '../crew/join-crew-form.tsx';

/** /join/<code>, the invite link. Sign-in and profile setup happen first (AuthGate). */
export function JoinScreen() {
  const me = useMe();
  const { code = '' } = useParams();
  const navigate = useNavigate();
  return (
    <Screen title="Join crew">
      {me ? (
        <JoinCrewForm client={me.client} initialCode={code} onJoined={() => navigate('/crew')} />
      ) : (
        <EmptyState message="Sign in to join a crew." />
      )}
    </Screen>
  );
}

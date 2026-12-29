import type { ReactNode } from 'react';
import { Route, Routes } from 'react-router';
import { AppLayout } from './components/app-layout.tsx';
import { DebugPage } from './debug/DebugPage.tsx';
import { ChallengesScreen } from './screens/challenges-screen.tsx';
import { ComponentsScreen } from './screens/components-screen.tsx';
import { AdminScreen } from './screens/admin-screen.tsx';
import { CommissionerScreen } from './screens/commissioner-screen.tsx';
import { CrewScreen } from './screens/crew-screen.tsx';
import { FantasyScreen, GameScreen } from './screens/fantasy-screen.tsx';
import { JourneyScreen } from './screens/journey-screen.tsx';
import { JoinScreen } from './screens/join-screen.tsx';
import { MemberScreen, RecordsScreen } from './screens/history-screens.tsx';
import { PrivacyScreen } from './screens/privacy-screen.tsx';
import { SyncSetupScreen } from './screens/sync-setup-screen.tsx';
import { HomeScreen } from './screens/home-screen.tsx';
import { ProfileScreen } from './screens/profile-screen.tsx';

type GateType = (props: { children: ReactNode }) => ReactNode;

const Open: GateType = ({ children }) => children;

/** `Gate` is AuthGate in the app; tests leave it open. */
export function AppRoutes({ Gate = Open }: { Gate?: GateType }) {
  return (
    <Routes>
      <Route
        element={
          <Gate>
            <AppLayout />
          </Gate>
        }
      >
        <Route index element={<HomeScreen />} />
        <Route path="fantasy" element={<FantasyScreen />} />
        <Route path="fantasy/game/:id" element={<GameScreen />} />
        <Route path="fantasy/settings" element={<CommissionerScreen />} />
        <Route path="challenges" element={<ChallengesScreen />} />
        <Route path="challenges/new" element={<ChallengesScreen view="new" />} />
        <Route path="challenges/:id" element={<ChallengesScreen view="one" />} />
        <Route path="journey" element={<JourneyScreen />} />
        <Route path="crew" element={<CrewScreen />} />
        <Route path="crew/member/:id" element={<MemberScreen />} />
        <Route path="crew/records" element={<RecordsScreen />} />
        <Route path="admin" element={<AdminScreen />} />
        <Route path="sync-setup" element={<SyncSetupScreen />} />
        <Route path="join/:code" element={<JoinScreen />} />
        <Route path="profile" element={<ProfileScreen />} />
      </Route>
      <Route element={<AppLayout />}>
        <Route path="dev/components" element={<ComponentsScreen />} />
      </Route>
      <Route path="privacy" element={<PrivacyScreen />} />
      <Route path="debug" element={<DebugPage />} />
    </Routes>
  );
}

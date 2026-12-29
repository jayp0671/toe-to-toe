import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes } from 'react-router';
import { AppLayout } from './components/app-layout.tsx';
import { CrewScreen } from './screens/crew-screen.tsx';
import { JoinScreen } from './screens/join-screen.tsx';
import { PrivacyScreen } from './screens/privacy-screen.tsx';
import { SyncSetupScreen } from './screens/sync-setup-screen.tsx';
import { HomeScreen } from './screens/home-screen.tsx';
import { ProfileScreen } from './screens/profile-screen.tsx';

// The tabs beyond Home load on demand, so Home starts fast (PLAN: interactive under 2 s).
const debugPage = () => import('./debug/DebugPage.tsx');
const DebugPage = lazy(() => debugPage().then((m) => ({ default: m.DebugPage })));
const challengesScreen = () => import('./screens/challenges-screen.tsx');
const ChallengesScreen = lazy(() =>
  challengesScreen().then((m) => ({ default: m.ChallengesScreen })),
);
const componentsScreen = () => import('./screens/components-screen.tsx');
const ComponentsScreen = lazy(() =>
  componentsScreen().then((m) => ({ default: m.ComponentsScreen })),
);
const adminScreen = () => import('./screens/admin-screen.tsx');
const AdminScreen = lazy(() => adminScreen().then((m) => ({ default: m.AdminScreen })));
const commissionerScreen = () => import('./screens/commissioner-screen.tsx');
const CommissionerScreen = lazy(() =>
  commissionerScreen().then((m) => ({ default: m.CommissionerScreen })),
);
const fantasyScreen = () => import('./screens/fantasy-screen.tsx');
const FantasyScreen = lazy(() => fantasyScreen().then((m) => ({ default: m.FantasyScreen })));
const GameScreen = lazy(() => fantasyScreen().then((m) => ({ default: m.GameScreen })));
const journeyScreen = () => import('./screens/journey-screen.tsx');
const JourneyScreen = lazy(() => journeyScreen().then((m) => ({ default: m.JourneyScreen })));
const historyScreens = () => import('./screens/history-screens.tsx');
const MemberScreen = lazy(() => historyScreens().then((m) => ({ default: m.MemberScreen })));
const RecordsScreen = lazy(() => historyScreens().then((m) => ({ default: m.RecordsScreen })));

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
      <Route
        path="debug"
        element={
          <Suspense>
            <DebugPage />
          </Suspense>
        }
      />
    </Routes>
  );
}

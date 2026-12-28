import { Route, Routes } from 'react-router';
import { AppLayout } from './components/app-layout.tsx';
import { DebugPage } from './debug/DebugPage.tsx';
import { ComponentsScreen } from './screens/components-screen.tsx';
import { PlaceholderScreen } from './screens/placeholder-screen.tsx';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<PlaceholderScreen title="Home" />} />
        <Route path="fantasy" element={<PlaceholderScreen title="Fantasy" />} />
        <Route path="challenges" element={<PlaceholderScreen title="Challenges" />} />
        <Route path="journey" element={<PlaceholderScreen title="Journey" />} />
        <Route path="crew" element={<PlaceholderScreen title="Crew" />} />
        <Route path="profile" element={<PlaceholderScreen title="Profile" />} />
        <Route path="dev/components" element={<ComponentsScreen />} />
      </Route>
      <Route path="debug" element={<DebugPage />} />
    </Routes>
  );
}

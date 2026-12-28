import { Outlet } from 'react-router';
import { OfflineBanner } from './offline-banner.tsx';
import { TabBar } from './tab-bar.tsx';

export function AppLayout() {
  return (
    <div className="pt-safe px-safe mx-auto min-h-dvh max-w-[480px] pb-[calc(49px+env(safe-area-inset-bottom))]">
      <OfflineBanner />
      <Outlet />
      <TabBar />
    </div>
  );
}

import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router';
import { ErrorBoundary } from './error-boundary.tsx';
import { Skeleton } from './skeleton.tsx';
import { OfflineBanner } from './offline-banner.tsx';
import { PullToRefresh } from './pull-to-refresh.tsx';
import { TabBar } from './tab-bar.tsx';

export function AppLayout() {
  // A new screen starts with a fresh boundary.
  const { pathname } = useLocation();
  return (
    <div className="pt-safe px-safe mx-auto min-h-dvh max-w-[480px] pb-[calc(49px+env(safe-area-inset-bottom))]">
      <OfflineBanner />
      <ErrorBoundary key={pathname}>
        <Suspense fallback={<Skeleton />}>
          <Outlet />
        </Suspense>
      </ErrorBoundary>
      <PullToRefresh />
      <TabBar />
    </div>
  );
}

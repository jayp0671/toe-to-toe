import { Component, type ReactNode } from 'react';
import { EmptyState } from './empty-state.tsx';

/**
 * Catches a crashed screen, or a screen whose code could not load (offline, or an old build after a
 * deploy), so the app never goes blank.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="px-4 py-8">
        <EmptyState
          message="Something went wrong."
          actionLabel="Reload"
          onAction={() => window.location.reload()}
        />
      </main>
    );
  }
}

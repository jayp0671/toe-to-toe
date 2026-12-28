import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';

export function PlaceholderScreen({ title }: { title: string }) {
  return (
    <Screen title={title}>
      <EmptyState message={`${title} is coming soon.`} />
    </Screen>
  );
}

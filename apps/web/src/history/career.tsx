import { Skeleton } from '../components/skeleton.tsx';
import type { Client } from '../lib/supabase.ts';
import { CareerCard } from './career-card.tsx';
import { useCrewHistory } from './history-data.ts';

/** Your own career, on Profile. */
export function Career({ client, userId }: { client: Client; userId: string }) {
  const query = useCrewHistory(client, userId);
  if (query.isPending) return <Skeleton />;
  if (!query.data) return null;
  return <CareerCard history={query.data} userId={userId} />;
}

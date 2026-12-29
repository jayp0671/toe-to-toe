import { systemClock } from '@t2t/engine';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Card } from '../components/card.tsx';
import { syncChipState } from '../components/sync-chip.tsx';
import type { Client } from '../lib/supabase.ts';

export function SyncHealth({ client, userId }: { client: Client; userId: string }) {
  const { data } = useQuery({
    queryKey: ['sync-health', userId],
    queryFn: async () => {
      const [status, day] = await Promise.all([
        client.rpc('my_sync_status'),
        client
          .from('daily_stats')
          .select('sources')
          .eq('user_id', userId)
          .order('local_date', { ascending: false })
          .limit(1),
      ]);
      if (status.error) throw new Error(status.error.message);
      if (day.error) throw new Error(day.error.message);
      return {
        last: status.data[0]?.last_sync_at ?? null,
        sources: day.data[0]?.sources ?? [],
      };
    },
  });
  return (
    <Card title="Sync health">
      <p>{data ? syncChipState(data.last, systemClock.now().toISO()).label : '…'}</p>
      <p className="text-footnote text-text-2">
        Sources: {data?.sources.length ? data.sources.join(', ') : 'none yet'}
      </p>
      <Link to="/sync-setup" className="text-accent-text flex min-h-11 items-center underline">
        Sync setup and new key
      </Link>
    </Card>
  );
}

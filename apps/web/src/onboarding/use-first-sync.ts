import { useQuery } from '@tanstack/react-query';
import type { Client } from '../lib/supabase.ts';

/** Today's synced step count, or null before the first sync. Polls until it arrives. */
export function useTodaySteps(client: Client, userId: string) {
  return useQuery({
    queryKey: ['today-steps', userId],
    queryFn: async () => {
      const status = await client.rpc('my_sync_status');
      if (status.error) throw new Error(status.error.message);
      const me = status.data[0];
      if (!me?.last_sync_at) return null;
      const day = await client
        .from('daily_stats')
        .select('steps')
        .eq('user_id', userId)
        .eq('local_date', me.today)
        .maybeSingle();
      if (day.error) throw new Error(day.error.message);
      return day.data?.steps ?? 0;
    },
    refetchInterval: 3000,
  });
}

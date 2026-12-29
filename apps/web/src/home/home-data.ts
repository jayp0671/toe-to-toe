import { systemClock, type ModifierId, type StepDay } from '@t2t/engine';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { Client } from '../lib/supabase.ts';

export interface HomePlayer {
  id: string;
  name: string;
  tz: string;
  avatar_url: string | null;
  color: number;
}

export interface HomeData {
  players: HomePlayer[];
  days: StepDay[];
  lastSyncedAt: string | null;
  /** Revealed modifiers only; the database hides the rest. */
  modifiers?: { date: string; type: ModifierId }[];
}

const CACHE = 't2t.home.';

async function load(client: Client, userId: string): Promise<HomeData> {
  const mine = await client
    .from('crew_members')
    .select('crew_id')
    .eq('user_id', userId)
    .eq('status', 'active');
  if (mine.error) throw new Error(mine.error.message);
  const crewId = mine.data[0]?.crew_id;
  const fields = 'id, display_name, default_tz, avatar_url';
  const rows = crewId
    ? await client
        .from('crew_members')
        .select(`color, users(${fields})`)
        .eq('crew_id', crewId)
        .eq('status', 'active')
    : await client.from('users').select(fields).eq('id', userId);
  if (rows.error) throw new Error(rows.error.message);
  const players = rows.data.map((row) => {
    const user = 'users' in row ? row.users : row;
    return {
      id: user.id,
      name: user.display_name,
      tz: user.default_tz,
      avatar_url: user.avatar_url,
      color: 'color' in row ? row.color : 0,
    };
  });

  // Far enough back for "this month" in every zone.
  const since = systemClock.now().minus({ days: 33 }).toISODate();
  const days = await client
    .from('daily_stats')
    .select('user_id, local_date, steps, status')
    .in(
      'user_id',
      players.map((p) => p.id),
    )
    .gte('local_date', since);
  if (days.error) throw new Error(days.error.message);
  const status = await client.rpc('my_sync_status');
  if (status.error) throw new Error(status.error.message);
  const modifiers = await client
    .from('revealed_modifiers')
    .select('date, type')
    .gte('date', systemClock.now().minus({ days: 1 }).toISODate());
  if (modifiers.error) throw new Error(modifiers.error.message);
  return {
    players,
    modifiers: modifiers.data.map((m) => ({
      date: m.date as string,
      type: m.type as ModifierId,
    })),
    // A voided day counts as no steps (§5.10).
    days: days.data.map((d) => ({
      user_id: d.user_id,
      local_date: d.local_date,
      steps: d.status === 'voided' ? 0 : d.steps,
    })),
    lastSyncedAt: status.data[0]?.last_sync_at ?? null,
  };
}

function cached(userId: string): { data: HomeData; at: number } | undefined {
  try {
    return JSON.parse(localStorage.getItem(CACHE + userId) ?? '') as { data: HomeData; at: number };
  } catch {
    return undefined;
  }
}

/** The Home tab's data: cached for offline, and reloaded on every change to the crew's days. */
export function useHomeData(client: Client, userId: string) {
  const queries = useQueryClient();
  const query = useQuery({
    queryKey: ['home', userId],
    queryFn: async () => {
      const data = await load(client, userId);
      const at = systemClock.now().toMillis();
      localStorage.setItem(CACHE + userId, JSON.stringify({ data, at }));
      return data;
    },
    initialData: () => cached(userId)?.data,
    initialDataUpdatedAt: () => cached(userId)?.at,
  });

  useEffect(() => {
    const channel = client
      .channel('home-daily-stats')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_stats' }, () => {
        void queries.invalidateQueries({ queryKey: ['home', userId] });
      })
      .subscribe();
    return () => void client.removeChannel(channel);
  }, [client, queries, userId]);

  return query;
}

import { localDateOf, systemClock } from '@t2t/engine';
import { useQuery } from '@tanstack/react-query';
import type { Client } from '../lib/supabase.ts';

export interface Member {
  id: string;
  name: string;
  avatar_url: string | null;
  color: number;
  commissioner: boolean;
  last_sync_at: string | null;
  /** Today in their home zone. */
  steps: number;
  /** Head-to-head W-L-T this season, or null when none is being played. */
  record: string | null;
}

export interface Crew {
  id: string;
  name: string;
  invite_code: string;
  members: Member[];
}

/** The caller's crews with their active members, read through row-level security. */
export async function loadCrews(client: Client, userId: string): Promise<Crew[]> {
  const rows = await client
    .from('crew_members')
    .select('crews(id, name, invite_code)')
    .eq('user_id', userId)
    .eq('status', 'active');
  if (rows.error) throw new Error(rows.error.message);
  return Promise.all(
    rows.data.map(async ({ crews: crew }) => {
      const [members, synced] = await Promise.all([
        client
          .from('crew_members')
          .select('role, color, joined_at, users(id, display_name, avatar_url, default_tz)')
          .eq('crew_id', crew.id)
          .eq('status', 'active')
          .order('joined_at'),
        client.rpc('crew_last_synced', { p_crew_id: crew.id }),
      ]);
      if (members.error) throw new Error(members.error.message);
      if (synced.error) throw new Error(synced.error.message);
      const lastSync = new Map(synced.data.map((r) => [r.user_id, r.last_sync_at]));
      const now = systemClock.now();
      const today = new Map(
        members.data.map((m) => [m.users.id, localDateOf(now, m.users.default_tz)]),
      );
      const [days, season] = await Promise.all([
        client
          .from('daily_stats')
          .select('user_id, local_date, steps')
          .in('user_id', [...today.keys()])
          .in('local_date', [...new Set(today.values())]),
        client
          .from('seasons')
          .select('id')
          .eq('crew_id', crew.id)
          .in('status', ['live', 'rest', 'playoffs'])
          .order('month', { ascending: false })
          .limit(1),
      ]);
      if (days.error) throw new Error(days.error.message);
      if (season.error) throw new Error(season.error.message);
      const seasonId = season.data[0]?.id;
      const games = seasonId
        ? await client
            .from('games')
            .select('player_a, player_b, winner')
            .eq('season_id', seasonId)
            .eq('phase', 'regular')
            .eq('status', 'final')
        : null;
      if (games?.error) throw new Error(games.error.message);
      const record = (id: string) => {
        if (!games) return null;
        const own = games.data.filter((g) => g.player_a === id || g.player_b === id);
        const won = own.filter((g) => g.winner === id).length;
        const tied = own.filter((g) => g.winner === null).length;
        return `${won}-${own.length - won - tied}${tied ? `-${tied}` : ''}`;
      };
      return {
        ...crew,
        members: members.data.map((m) => ({
          id: m.users.id,
          name: m.users.display_name,
          avatar_url: m.users.avatar_url,
          color: m.color,
          commissioner: m.role === 'commissioner',
          last_sync_at: lastSync.get(m.users.id) ?? null,
          steps:
            days.data.find(
              (d) => d.user_id === m.users.id && d.local_date === today.get(m.users.id),
            )?.steps ?? 0,
          record: record(m.users.id),
        })),
      };
    }),
  );
}

export const useCrews = (client: Client, userId: string) =>
  useQuery({ queryKey: ['crews', userId], queryFn: () => loadCrews(client, userId) });

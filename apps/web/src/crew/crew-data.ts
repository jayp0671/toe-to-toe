import { useQuery } from '@tanstack/react-query';
import type { Client } from '../lib/supabase.ts';

export interface Member {
  id: string;
  name: string;
  avatar_url: string | null;
  color: number;
  commissioner: boolean;
  last_sync_at: string | null;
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
          .select('role, color, joined_at, users(id, display_name, avatar_url)')
          .eq('crew_id', crew.id)
          .eq('status', 'active')
          .order('joined_at'),
        client.rpc('crew_last_synced', { p_crew_id: crew.id }),
      ]);
      if (members.error) throw new Error(members.error.message);
      if (synced.error) throw new Error(synced.error.message);
      const lastSync = new Map(synced.data.map((r) => [r.user_id, r.last_sync_at]));
      return {
        ...crew,
        members: members.data.map((m) => ({
          id: m.users.id,
          name: m.users.display_name,
          avatar_url: m.users.avatar_url,
          color: m.color,
          commissioner: m.role === 'commissioner',
          last_sync_at: lastSync.get(m.users.id) ?? null,
        })),
      };
    }),
  );
}

export const useCrews = (client: Client, userId: string) =>
  useQuery({ queryKey: ['crews', userId], queryFn: () => loadCrews(client, userId) });

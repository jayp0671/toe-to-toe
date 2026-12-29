import { useQuery } from '@tanstack/react-query';
import type { Client } from '../lib/supabase.ts';

function ok<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

async function load(client: Client, userId: string) {
  const mine = ok(
    await client
      .from('crew_members')
      .select('crew_id')
      .eq('user_id', userId)
      .eq('status', 'active'),
  );
  const crewId = mine[0]?.crew_id;
  if (!crewId) return null;
  const [careers, versus, records, trophies, members] = await Promise.all([
    client.from('career_stats').select('*').eq('crew_id', crewId).then(ok),
    client.from('head_to_head').select('*').eq('crew_id', crewId).then(ok),
    client.from('record_book').select('*').eq('crew_id', crewId).then(ok),
    client.from('trophies').select('*').eq('crew_id', crewId).order('date').then(ok),
    client.from('crew_members').select('users(id, display_name)').eq('crew_id', crewId).then(ok),
  ]);
  const names = new Map(members.map((m) => [m.users.id, m.users.display_name]));
  return {
    careers,
    versus,
    records,
    trophies,
    name: (id: string | null) => (id && names.get(id)) || 'Former player',
  };
}

export type CrewHistory = NonNullable<Awaited<ReturnType<typeof load>>>;

export const useCrewHistory = (client: Client, userId: string) =>
  useQuery({ queryKey: ['crew-history', userId], queryFn: () => load(client, userId) });

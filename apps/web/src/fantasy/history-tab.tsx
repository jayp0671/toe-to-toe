import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import type { Client } from '../lib/supabase.ts';
import { auditLabel } from './audit-log.ts';
import { SeasonArchive } from './season-archive.tsx';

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
  if (!crewId) return { seasons: [], names: new Map<string, string>() };
  const [seasons, members] = await Promise.all([
    client
      .from('seasons')
      .select('id, month, status')
      .eq('crew_id', crewId)
      .neq('status', 'signup')
      .order('month', { ascending: false })
      .then(ok),
    client.from('crew_members').select('users(id, display_name)').eq('crew_id', crewId).then(ok),
  ]);
  return { seasons, names: new Map(members.map((m) => [m.users.id, m.users.display_name])) };
}

const month = (iso: string) =>
  DateTime.fromISO(iso, { zone: 'utc' }).toFormat('LLLL yyyy', { locale: 'en-US' });

export function HistoryTab({ client, userId }: { client: Client; userId: string }) {
  const query = useQuery({ queryKey: ['history', userId], queryFn: () => load(client, userId) });
  const [picked, setPicked] = useState<string>();
  if (query.isError) return <EmptyState message="Could not load history." />;
  if (!query.data) return <Skeleton />;
  const { seasons, names } = query.data;
  const season = seasons.find((s) => s.id === picked) ?? seasons[0];
  if (!season) return <EmptyState message="No seasons yet." />;
  return (
    <>
      <label className="flex min-h-11 items-center gap-3">
        Season
        <select
          value={season.id}
          onChange={(event) => setPicked(event.target.value)}
          className="rounded-chip bg-surface-2 min-h-11 flex-1 px-2"
        >
          {seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {month(s.month)}
              {s.status === 'cancelled' ? ' (Cancelled)' : ''}
            </option>
          ))}
        </select>
      </label>
      <SeasonArchive key={season.id} client={client} userId={userId} seasonId={season.id} />
      <AuditLog client={client} seasonId={season.id} names={names} />
    </>
  );
}

function AuditLog(props: { client: Client; seasonId: string; names: Map<string, string> }) {
  const query = useQuery({
    queryKey: ['audit', props.seasonId],
    queryFn: async () =>
      ok(
        await props.client
          .from('season_audit_log')
          .select('id, actor, action, at')
          .eq('season_id', props.seasonId)
          .order('at', { ascending: false })
          .limit(100),
      ),
  });
  if (!query.data) return <Skeleton />;
  return (
    <Card title="Audit log">
      <ul aria-label="Audit log" className="text-footnote flex flex-col gap-2">
        {query.data.map((entry) => (
          <li key={entry.id ?? entry.at} className="flex justify-between gap-3">
            <span>
              {auditLabel(entry.action ?? '')}
              {entry.actor && ` · ${props.names.get(entry.actor) ?? 'Former player'}`}
            </span>
            <span className="text-text-2 shrink-0">
              {DateTime.fromISO(entry.at ?? '').toFormat('LLL d', { locale: 'en-US' })}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

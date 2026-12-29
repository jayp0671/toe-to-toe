import { systemClock } from '@t2t/engine';
import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { useMe } from '../auth/session.tsx';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { syncChipState } from '../components/sync-chip.tsx';
import type { Client } from '../lib/supabase.ts';

export interface Overview {
  players: {
    id: string;
    name: string;
    last_sync_at: string | null;
    today_steps: number | null;
    sources: string[];
  }[];
  cron: { job: string; status: string; started_at: string | null; message: string | null }[];
  invariants: {
    run_date: string;
    ok: boolean;
    seasons_checked: number;
    problems: string[];
  }[];
  open_reviews: number;
  push_failures: number | null;
  db_size_bytes: number;
}

const when = (iso: string | null) =>
  iso ? DateTime.fromISO(iso).toFormat('LLL d, h:mm a', { locale: 'en-US' }) : '–';

export function AdminScreen() {
  const me = useMe();
  return (
    <Screen title="Admin">
      {me ? <Admin client={me.client} /> : <EmptyState message="Sign in first." />}
    </Screen>
  );
}

function Admin({ client }: { client: Client }) {
  const query = useQuery({
    queryKey: ['admin'],
    queryFn: async () => {
      const { data, error } = await client.rpc('admin_overview');
      if (error) throw new Error(error.message);
      return data as unknown as Overview | null;
    },
  });
  if (query.isError) return <EmptyState message="Could not load the admin page." />;
  if (query.isPending) return <Skeleton />;
  if (!query.data) return <EmptyState message="This page is for the app admin." />;
  return <AdminView data={query.data} staging={!window.location.hostname.startsWith('toe-')} />;
}

export function AdminView({ data, staging }: { data: Overview; staging: boolean }) {
  const now = systemClock.now().toISO();
  return (
    <>
      {staging && (
        <p className="bg-warn text-on-accent rounded-card p-2 text-center font-semibold">STAGING</p>
      )}
      <Card title="Sync">
        <ul aria-label="Sync" className="text-footnote flex flex-col gap-2">
          {data.players.map((p) => (
            <li key={p.id}>
              <span className="text-body block">{p.name}</span>
              {syncChipState(p.last_sync_at, now).label} · {p.today_steps ?? 0} steps today
              {p.sources.length > 0 && ` · ${p.sources.join(', ')}`}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Invariant runs">
        {data.invariants.length === 0 && <p className="text-text-2">No runs yet.</p>}
        <ul aria-label="Invariant runs" className="text-footnote flex flex-col gap-2">
          {data.invariants.map((run) => (
            <li key={run.run_date}>
              <span className={run.ok ? 'text-win' : 'text-loss'}>
                {run.run_date}: {run.ok ? 'all pass' : `${run.problems.length} failed`}
              </span>{' '}
              ({run.seasons_checked} seasons)
              {run.problems.slice(0, 5).map((problem) => (
                <span key={problem} className="block break-all">
                  {problem}
                </span>
              ))}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Health">
        <dl className="grid grid-cols-2 gap-1">
          <dt>Database</dt>
          <dd className="text-right">{Math.ceil(data.db_size_bytes / 1_048_576)} of 500 MB</dd>
          <dt>Open reviews</dt>
          <dd className="text-right">{data.open_reviews}</dd>
          <dt>Push failures</dt>
          <dd className="text-right">{data.push_failures ?? 'Push not built'}</dd>
        </dl>
      </Card>
      <Card title="Cron history">
        {data.cron.length === 0 && <p className="text-text-2">No cron runs yet.</p>}
        <ul aria-label="Cron history" className="text-footnote flex flex-col gap-1">
          {data.cron.map((c, i) => (
            <li key={i}>
              {when(c.started_at)} · {c.job} · {c.status}
              {c.status === 'failed' && <span className="block break-all">{c.message}</span>}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

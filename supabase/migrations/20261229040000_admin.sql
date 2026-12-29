-- P3.5: nightly invariant results and the admin page (docs/PLAN.md Appendix A3 layer 10, D3).

-- Admins live in their own table with no client access, so nobody can flag themselves. Add one in
-- the SQL editor: insert into public.app_admins values ('<user id>');
create table public.app_admins (
  user_id uuid primary key references public.users (id) on delete cascade
);

create table public.invariant_runs (
  -- One row per day; a second run the same day replaces it.
  run_date date primary key,
  ran_at timestamptz not null,
  ok boolean not null,
  seasons_checked integer not null,
  problems jsonb not null default '[]'
);

revoke all on table public.app_admins, public.invariant_runs from anon, authenticated;
alter table public.app_admins enable row level security;
alter table public.invariant_runs enable row level security;

create function public.record_invariant_run(p_seasons integer, p_problems jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.invariant_runs as r (run_date, ran_at, ok, seasons_checked, problems)
  values ((public.app_now() at time zone 'UTC')::date, public.app_now(),
    jsonb_array_length(p_problems) = 0, p_seasons, p_problems)
  on conflict (run_date) do update set ran_at = excluded.ran_at, ok = excluded.ok,
    seasons_checked = excluded.seasons_checked, problems = excluded.problems;
$$;

-- Everything the admin page shows, or null for anyone who is not an admin.
create function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())) then
    return null;
  end if;
  return jsonb_build_object(
    'players', (select coalesce(jsonb_agg(to_jsonb(p) order by p.name), '[]') from (
      select u.id, u.display_name as name,
        (select max(l.synced_at) from public.sync_log l where l.user_id = u.id) as last_sync_at,
        d.steps as today_steps, coalesce(d.sources, '[]') as sources
      from public.users u
      left join lateral (
        select x.steps, to_jsonb(x.sources) as sources from public.daily_stats x
        where x.user_id = u.id
          and x.local_date = (public.app_now() at time zone x.home_tz)::date
      ) d on true) p),
    'cron', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from (
      select j.jobname as job, r.status, r.start_time as started_at, r.return_message as message
      from cron.job_run_details r join cron.job j using (jobid)
      order by r.start_time desc limit 20) c),
    'invariants', (select coalesce(jsonb_agg(to_jsonb(i)), '[]') from (
      select * from public.invariant_runs order by run_date desc limit 10) i),
    'open_reviews', (select count(*) from public.daily_stats where status = 'review'),
    -- Push arrives in Phase 4.
    'push_failures', null,
    'db_size_bytes', pg_database_size(current_database())
  );
end;
$$;

revoke all on function public.record_invariant_run(integer, jsonb), public.admin_overview()
from public, anon, authenticated;
grant execute on function public.record_invariant_run(integer, jsonb) to service_role;
grant execute on function public.admin_overview() to authenticated;

-- Nightly, after every zone's noon lock is past for the previous day.
select cron.schedule('jobs-invariants', '23 9 * * *', $$select private.call_job('jobs-invariants')$$);

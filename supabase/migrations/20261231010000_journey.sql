-- P5.3: the Group Journey (docs/PLAN.md §7.3). Written only by /api and jobs-tick.

create table public.journeys (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews (id) on delete cascade,
  route_id text not null,
  started_on date not null,
  completed_on date,
  created_at timestamptz not null default public.app_now()
);
create index journeys_crew_id_idx on public.journeys (crew_id);
-- One route at a time.
create unique index journeys_one_active on public.journeys (crew_id) where completed_on is null;

-- The locked days that moved the marker. A ledger, so leaving the crew or deleting an account never
-- takes miles back (no foreign key to users).
create table public.journey_days (
  journey_id uuid not null references public.journeys (id) on delete cascade,
  user_id uuid not null,
  date date not null,
  distance_m integer not null check (distance_m >= 0),
  primary key (journey_id, user_id, date)
);

create table public.journey_milestones (
  journey_id uuid not null references public.journeys (id) on delete cascade,
  mile integer not null,
  city text not null,
  passed_at timestamptz not null default public.app_now(),
  primary key (journey_id, mile)
);

revoke all on table public.journeys, public.journey_days, public.journey_milestones
  from anon, authenticated;
alter table public.journeys enable row level security;
alter table public.journey_days enable row level security;
alter table public.journey_milestones enable row level security;
grant select on public.journeys, public.journey_days, public.journey_milestones to authenticated;
create policy journeys_select on public.journeys
  for select to authenticated using (crew_id in (select private.my_crew_ids()));
create policy journey_days_select on public.journey_days
  for select to authenticated using (journey_id in (
    select j.id from public.journeys j where j.crew_id in (select private.my_crew_ids())));
create policy journey_milestones_select on public.journey_milestones
  for select to authenticated using (journey_id in (
    select j.id from public.journeys j where j.crew_id in (select private.my_crew_ids())));

-- The commissioner picks a route. The next one starts on the day the last one finished, so no
-- distance is lost (a day already counted is never counted twice). result: ok | forbidden | active
create function public.journey_start(p_user_id uuid, p_crew_id uuid, p_route_id text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_crew public.crews;
begin
  select * into v_crew from public.crews c where c.id = p_crew_id for update;
  if v_crew.id is null or v_crew.commissioner_id <> p_user_id then
    return 'forbidden';
  end if;
  if exists (select 1 from public.journeys j where j.crew_id = p_crew_id and j.completed_on is null)
  then
    return 'active';
  end if;
  insert into public.journeys (crew_id, route_id, started_on)
  values (p_crew_id, p_route_id, coalesce(
    (select max(j.completed_on) from public.journeys j where j.crew_id = p_crew_id),
    (public.app_now() at time zone v_crew.crew_tz)::date));
  return 'ok';
end;
$$;

-- jobs-tick: adds newly locked days of active members, drops days voided since, and returns each
-- unfinished journey's total.
create function public.journey_sync()
returns table (journey_id uuid, route_id text, meters bigint)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  delete from public.journey_days jd
  using public.journeys j, public.daily_stats d
  where jd.journey_id = j.id and j.completed_on is null
    and d.user_id = jd.user_id and d.local_date = jd.date and d.status = 'voided';

  insert into public.journey_days (journey_id, user_id, date, distance_m)
  select j.id, d.user_id, d.local_date, d.distance_m
  from public.journeys j
  join public.crews c on c.id = j.crew_id
  join public.crew_members m on m.crew_id = j.crew_id and m.status = 'active'
  join public.daily_stats d on d.user_id = m.user_id and d.status = 'locked'
    and d.local_date >= greatest(j.started_on, (m.joined_at at time zone c.crew_tz)::date)
  where j.completed_on is null and d.distance_m > 0
    and not exists (
      select 1 from public.journey_days o
      join public.journeys oj on oj.id = o.journey_id
      where oj.crew_id = j.crew_id and o.user_id = d.user_id and o.date = d.local_date)
  on conflict do nothing;

  return query
    select j.id, j.route_id, coalesce(sum(jd.distance_m), 0)::bigint
    from public.journeys j
    left join public.journey_days jd on jd.journey_id = j.id
    where j.completed_on is null
    group by j.id;
end;
$$;

-- Records passed cities once each, with one push for the furthest new one.
-- p_milestones: [{city, mile}].
create function public.journey_apply(p_journey_id uuid, p_milestones jsonb, p_completed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_journey public.journeys;
  v_city text;
  v_mile integer;
begin
  select * into v_journey from public.journeys j where j.id = p_journey_id for update;
  if v_journey.id is null or v_journey.completed_on is not null then
    return;
  end if;

  with fresh as (
    insert into public.journey_milestones (journey_id, mile, city)
    select p_journey_id, x.mile, x.city
    from jsonb_to_recordset(p_milestones) as x (city text, mile integer)
    on conflict do nothing
    returning mile, city
  )
  select f.city, f.mile into v_city, v_mile from fresh f order by f.mile desc limit 1;

  if v_city is not null then
    insert into public.notification_queue
      (user_id, type, dedupe_key, title, body, url, due_at_utc)
    select m.user_id, 'journey', 'journey:' || p_journey_id || ':' || v_mile, 'Toe to Toe',
      case when p_completed then 'Journey complete! The crew reached ' || v_city || ' 🏁'
        else 'The crew passed ' || v_city || ' 🗺️' end,
      '/journey', public.app_now()
    from public.crew_members m
    where m.crew_id = v_journey.crew_id and m.status = 'active'
    on conflict do nothing;
  end if;

  if p_completed then
    update public.journeys j
    set completed_on = coalesce(
      (select max(d.date) from public.journey_days d where d.journey_id = j.id), j.started_on)
    where j.id = p_journey_id;
  end if;
end;
$$;

-- The period filters: each current member's distance between two dates (live days included).
create function public.journey_totals(p_crew_id uuid, p_from date, p_to date)
returns table (user_id uuid, distance_m bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, coalesce(sum(d.distance_m), 0)::bigint
  from public.crew_members m
  left join public.daily_stats d on d.user_id = m.user_id and d.status <> 'voided'
    and d.local_date between p_from and p_to
  where m.crew_id = p_crew_id and m.status = 'active'
    and p_crew_id in (select private.my_crew_ids())
  group by m.user_id;
$$;

revoke all on function
  public.journey_start(uuid, uuid, text),
  public.journey_sync(),
  public.journey_apply(uuid, jsonb, boolean),
  public.journey_totals(uuid, date, date)
from public, anon, authenticated;
grant execute on function
  public.journey_start(uuid, uuid, text),
  public.journey_sync(),
  public.journey_apply(uuid, jsonb, boolean)
to service_role;
grant execute on function public.journey_totals(uuid, date, date) to authenticated;

-- The marker's distance. Summed here so a long route never hits the 1,000-row API limit.
create function public.journey_meters(p_journey_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(d.distance_m), 0)::bigint
  from public.journey_days d
  join public.journeys j on j.id = d.journey_id
  where d.journey_id = p_journey_id and j.crew_id in (select private.my_crew_ids());
$$;
revoke all on function public.journey_meters(uuid) from public, anon, authenticated;
grant execute on function public.journey_meters(uuid) to authenticated;

-- P5.1: Race and King of the Hill (docs/PLAN.md §7.2). Written only by /api and jobs-tick. The
-- Consolation Race keeps being written by season_apply_playoffs.

alter table public.challenges
  add column creator_id uuid,
  add column created_at timestamptz not null default public.app_now();

alter table public.challenge_entries
  add column status text not null default 'accepted'
    check (status in ('invited', 'accepted', 'declined')),
  -- Frozen on accept.
  add column home_tz text check (home_tz is null or private.is_iana_zone(home_tz)),
  add column left_on date,
  add column steps integer not null default 0,
  add column crowns smallint not null default 0;

create table public.challenge_days (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null,
  date date not null,
  points integer not null,
  steps integer not null,
  crown boolean not null default false,
  primary key (challenge_id, user_id, date)
);
revoke all on table public.challenge_days from anon, authenticated;
alter table public.challenge_days enable row level security;
grant select on public.challenge_days to authenticated;
create policy challenge_days_select on public.challenge_days
  for select to authenticated using (challenge_id in (
    select c.id from public.challenges c where c.crew_id in (select private.my_crew_ids())));

create function private.challenge_name(p_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_type when 'race' then 'Race' when 'king_of_the_hill' then 'King of the Hill'
    else 'Consolation Race' end;
$$;

-- result: ok | forbidden | bad_dates | bad_invitees
create function public.challenge_create(
  p_user_id uuid, p_crew_id uuid, p_type text, p_invitees uuid[], p_start date, p_days integer,
  p_config jsonb)
returns table (result text, challenge_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user public.users;
  v_today date;
  v_id uuid;
  v_invitees uuid[];
begin
  select * into v_user from public.users u where u.id = p_user_id;
  if v_user.id is null or not private.is_member(p_crew_id, p_user_id) then
    return query select 'forbidden', null::uuid;
    return;
  end if;
  v_today := (public.app_now() at time zone v_user.default_tz)::date;
  if p_type not in ('race', 'king_of_the_hill') or p_days not between 1 and 14
     or p_start < v_today or p_start > v_today + 30 then
    return query select 'bad_dates', null::uuid;
    return;
  end if;
  select array_agg(distinct i) into v_invitees from unnest(p_invitees) i where i <> p_user_id;
  if v_invitees is null or exists (
    select 1 from unnest(v_invitees) i where not private.is_member(p_crew_id, i)) then
    return query select 'bad_invitees', null::uuid;
    return;
  end if;

  insert into public.challenges
    (crew_id, type, config, start_date, end_date, status, creator_id)
  values (p_crew_id, p_type, p_config, p_start, p_start + p_days - 1,
    case when p_start > v_today then 'upcoming' else 'active' end, p_user_id)
  returning id into v_id;
  insert into public.challenge_entries (challenge_id, user_id, status, home_tz)
  values (v_id, p_user_id, 'accepted', v_user.default_tz);
  insert into public.challenge_entries (challenge_id, user_id, status)
  select v_id, i, 'invited' from unnest(v_invitees) i;

  insert into public.notification_queue
    (user_id, type, dedupe_key, title, body, url, due_at_utc)
  select i, 'challenge', 'challenge:invite:' || v_id, 'Toe to Toe',
    v_user.display_name || ' challenged you: ' || p_days || '-day '
      || private.challenge_name(p_type) || '. Join by ' || to_char(p_start, 'Mon FMDD') || '.',
    '/challenges/' || v_id, public.app_now()
  from unnest(v_invitees) i
  on conflict do nothing;
  return query select 'ok', v_id;
end;
$$;

-- Open until the start date ends in the player's zone. result: ok | not_found | closed
create function public.challenge_respond(p_user_id uuid, p_challenge_id uuid, p_accept boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.challenges;
  v_tz text;
begin
  select * into v_challenge from public.challenges c where c.id = p_challenge_id;
  select u.default_tz into v_tz from public.users u where u.id = p_user_id;
  if v_challenge.id is null or v_tz is null
     or not private.is_member(v_challenge.crew_id, p_user_id)
     or not exists (select 1 from public.challenge_entries e
       where e.challenge_id = p_challenge_id and e.user_id = p_user_id) then
    return 'not_found';
  end if;
  if v_challenge.status = 'completed'
     or (public.app_now() at time zone v_tz)::date > v_challenge.start_date then
    return 'closed';
  end if;
  update public.challenge_entries e
  set status = case when p_accept then 'accepted' else 'declined' end,
    home_tz = case when p_accept then v_tz end
  where e.challenge_id = p_challenge_id and e.user_id = p_user_id;
  return 'ok';
end;
$$;

-- Players no longer in the crew (or deleted) take no further part.
create function public.challenge_mark_left()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.challenge_entries e
  set left_on = (public.app_now() at time zone coalesce(e.home_tz, cr.crew_tz))::date
  from public.challenges c
  join public.crews cr on cr.id = c.crew_id
  where e.challenge_id = c.id and c.status <> 'completed' and c.type <> 'consolation'
    and e.left_on is null and not private.is_member(c.crew_id, e.user_id);
$$;

-- jobs-tick: stores what the engine computed and announces a start or a finish once.
create function public.challenge_apply(
  p_challenge_id uuid, p_status text, p_entries jsonb, p_days jsonb, p_winners uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.challenges;
  v_name text;
  v_winners text;
begin
  select * into v_challenge from public.challenges c where c.id = p_challenge_id for update;
  if v_challenge.id is null or v_challenge.status = 'completed' then
    return;
  end if;
  v_name := private.challenge_name(v_challenge.type);

  update public.challenge_entries e
  set points = x.points, steps = x.steps, crowns = x.crowns, rank = x.rank
  from jsonb_to_recordset(p_entries)
    as x ("playerId" uuid, points integer, steps integer, crowns smallint, rank smallint)
  where e.challenge_id = p_challenge_id and e.user_id = x."playerId";

  delete from public.challenge_days d where d.challenge_id = p_challenge_id;
  insert into public.challenge_days (challenge_id, user_id, date, points, steps, crown)
  select p_challenge_id, x."playerId", x.date, x.points, x.steps, x.crown
  from jsonb_to_recordset(p_days)
    as x ("playerId" uuid, date date, points integer, steps integer, crown boolean);

  update public.challenges c
  set status = p_status,
    winner = case when p_status = 'completed' and cardinality(p_winners) = 1 then p_winners[1] end
  where c.id = p_challenge_id;

  if p_status = v_challenge.status then
    return;
  end if;
  select string_agg(u.display_name, ' and ' order by u.display_name) into v_winners
  from public.users u where u.id = any (p_winners);
  insert into public.notification_queue
    (user_id, type, dedupe_key, title, body, url, due_at_utc)
  select e.user_id, 'challenge', 'challenge:' || p_status || ':' || p_challenge_id, 'Toe to Toe',
    case when p_status = 'active' then 'Your ' || v_name || ' is on.'
      when v_winners is null then 'Your ' || v_name || ' ended with no winner.'
      else v_winners || ' won the ' || v_name || ' 🏆' end,
    '/challenges/' || p_challenge_id, public.app_now()
  from public.challenge_entries e
  join public.users u on u.id = e.user_id
  where e.challenge_id = p_challenge_id and e.status = 'accepted' and e.left_on is null
  on conflict do nothing;
end;
$$;

revoke all on function
  public.challenge_create(uuid, uuid, text, uuid[], date, integer, jsonb),
  public.challenge_respond(uuid, uuid, boolean),
  public.challenge_mark_left(),
  public.challenge_apply(uuid, text, jsonb, jsonb, uuid[])
from public, anon, authenticated;
grant execute on function
  public.challenge_create(uuid, uuid, text, uuid[], date, integer, jsonb),
  public.challenge_respond(uuid, uuid, boolean),
  public.challenge_mark_left(),
  public.challenge_apply(uuid, text, jsonb, jsonb, uuid[])
to service_role;

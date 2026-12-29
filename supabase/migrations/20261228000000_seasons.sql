-- P2.4: season schema (docs/PLAN.md §5, §13, Appendix A7, A9).
-- Player columns have no foreign key to users: deleting an account must keep past games, which then
-- show "Former player" (§14). Everything goes with its season, and a season with its crew.

create type public.season_status as enum
  ('draft', 'signup', 'scheduled', 'live', 'rest', 'playoffs', 'final', 'cancelled');
create type public.game_status as enum ('scheduled', 'live', 'finalizing', 'review', 'final');

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  status public.season_status not null default 'signup',
  -- First game day: the 1st, or later for a short first season.
  start_date date not null,
  -- '{}' means the defaults; the full values are written and frozen at the roster lock.
  scoring_config jsonb not null default '{}',
  modifier_config jsonb not null default '{}',
  crew_game_on boolean not null default true,
  bracket_size smallint check (bracket_size in (2, 4)),
  -- Seeds the schedule and modifier draw. Never granted to clients.
  draw_seed text,
  rosters_locked_at timestamptz,
  unique (crew_id, month)
);

create table public.season_players (
  season_id uuid not null references public.seasons (id) on delete cascade,
  user_id uuid not null,
  home_tz text not null check (private.is_iana_zone(home_tz)),
  status text not null default 'active' check (status in ('active', 'inactive')),
  inactive_from date,
  -- Standings (§5.6), written by jobs-tick. Points are integer hundredths.
  seed smallint,
  rank smallint,
  h2h_w smallint not null default 0,
  h2h_l smallint not null default 0,
  h2h_t smallint not null default 0,
  crew_w smallint not null default 0,
  crew_l smallint not null default 0,
  crew_t smallint not null default 0,
  win_pct_thousandths smallint not null default 0,
  points_for integer not null default 0,
  points_against integer not null default 0,
  steps integer not null default 0,
  streak_result text check (streak_result in ('W', 'L', 'T')),
  streak_length smallint not null default 0,
  primary key (season_id, user_id)
);
create index season_players_user_id_idx on public.season_players (user_id);

create table public.playoff_series (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  round smallint not null,
  seed_a smallint not null,
  seed_b smallint not null,
  wins_a smallint not null default 0,
  wins_b smallint not null default 0,
  winner uuid
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  date date not null,
  phase text not null default 'regular' check (phase in ('regular', 'playoff')),
  series_id uuid references public.playoff_series (id) on delete cascade,
  player_a uuid not null,
  player_b uuid not null check (player_b <> player_a),
  score_a integer,
  score_b integer,
  status public.game_status not null default 'scheduled',
  -- null with status final means a tie.
  winner uuid,
  is_forfeit boolean not null default false,
  unique (season_id, date, player_a),
  unique (season_id, date, player_b)
);
create index games_season_date_idx on public.games (season_id, date);

create table public.byes (
  season_id uuid not null references public.seasons (id) on delete cascade,
  date date not null,
  user_id uuid not null,
  primary key (season_id, date, user_id)
);

create table public.crew_games (
  season_id uuid not null references public.seasons (id) on delete cascade,
  date date not null,
  user_id uuid not null,
  score integer not null,
  beaten smallint not null,
  beaten_by smallint not null,
  result text not null check (result in ('W', 'L', 'T')),
  primary key (season_id, date, user_id)
);

create table public.modifiers (
  season_id uuid not null references public.seasons (id) on delete cascade,
  date date not null,
  type text not null,
  primary key (season_id, date)
);

-- audit_log.season_id arrived before seasons did.
alter table public.audit_log
  add constraint audit_log_season_id_fkey
  foreign key (season_id) references public.seasons (id) on delete set null;

-- ---------------------------------------------------------------- row-level security
revoke all on table
  public.seasons, public.season_players, public.playoff_series, public.games, public.byes,
  public.crew_games, public.modifiers
from anon, authenticated;

alter table public.seasons enable row level security;
alter table public.season_players enable row level security;
alter table public.playoff_series enable row level security;
alter table public.games enable row level security;
alter table public.byes enable row level security;
alter table public.crew_games enable row level security;
alter table public.modifiers enable row level security;

create function private.my_season_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id from public.seasons s where s.crew_id in (select private.my_crew_ids());
$$;
revoke all on function private.my_season_ids() from public;
grant execute on function private.my_season_ids() to authenticated;

grant select (id, crew_id, month, status, start_date, scoring_config, modifier_config, crew_game_on,
  bracket_size, rosters_locked_at) on public.seasons to authenticated;
grant select on public.season_players, public.playoff_series, public.games, public.byes,
  public.crew_games to authenticated;

create policy seasons_select on public.seasons
  for select to authenticated using (crew_id in (select private.my_crew_ids()));
create policy season_players_select on public.season_players
  for select to authenticated using (season_id in (select private.my_season_ids()));
create policy playoff_series_select on public.playoff_series
  for select to authenticated using (season_id in (select private.my_season_ids()));
create policy games_select on public.games
  for select to authenticated using (season_id in (select private.my_season_ids()));
create policy byes_select on public.byes
  for select to authenticated using (season_id in (select private.my_season_ids()));
create policy crew_games_select on public.crew_games
  for select to authenticated using (season_id in (select private.my_season_ids()));
-- modifiers: no policy and no grant. Clients read the view below.

-- A modifier shows from 8:00 PM the night before in the reader's home zone (§5.4). The view runs as
-- its owner, so it filters to the reader's own crews.
create view public.revealed_modifiers
with (security_barrier = true)
as
  select m.season_id, m.date, m.type
  from public.modifiers m
  join public.seasons s on s.id = m.season_id
  left join public.season_players p
    on p.season_id = m.season_id and p.user_id = (select auth.uid())
  join public.users u on u.id = (select auth.uid())
  where s.crew_id in (select private.my_crew_ids())
    and public.app_now()
      >= ((m.date - 1) + time '20:00') at time zone coalesce(p.home_tz, u.default_tz);
revoke all on public.revealed_modifiers from anon, authenticated;
grant select on public.revealed_modifiers to authenticated;

alter publication supabase_realtime add table public.games, public.crew_games;

-- ---------------------------------------------------------------- times (crew clock, §5.1)
create function private.roster_lock_instant(p_month date, p_tz text)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select ((p_month - 1) + time '20:00') at time zone p_tz;
$$;

-- ---------------------------------------------------------------- lifecycle (service role)
-- From the 20th at 9:00 AM until the roster lock, next month's season is open for sign-ups.
create function public.seasons_open_due()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with due as (
    select c.id as crew_id, c.crew_tz,
      (date_trunc('month', public.app_now() at time zone c.crew_tz) + interval '1 month')::date as month,
      public.app_now() at time zone c.crew_tz as local_now
    from public.crews c
  ), opened as (
    insert into public.seasons (crew_id, month, start_date)
    select d.crew_id, d.month, d.month from due d
    where d.local_now >= date_trunc('month', d.local_now) + interval '19 days 9 hours'
      and public.app_now() < private.roster_lock_instant(d.month, d.crew_tz)
    on conflict (crew_id, month) do nothing
    returning id
  )
  insert into public.audit_log (season_id, action) select id, 'season.open' from opened;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- True while the season still takes sign-ups and settings.
create function private.season_open(p_season public.seasons)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_season.status = 'signup' and p_season.rosters_locked_at is null
    and public.app_now() < private.roster_lock_instant(
      p_season.month, (select c.crew_tz from public.crews c where c.id = p_season.crew_id));
$$;

create function private.is_member(p_crew_id uuid, p_user_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.crew_members m
    where m.crew_id = p_crew_id and m.user_id = p_user_id and m.status = 'active');
$$;

-- result: ok | not_found | closed
create function public.season_signup(p_user_id uuid, p_season_id uuid, p_home_tz text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.id is null or not private.is_member(v_season.crew_id, p_user_id) then
    return 'not_found';
  end if;
  if not private.season_open(v_season) then
    return 'closed';
  end if;
  insert into public.season_players as t (season_id, user_id, home_tz)
  values (p_season_id, p_user_id, p_home_tz)
  on conflict (season_id, user_id) do update set home_tz = excluded.home_tz
  where t.home_tz <> excluded.home_tz;
  if found then
    insert into public.audit_log (season_id, actor, action, after)
    values (p_season_id, p_user_id, 'season.signup', jsonb_build_object('home_tz', p_home_tz));
  end if;
  return 'ok';
end;
$$;

-- Take one player out of one season: withdraw before the lock, Inactive after it (§5.8). Days that
-- already ended in the player's zone stand.
create function private.drop_player(p_user_id uuid, p_season public.seasons)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if p_season.status = 'signup' and p_season.rosters_locked_at is null then
    delete from public.season_players sp
    where sp.season_id = p_season.id and sp.user_id = p_user_id;
  else
    update public.season_players sp
    set status = 'inactive',
      inactive_from = greatest(p_season.start_date, (public.app_now() at time zone sp.home_tz)::date)
    where sp.season_id = p_season.id and sp.user_id = p_user_id and sp.status = 'active';
  end if;
  if not found then
    return false;
  end if;
  insert into public.audit_log (season_id, actor, action)
  values (p_season.id, p_user_id, 'season.leave');
  return true;
end;
$$;

-- result: ok | not_found | closed
create function public.season_leave(p_user_id uuid, p_season_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.id is null or not private.is_member(v_season.crew_id, p_user_id) then
    return 'not_found';
  end if;
  if v_season.status in ('final', 'cancelled') then
    return 'closed';
  end if;
  return case when private.drop_player(p_user_id, v_season) then 'ok' else 'not_found' end;
end;
$$;

-- Leaving or being removed from the crew (or deleting the account) leaves its seasons too.
create function private.leave_seasons()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
begin
  for v_season in
    select * from public.seasons s
    where s.crew_id = old.crew_id and s.status not in ('final', 'cancelled')
  loop
    perform private.drop_player(old.user_id, v_season);
  end loop;
  return null;
end;
$$;
create trigger crew_members_leave_seasons
  after update of status on public.crew_members
  for each row when (old.status = 'active' and new.status <> 'active')
  execute function private.leave_seasons();

-- result: ok | not_found | forbidden | closed
create function public.season_settings(
  p_user_id uuid, p_season_id uuid, p_scoring jsonb, p_modifiers jsonb, p_crew_game boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.id is null or not private.is_member(v_season.crew_id, p_user_id) then
    return 'not_found';
  end if;
  if not exists (select 1 from public.crews c
    where c.id = v_season.crew_id and c.commissioner_id = p_user_id) then
    return 'forbidden';
  end if;
  if not private.season_open(v_season) then
    return 'closed';
  end if;
  update public.seasons s
  set scoring_config = p_scoring, modifier_config = p_modifiers, crew_game_on = p_crew_game
  where s.id = p_season_id;
  insert into public.audit_log (season_id, actor, action, before, after)
  values (p_season_id, p_user_id, 'season.settings',
    jsonb_build_object('scoring', v_season.scoring_config, 'modifiers', v_season.modifier_config,
      'crew_game_on', v_season.crew_game_on),
    jsonb_build_object('scoring', p_scoring, 'modifiers', p_modifiers, 'crew_game_on', p_crew_game));
  return 'ok';
end;
$$;

-- At the roster lock: freeze the settings, or cancel with fewer than 4 players.
-- result: locked | cancelled | not_due
create function public.season_lock(
  p_season_id uuid, p_draw_seed text, p_scoring jsonb, p_modifiers jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
  v_players integer;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.status <> 'signup' or v_season.rosters_locked_at is not null
    or public.app_now() < private.roster_lock_instant(
      v_season.month, (select c.crew_tz from public.crews c where c.id = v_season.crew_id)) then
    return 'not_due';
  end if;
  select count(*) into v_players from public.season_players sp where sp.season_id = p_season_id;
  if v_players < 4 then
    update public.seasons s set status = 'cancelled' where s.id = p_season_id;
    insert into public.audit_log (season_id, action, after)
    values (p_season_id, 'season.cancelled', jsonb_build_object('players', v_players));
    return 'cancelled';
  end if;
  update public.seasons s
  set rosters_locked_at = public.app_now(), draw_seed = p_draw_seed,
    scoring_config = p_scoring, modifier_config = p_modifiers,
    bracket_size = case when v_players <= 5 then 2 else 4 end
  where s.id = p_season_id;
  insert into public.audit_log (season_id, action, after)
  values (p_season_id, 'season.rosters_locked', jsonb_build_object('players', v_players));
  return 'locked';
end;
$$;

-- One hour after the roster lock time (9:00 PM): the schedule and hidden modifiers, once.
-- p_days: [{date, games: [[a, b]], byes: [id]}]; p_modifiers: [{date, type}].
create function public.season_publish(p_season_id uuid, p_days jsonb, p_modifiers jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.status <> 'signup' or v_season.rosters_locked_at is null
    or public.app_now() < private.roster_lock_instant(
        v_season.month, (select c.crew_tz from public.crews c where c.id = v_season.crew_id))
      + interval '1 hour' then
    return 'not_due';
  end if;
  insert into public.games (season_id, date, player_a, player_b)
  select p_season_id, (d ->> 'date')::date, (g ->> 0)::uuid, (g ->> 1)::uuid
  from jsonb_array_elements(p_days) d, jsonb_array_elements(d -> 'games') g;
  insert into public.byes (season_id, date, user_id)
  select p_season_id, (d ->> 'date')::date, b::uuid
  from jsonb_array_elements(p_days) d, jsonb_array_elements_text(d -> 'byes') b;
  insert into public.modifiers (season_id, date, type)
  select p_season_id, m.date, m.type from jsonb_to_recordset(p_modifiers) m (date date, type text);
  update public.seasons s set status = 'scheduled' where s.id = p_season_id;
  insert into public.audit_log (season_id, action) values (p_season_id, 'season.scheduled');
  return 'scheduled';
end;
$$;

-- A season is live from the first player's local midnight on its first game day.
create function public.seasons_start_due()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with started as (
    update public.seasons s set status = 'live'
    where s.status = 'scheduled' and exists (
      select 1 from public.season_players sp
      where sp.season_id = s.id
        and public.app_now() >= s.start_date::timestamp at time zone sp.home_tz)
    returning s.id
  )
  insert into public.audit_log (season_id, action) select id, 'season.live' from started;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------- /sync home zone
-- The home zone is frozen for a season (§4): use this month's locked season, else the profile.
create or replace function public.sync_auth(p_key_hash text)
returns table (user_id uuid, home_tz text, server_now timestamptz, rate_limited boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    k.user_id,
    coalesce(
      (select sp.home_tz
       from public.season_players sp
       join public.seasons s on s.id = sp.season_id
       where sp.user_id = k.user_id and s.rosters_locked_at is not null and s.status <> 'cancelled'
         and s.month = date_trunc('month', public.app_now() at time zone sp.home_tz)::date
       limit 1),
      u.default_tz),
    public.app_now(),
    coalesce(k.last_used_at > public.app_now() - interval '30 seconds', false)
  from public.sync_keys k
  join public.users u on u.id = k.user_id
  where k.key_hash = p_key_hash;
$$;

-- ---------------------------------------------------------------- cron (§12.3)
-- Calls a jobs Edge Function every 15 minutes. Needs two Vault secrets, project_url and
-- cron_secret; without them (local, CI) it does nothing and tests call the functions directly.
create function private.call_job(p_job text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/' || p_job,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'CRON_SECRET', v_secret));
end;
$$;
select cron.schedule('jobs-season', '*/15 * * * *', $$select private.call_job('jobs-season')$$);

revoke all on function
  private.roster_lock_instant(date, text),
  private.season_open(public.seasons),
  private.is_member(uuid, uuid),
  private.drop_player(uuid, public.seasons),
  private.leave_seasons(),
  private.call_job(text),
  public.seasons_open_due(),
  public.season_signup(uuid, uuid, text),
  public.season_leave(uuid, uuid),
  public.season_settings(uuid, uuid, jsonb, jsonb, boolean),
  public.season_lock(uuid, text, jsonb, jsonb),
  public.season_publish(uuid, jsonb, jsonb),
  public.seasons_start_due()
from public, anon, authenticated;
grant execute on function
  public.seasons_open_due(),
  public.season_signup(uuid, uuid, text),
  public.season_leave(uuid, uuid),
  public.season_settings(uuid, uuid, jsonb, jsonb, boolean),
  public.season_lock(uuid, text, jsonb, jsonb),
  public.season_publish(uuid, jsonb, jsonb),
  public.seasons_start_due()
to service_role;

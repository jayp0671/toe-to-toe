-- P3.1: playoffs, champion and the Consolation Race entry list (docs/PLAN.md §5.7, §5.8).

alter table public.seasons add column champion_id uuid;
grant select (champion_id) on public.seasons to authenticated;

alter table public.playoff_series
  add column player_a uuid not null,
  add column player_b uuid not null,
  add constraint playoff_series_slot unique (season_id, round, seed_a);

-- Challenges (§7.2). Only the automatic Consolation Race until Phase 5 adds the rest.
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews (id) on delete cascade,
  season_id uuid references public.seasons (id) on delete cascade,
  type text not null check (type in ('race', 'king_of_the_hill', 'consolation')),
  config jsonb not null default '{}',
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  status text not null default 'active' check (status in ('upcoming', 'active', 'completed')),
  winner uuid,
  unique (season_id, type)
);
create index challenges_crew_id_idx on public.challenges (crew_id);

create table public.challenge_entries (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null,
  points integer not null default 0,
  rank smallint,
  primary key (challenge_id, user_id)
);

revoke all on table public.challenges, public.challenge_entries from anon, authenticated;
alter table public.challenges enable row level security;
alter table public.challenge_entries enable row level security;
grant select on public.challenges, public.challenge_entries to authenticated;
create policy challenges_select on public.challenges
  for select to authenticated using (crew_id in (select private.my_crew_ids()));
create policy challenge_entries_select on public.challenge_entries
  for select to authenticated using (challenge_id in (
    select c.id from public.challenges c where c.crew_id in (select private.my_crew_ids())));

-- The last 3 (Top 2) or 6 (Top 4) days of the season's month.
create function private.playoff_dates(p_month date, p_bracket smallint)
returns setof date
language sql
immutable
set search_path = ''
as $$
  select (p_month + interval '1 month')::date - i
  from generate_series(case when p_bracket = 2 then 3 else 6 end, 1, -1) i
  where p_bracket is not null;
$$;
revoke all on function private.playoff_dates(date, smallint) from public, anon, authenticated;

-- Player days now also cover playoff dates (every season player, for the Consolation Race).
create or replace function public.tick_days()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := public.app_now();
begin
  with moved as (
    update public.daily_stats d set status = 'finalizing'
    where d.status = 'live'
      and v_now >= (d.local_date + 1)::timestamp at time zone d.home_tz
      and v_now < private.lock_instant(d.local_date, d.home_tz)
    returning d.user_id, d.local_date
  )
  insert into public.audit_log (action, after)
  select 'day.finalizing', jsonb_build_object('user_id', user_id, 'date', local_date) from moved;

  with moved as (
    update public.daily_stats d
    set status = 'locked', locked_at = private.lock_instant(d.local_date, d.home_tz)
    where d.status in ('live', 'finalizing')
      and v_now >= private.lock_instant(d.local_date, d.home_tz)
    returning d.user_id, d.local_date
  ), missing as (
    insert into public.daily_stats (user_id, local_date, home_tz, status, locked_at)
    select sp.user_id, g.date, sp.home_tz, 'locked', private.lock_instant(g.date, sp.home_tz)
    from public.seasons s
    join public.season_players sp on sp.season_id = s.id
    join public.users u on u.id = sp.user_id
    join lateral (
      select x.date from public.games x where x.season_id = s.id and x.phase = 'regular'
      union
      select b.date from public.byes b where b.season_id = s.id
      union
      select p from private.playoff_dates(s.month, s.bracket_size) p
      where s.status in ('rest', 'playoffs')
    ) g on true
    where s.status in ('scheduled', 'live', 'rest', 'playoffs')
      and (sp.inactive_from is null or g.date < sp.inactive_from)
      and v_now >= private.lock_instant(g.date, sp.home_tz)
      -- Only new rows: the time zone check constraint is slow to evaluate.
      and not exists (select 1 from public.daily_stats d
        where d.user_id = sp.user_id and d.local_date = g.date)
    on conflict (user_id, local_date) do nothing
    returning user_id, local_date
  )
  insert into public.audit_log (action, after)
  select 'day.locked', jsonb_build_object('user_id', user_id, 'date', local_date)
  from (select * from moved union all select * from missing) l;

  delete from public.source_hours sh
  using public.daily_stats d
  where d.user_id = sh.user_id and d.status in ('locked', 'voided')
    and (sh.hour_start_utc at time zone d.home_tz)::date = d.local_date;

  -- Games: live while either day is running, finalizing once both have ended.
  update public.games g set status = 'live'
  where g.status = 'scheduled' and exists (
    select 1 from public.season_players sp
    where sp.season_id = g.season_id and sp.user_id in (g.player_a, g.player_b)
      and v_now >= g.date::timestamp at time zone sp.home_tz);
  update public.games g set status = 'finalizing'
  where g.status = 'live' and not exists (
    select 1 from public.season_players sp
    where sp.season_id = g.season_id and sp.user_id in (g.player_a, g.player_b)
      and v_now < (g.date + 1)::timestamp at time zone sp.home_tz);
end;
$$;

create or replace function public.season_tick_data(p_season_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with s as (select * from public.seasons where id = p_season_id),
  dates as (
    select date from public.games where season_id = p_season_id and phase = 'regular'
    union
    select date from public.byes where season_id = p_season_id
  ),
  post as (
    select p as date from s, private.playoff_dates(s.month, s.bracket_size) p
    where s.status in ('rest', 'playoffs', 'final')
  )
  select jsonb_build_object(
    'scoring_config', s.scoring_config,
    'crew_game_on', s.crew_game_on,
    'players', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', sp.user_id, 'inactive_from', sp.inactive_from) order by sp.user_id), '[]')
      from public.season_players sp where sp.season_id = s.id),
    'dates', (select coalesce(jsonb_agg(date order by date), '[]') from dates),
    'games', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', g.id, 'date', g.date, 'a', g.player_a, 'b', g.player_b, 'status', g.status,
        'score_a', g.score_a, 'score_b', g.score_b) order by g.date, g.id), '[]')
      from public.games g where g.season_id = s.id and g.phase = 'regular'),
    'crew', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', c.user_id, 'date', c.date, 'score', c.score)), '[]')
      from public.crew_games c where c.season_id = s.id),
    'modifiers', (select coalesce(jsonb_object_agg(m.date, m.type), '{}')
      from public.modifiers m where m.season_id = s.id),
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', d.user_id, 'date', d.local_date, 'home_tz', d.home_tz, 'steps', d.steps,
        'flights', d.flights, 'voided', d.status = 'voided',
        'hours', (select coalesce(jsonb_agg(jsonb_build_object(
              'hourStartUtc', h.hour_start_utc, 'steps', h.steps,
              'localHour', extract(hour from h.hour_start_utc at time zone d.home_tz)::int)), '[]')
          from public.hours h
          where h.user_id = d.user_id
            and h.hour_start_utc >= d.local_date::timestamp at time zone d.home_tz
            and h.hour_start_utc < (d.local_date + 1)::timestamp at time zone d.home_tz))), '[]')
      from public.daily_stats d
      join public.season_players sp on sp.season_id = s.id and sp.user_id = d.user_id
      where d.status in ('locked', 'voided')
        and d.local_date in (select date from dates union select date from post)),
    'playoffs', case when exists (select 1 from post) then jsonb_build_object(
      'bracket_size', s.bracket_size,
      'dates', (select jsonb_agg(date order by date) from post),
      'ranks', (select coalesce(jsonb_agg(jsonb_build_object('id', sp.user_id, 'rank', sp.rank)), '[]')
        from public.season_players sp where sp.season_id = s.id),
      'games', (select coalesce(jsonb_agg(jsonb_build_object(
          'date', g.date, 'a', g.player_a, 'b', g.player_b, 'score_a', g.score_a,
          'score_b', g.score_b, 'winner', g.winner) order by g.date, g.id), '[]')
        from public.games g
        where g.season_id = s.id and g.phase = 'playoff' and g.status = 'final')) end
  )
  from s;
$$;

-- Writes what the engine decided for the bracket (the engine's Playoffs document). Final games are
-- never changed; safe to run twice.
create function public.season_apply_playoffs(p_season_id uuid, p_playoffs jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
  v_item jsonb;
  v_series uuid;
  v_race uuid;
  v_dates date[];
  v_champion uuid := (p_playoffs ->> 'champion')::uuid;
  v_finished boolean := (p_playoffs ->> 'finished')::boolean;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.status not in ('rest', 'playoffs') then
    return;
  end if;
  select array_agg(p order by p) into v_dates
  from private.playoff_dates(v_season.month, v_season.bracket_size) p;

  update public.season_players sp set seed = x.seed
  from (
    select p.user_id, (e ->> 'seed')::smallint as seed
    from public.season_players p
    left join jsonb_array_elements(p_playoffs -> 'seeds') e on (e ->> 'playerId')::uuid = p.user_id
    where p.season_id = p_season_id
  ) x
  where sp.season_id = p_season_id and sp.user_id = x.user_id and sp.seed is distinct from x.seed;

  -- A reseed during the rest days replaces series that have no finished game.
  delete from public.playoff_series ps
  where ps.season_id = p_season_id
    and not exists (select 1 from jsonb_array_elements(p_playoffs -> 'series') e
      where (e ->> 'round')::smallint = ps.round
        and (e -> 'a' ->> 'playerId')::uuid = ps.player_a
        and (e -> 'b' ->> 'playerId')::uuid = ps.player_b)
    and not exists (select 1 from public.games g where g.series_id = ps.id and g.status = 'final');

  for v_item in select * from jsonb_array_elements(p_playoffs -> 'series') loop
    insert into public.playoff_series (season_id, round, seed_a, seed_b, player_a, player_b)
    values (p_season_id, (v_item ->> 'round')::smallint, (v_item -> 'a' ->> 'seed')::smallint,
      (v_item -> 'b' ->> 'seed')::smallint, (v_item -> 'a' ->> 'playerId')::uuid,
      (v_item -> 'b' ->> 'playerId')::uuid)
    on conflict (season_id, round, seed_a) do nothing;
    select ps.id into v_series from public.playoff_series ps
    where ps.season_id = p_season_id and ps.round = (v_item ->> 'round')::smallint
      and ps.seed_a = (v_item -> 'a' ->> 'seed')::smallint;

    update public.playoff_series ps
    set wins_a = (v_item ->> 'winsA')::smallint, wins_b = (v_item ->> 'winsB')::smallint,
      winner = (v_item ->> 'winner')::uuid
    where ps.id = v_series
      and (ps.wins_a, ps.wins_b, ps.winner) is distinct from (
        (v_item ->> 'winsA')::smallint, (v_item ->> 'winsB')::smallint,
        (v_item ->> 'winner')::uuid);
    if found then
      insert into public.audit_log (season_id, action, after)
      values (p_season_id, 'series.updated', v_item - 'games');
    end if;

    insert into public.games (season_id, date, phase, series_id, player_a, player_b)
    select p_season_id, (g ->> 'date')::date, 'playoff', v_series,
      (v_item -> 'a' ->> 'playerId')::uuid, (v_item -> 'b' ->> 'playerId')::uuid
    from jsonb_array_elements(v_item -> 'games') g
    on conflict do nothing;

    with done as (
      update public.games x
      set status = 'final', score_a = (g -> 'result' ->> 'scoreA')::integer,
        score_b = (g -> 'result' ->> 'scoreB')::integer,
        winner = (g -> 'result' ->> 'winner')::uuid
      from jsonb_array_elements(v_item -> 'games') g
      where x.series_id = v_series and x.date = (g ->> 'date')::date and x.status <> 'final'
        and jsonb_typeof(g -> 'result') = 'object'
      returning x.id, x.score_a, x.score_b, x.winner
    )
    insert into public.audit_log (season_id, action, after)
    select p_season_id, 'game.final', to_jsonb(done) from done;

    -- Games a decided series no longer needs (§5.7: Game 3 after 2-0, or the opponent advanced).
    delete from public.games x
    where x.series_id = v_series and x.status <> 'final'
      and not exists (select 1 from jsonb_array_elements(v_item -> 'games') g
        where (g ->> 'date')::date = x.date);
  end loop;

  insert into public.challenges (crew_id, season_id, type, start_date, end_date)
  values (v_season.crew_id, p_season_id, 'consolation', v_dates[1], v_dates[array_length(v_dates, 1)])
  on conflict (season_id, type) do nothing;
  select c.id into v_race from public.challenges c
  where c.season_id = p_season_id and c.type = 'consolation';

  delete from public.challenge_entries ce
  where ce.challenge_id = v_race and not exists (
    select 1 from jsonb_array_elements(p_playoffs -> 'consolation' -> 'entries') e
    where (e ->> 'playerId')::uuid = ce.user_id);
  insert into public.challenge_entries (challenge_id, user_id, points, rank)
  select v_race, e."playerId", e.points, e.rank
  from jsonb_to_recordset(p_playoffs -> 'consolation' -> 'entries')
    as e ("playerId" uuid, points integer, rank smallint)
  on conflict (challenge_id, user_id) do update
    set points = excluded.points, rank = excluded.rank;
  if p_playoffs -> 'consolation' ->> 'winner' is not null then
    update public.challenges c
    set status = 'completed', winner = (p_playoffs -> 'consolation' ->> 'winner')::uuid
    where c.id = v_race and c.status <> 'completed';
  end if;

  if v_champion is not null and v_season.champion_id is null then
    update public.seasons s set champion_id = v_champion where s.id = p_season_id;
    insert into public.audit_log (season_id, action, after)
    values (p_season_id, 'season.champion', jsonb_build_object('user_id', v_champion));
  end if;

  if v_season.status = 'rest' and exists (
    select 1 from public.season_players sp
    where sp.season_id = p_season_id
      and public.app_now() >= v_dates[1]::timestamp at time zone sp.home_tz) then
    update public.seasons s set status = 'playoffs' where s.id = p_season_id;
    insert into public.audit_log (season_id, action) values (p_season_id, 'season.playoffs');
  end if;
  if v_finished then
    update public.seasons s set status = 'final' where s.id = p_season_id;
    insert into public.audit_log (season_id, action) values (p_season_id, 'season.final');
  end if;
end;
$$;

revoke all on function public.season_apply_playoffs(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.season_apply_playoffs(uuid, jsonb) to service_role;

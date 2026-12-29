-- A short first season that starts mid-month (docs/PLAN.md §5.8). The commissioner starts it; sign-ups
-- lock at 8:00 PM (crew clock) the night before the first game, so these now go by start_date, which
-- is the 1st for every other season.

create or replace function private.season_open(p_season public.seasons)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_season.status = 'signup' and p_season.rosters_locked_at is null
    and public.app_now() < private.roster_lock_instant(
      p_season.start_date, (select c.crew_tz from public.crews c where c.id = p_season.crew_id));
$$;

create or replace function public.season_lock(
  p_season_id uuid, p_draw_seed text, p_scoring jsonb, p_modifiers jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
  v_players integer;
  v_days integer;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.status <> 'signup' or v_season.rosters_locked_at is not null
    or public.app_now() < private.roster_lock_instant(
      v_season.start_date, (select c.crew_tz from public.crews c where c.id = v_season.crew_id)) then
    return 'not_due';
  end if;
  select count(*) into v_players from public.season_players sp where sp.season_id = p_season_id;
  v_days := (v_season.month + interval '1 month')::date - v_season.start_date;
  -- 7 regular days, a rest day and the playoffs must fit. Five players can't use exactly 7.
  if v_players < 4
    or v_days < 8 + (case when v_players <= 5 then 3 else 6 end)
    or (v_players = 5 and v_days = 11) then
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

create or replace function public.season_publish(p_season_id uuid, p_days jsonb, p_modifiers jsonb)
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
        v_season.start_date, (select c.crew_tz from public.crews c where c.id = v_season.crew_id))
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

-- result: ok | forbidden | bad_date | not_first
create function public.season_start_short(p_user_id uuid, p_crew_id uuid, p_start date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_month date;
  v_id uuid;
begin
  select c.crew_tz into v_tz from public.crews c
  where c.id = p_crew_id and c.commissioner_id = p_user_id for update;
  if v_tz is null then
    return 'forbidden';
  end if;
  if exists (select 1 from public.seasons s
    where s.crew_id = p_crew_id and s.status not in ('draft', 'signup', 'cancelled')) then
    return 'not_first';
  end if;
  v_month := date_trunc('month', public.app_now() at time zone v_tz)::date;
  -- This month, after the 1st, sign-ups still open, and at least 11 days left.
  if p_start <= v_month or p_start > (v_month + interval '1 month')::date - 11
    or public.app_now() >= private.roster_lock_instant(p_start, v_tz) then
    return 'bad_date';
  end if;
  insert into public.seasons (crew_id, month, start_date)
  values (p_crew_id, v_month, p_start)
  on conflict (crew_id, month) do update
    set status = 'signup', start_date = excluded.start_date, rosters_locked_at = null,
      draw_seed = null
    where public.seasons.status = 'cancelled'
  returning id into v_id;
  if v_id is null then
    return 'not_first';
  end if;
  delete from public.season_players sp where sp.season_id = v_id;
  insert into public.audit_log (season_id, actor, action, after)
  values (v_id, p_user_id, 'season.open', jsonb_build_object('start_date', p_start));
  return 'ok';
end;
$$;
revoke all on function public.season_start_short(uuid, uuid, date) from public, anon, authenticated;
grant execute on function public.season_start_short(uuid, uuid, date) to service_role;

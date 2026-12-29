-- P2.5: locks and finalization (docs/PLAN.md §4, §5.2, §12.3, Appendix A7-A8). Service role only.
-- Every function is catch-up based and safe to run twice (golden rule 8).

-- Player days: live -> finalizing at local midnight -> locked at local noon. Season players with no
-- data get a locked day with 0 steps. Per-source rows of locked days are deleted (§12.2).
create function public.tick_days()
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
    ) g on true
    where s.status in ('scheduled', 'live')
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

-- Everything the engine needs for one season, as one document (no row limit).
create function public.season_tick_data(p_season_id uuid)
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
      where d.status in ('locked', 'voided') and d.local_date in (select date from dates))
  )
  from s;
$$;

-- Write what the engine decided. Final games and Crew Games are never changed. When every regular
-- date is decided the season moves to rest.
create function public.season_apply_results(
  p_season_id uuid, p_games jsonb, p_crew jsonb, p_players jsonb, p_draws jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.status not in ('scheduled', 'live') then
    return;
  end if;

  with done as (
    update public.games g
    set status = 'final', score_a = r."scoreA", score_b = r."scoreB", winner = r.winner,
      is_forfeit = r."isForfeit"
    from jsonb_to_recordset(p_games)
      as r (id uuid, "scoreA" integer, "scoreB" integer, winner uuid, "isForfeit" boolean)
    where g.id = r.id and g.season_id = p_season_id and g.status <> 'final'
    returning g.id, g.score_a, g.score_b, g.winner
  )
  insert into public.audit_log (season_id, action, after)
  select p_season_id, 'game.final', to_jsonb(done) from done;

  insert into public.crew_games (season_id, date, user_id, score, beaten, beaten_by, result)
  select p_season_id, c.date, c."playerId", c.score, c.beaten, c."beatenBy", c.result
  from jsonb_to_recordset(p_crew)
    as c (date date, "playerId" uuid, score integer, beaten smallint, "beatenBy" smallint,
      result text)
  on conflict (season_id, date, user_id) do nothing;

  update public.season_players sp
  set rank = r.rank, h2h_w = r.h2h_w, h2h_l = r.h2h_l, h2h_t = r.h2h_t, crew_w = r.crew_w,
    crew_l = r.crew_l, crew_t = r.crew_t, win_pct_thousandths = r.win_pct_thousandths,
    points_for = r.points_for, points_against = r.points_against, steps = r.steps,
    streak_result = r.streak_result, streak_length = r.streak_length
  from jsonb_to_recordset(p_players)
    as r (user_id uuid, rank smallint, h2h_w smallint, h2h_l smallint, h2h_t smallint,
      crew_w smallint, crew_l smallint, crew_t smallint, win_pct_thousandths smallint,
      points_for integer, points_against integer, steps integer, streak_result text,
      streak_length smallint)
  where sp.season_id = p_season_id and sp.user_id = r.user_id
    and (sp.rank, sp.h2h_w, sp.h2h_l, sp.h2h_t, sp.crew_w, sp.crew_l, sp.crew_t,
      sp.win_pct_thousandths, sp.points_for, sp.points_against, sp.steps, sp.streak_result,
      sp.streak_length)
    is distinct from (r.rank, r.h2h_w, r.h2h_l, r.h2h_t, r.crew_w, r.crew_l, r.crew_t,
      r.win_pct_thousandths, r.points_for, r.points_against, r.steps, r.streak_result,
      r.streak_length);

  -- Regular season over: every game final and every active player's last day locked.
  if exists (select 1 from public.games g where g.season_id = p_season_id)
    and not exists (select 1 from public.games g
      where g.season_id = p_season_id and g.status <> 'final')
    and not exists (
      select 1
      from public.season_players sp
      join lateral (
        select x.date from public.games x where x.season_id = p_season_id
        union select b.date from public.byes b where b.season_id = p_season_id
      ) d on true
      where sp.season_id = p_season_id
        and (sp.inactive_from is null or d.date < sp.inactive_from)
        and public.app_now() < private.lock_instant(d.date, sp.home_tz)) then
    update public.seasons s set status = 'rest' where s.id = p_season_id;
    insert into public.audit_log (season_id, action, after)
    values (p_season_id, 'season.rest', jsonb_build_object('draws', p_draws));
  end if;
end;
$$;

select cron.schedule('jobs-tick', '*/15 * * * *', $$select private.call_job('jobs-tick')$$);

revoke all on function
  public.tick_days(),
  public.season_tick_data(uuid),
  public.season_apply_results(uuid, jsonb, jsonb, jsonb, jsonb)
from public, anon, authenticated;
grant execute on function
  public.tick_days(),
  public.season_tick_data(uuid),
  public.season_apply_results(uuid, jsonb, jsonb, jsonb, jsonb)
to service_role;

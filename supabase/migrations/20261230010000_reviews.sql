-- P4.4: day flags and the crew review (docs/PLAN.md §5.10). Written only by the service role.

alter table public.daily_stats add column flag_checked boolean not null default false;

create table public.day_flags (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  -- No key to users: past reviews survive a deleted account.
  user_id uuid not null,
  date date not null,
  steps integer not null,
  reasons text[] not null,
  note text check (char_length(note) <= 140),
  opened_at timestamptz not null default public.app_now(),
  closes_at timestamptz not null,
  outcome text check (outcome in ('stands', 'voided')),
  unique (user_id, date)
);
create index day_flags_season_idx on public.day_flags (season_id);

create table public.review_votes (
  flag_id uuid not null references public.day_flags (id) on delete cascade,
  voter_id uuid not null,
  vote text not null check (vote in ('void', 'stand')),
  primary key (flag_id, voter_id)
);

revoke all on table public.day_flags, public.review_votes from anon, authenticated;
alter table public.day_flags enable row level security;
alter table public.review_votes enable row level security;
grant select on public.day_flags, public.review_votes to authenticated;
create policy day_flags_select on public.day_flags
  for select to authenticated using (season_id in (select private.my_season_ids()));
create policy review_votes_select on public.review_votes
  for select to authenticated using (flag_id in (
    select f.id from public.day_flags f where f.season_id in (select private.my_season_ids())));
alter publication supabase_realtime add table public.day_flags, public.review_votes;

-- Newly locked season days not yet looked at, with what the flag rules need.
create function public.flag_candidates()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  -- Days that no season can use: nothing to check.
  update public.daily_stats d set flag_checked = true
  where d.status = 'locked' and not d.flag_checked and (
    d.locked_at < public.app_now() - interval '2 days'
    or not exists (select 1 from private.season_of_day(d.user_id, d.local_date)));

  select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', d.user_id, 'date', d.local_date, 'steps', d.steps,
      'max_hour', (select coalesce(max(h.steps), 0) from public.hours h
        where h.user_id = d.user_id
          and h.hour_start_utc >= d.local_date::timestamp at time zone d.home_tz
          and h.hour_start_utc < (d.local_date + 1)::timestamp at time zone d.home_tz),
      'history', (select coalesce(jsonb_agg(p.steps), '[]') from public.daily_stats p
        where p.user_id = d.user_id and p.local_date < d.local_date
          and p.local_date >= d.local_date - 30 and p.status <> 'voided')
    ) order by d.local_date, d.user_id), '[]')
  into v_result
  from public.daily_stats d
  where d.status = 'locked' and not d.flag_checked;
  return v_result;
end;
$$;

-- The season whose games or Crew Game a player's day counts in.
create function private.season_of_day(p_user_id uuid, p_date date)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select s.id
  from public.seasons s
  join public.season_players sp on sp.season_id = s.id and sp.user_id = p_user_id
  where s.status in ('scheduled', 'live', 'rest', 'playoffs')
    and (sp.inactive_from is null or p_date < sp.inactive_from)
    and (exists (select 1 from public.games g where g.season_id = s.id and g.date = p_date)
      or exists (select 1 from public.byes b where b.season_id = s.id and b.date = p_date)
      or p_date in (select private.playoff_dates(s.month, s.bracket_size)))
  order by s.month, s.id
  limit 1;
$$;
revoke all on function private.season_of_day(uuid, date) from public, anon, authenticated;

-- Marks one day checked and, with reasons, opens its review.
create function public.day_flag_apply(p_user_id uuid, p_date date, p_reasons text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day public.daily_stats;
  v_season uuid;
begin
  update public.daily_stats d set flag_checked = true
  where d.user_id = p_user_id and d.local_date = p_date and d.status = 'locked'
    and not d.flag_checked
  returning * into v_day;
  if v_day.user_id is null or coalesce(cardinality(p_reasons), 0) = 0 then
    return;
  end if;
  select * into v_season from private.season_of_day(p_user_id, p_date);
  -- A result already final is locked forever.
  if v_season is null or exists (select 1 from public.games g
      where g.season_id = v_season and g.date = p_date and g.status = 'final'
        and p_user_id in (g.player_a, g.player_b)) then
    return;
  end if;
  insert into public.day_flags (season_id, user_id, date, steps, reasons, closes_at)
  values (v_season, p_user_id, p_date, v_day.steps, p_reasons,
    v_day.locked_at + interval '24 hours')
  on conflict (user_id, date) do nothing;
  update public.daily_stats d set status = 'review'
  where d.user_id = p_user_id and d.local_date = p_date;
  update public.games g set status = 'review'
  where g.season_id = v_season and g.date = p_date and g.status <> 'final'
    and p_user_id in (g.player_a, g.player_b);
  insert into public.audit_log (season_id, action, after)
  values (v_season, 'day.flagged',
    jsonb_build_object('user_id', p_user_id, 'date', p_date, 'reasons', to_jsonb(p_reasons)));
end;
$$;

-- Reviews past their 24 hours, with the vote count.
create function public.reviews_due()
returns table (flag_id uuid, void_votes integer, other_players integer)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id,
    (select count(*)::int from public.review_votes v
      join public.season_players sp on sp.season_id = f.season_id and sp.user_id = v.voter_id
      where v.flag_id = f.id and v.vote = 'void' and sp.status = 'active'),
    (select count(*)::int from public.season_players sp
      where sp.season_id = f.season_id and sp.user_id <> f.user_id and sp.status = 'active')
  from public.day_flags f
  where f.outcome is null and public.app_now() >= f.closes_at;
$$;

create function public.review_close(p_flag_id uuid, p_voided boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_flag public.day_flags;
begin
  update public.day_flags f set outcome = case when p_voided then 'voided' else 'stands' end
  where f.id = p_flag_id and f.outcome is null
  returning * into v_flag;
  if v_flag.id is null then
    return;
  end if;
  update public.daily_stats d
  set status = (case when p_voided then 'voided' else 'locked' end)::public.daily_status
  where d.user_id = v_flag.user_id and d.local_date = v_flag.date;
  -- The opponent's day may be under review too.
  update public.games g set status = 'finalizing'
  where g.season_id = v_flag.season_id and g.date = v_flag.date and g.status = 'review'
    and not exists (select 1 from public.day_flags f
      where f.date = g.date and f.outcome is null and f.user_id in (g.player_a, g.player_b));
  insert into public.audit_log (season_id, action, after)
  values (v_flag.season_id, 'day.reviewed', jsonb_build_object(
    'user_id', v_flag.user_id, 'date', v_flag.date, 'voided', p_voided));
end;
$$;

-- result: ok | not_found | forbidden | closed
create function public.review_vote(p_user_id uuid, p_flag_id uuid, p_vote text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_flag public.day_flags;
begin
  select * into v_flag from public.day_flags f where f.id = p_flag_id for update;
  if v_flag.id is null or not exists (select 1 from public.season_players sp
      where sp.season_id = v_flag.season_id and sp.user_id = p_user_id) then
    return 'not_found';
  end if;
  if v_flag.user_id = p_user_id or not exists (select 1 from public.season_players sp
      where sp.season_id = v_flag.season_id and sp.user_id = p_user_id
        and sp.status = 'active') then
    return 'forbidden';
  end if;
  if v_flag.outcome is not null or public.app_now() >= v_flag.closes_at then
    return 'closed';
  end if;
  insert into public.review_votes (flag_id, voter_id, vote)
  values (p_flag_id, p_user_id, p_vote)
  on conflict (flag_id, voter_id) do update set vote = excluded.vote;
  return 'ok';
end;
$$;

-- result: ok | not_found | closed
create function public.day_note(p_user_id uuid, p_flag_id uuid, p_text text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_flag public.day_flags;
begin
  select * into v_flag from public.day_flags f
  where f.id = p_flag_id and f.user_id = p_user_id for update;
  if v_flag.id is null then
    return 'not_found';
  end if;
  if v_flag.outcome is not null or public.app_now() >= v_flag.closes_at then
    return 'closed';
  end if;
  update public.day_flags f set note = p_text where f.id = p_flag_id;
  return 'ok';
end;
$$;

create or replace function public.season_apply_results(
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
        and public.app_now() < private.lock_instant(d.date, sp.home_tz))
    -- A day under review still owes its games and Crew Game.
    and not exists (select 1 from public.day_flags f
      where f.season_id = p_season_id and f.outcome is null) then
    update public.seasons s set status = 'rest' where s.id = p_season_id;
    insert into public.audit_log (season_id, action, after)
    values (p_season_id, 'season.rest', jsonb_build_object('draws', p_draws));
  end if;
end;
$$;

revoke all on function
  public.flag_candidates(),
  public.day_flag_apply(uuid, date, text[]),
  public.reviews_due(),
  public.review_close(uuid, boolean),
  public.review_vote(uuid, uuid, text),
  public.day_note(uuid, uuid, text)
from public, anon, authenticated;
grant execute on function
  public.flag_candidates(),
  public.day_flag_apply(uuid, date, text[]),
  public.reviews_due(),
  public.review_close(uuid, boolean),
  public.review_vote(uuid, uuid, text),
  public.day_note(uuid, uuid, text)
to service_role;

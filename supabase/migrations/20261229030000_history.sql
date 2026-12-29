-- P3.4: history, careers, head-to-head, record book and trophies (docs/PLAN.md §7.5). Views only,
-- so they are current as soon as jobs-tick finalizes a game. security_invoker: the underlying
-- row-level policies decide what a reader sees. Cancelled seasons count for nothing.
-- Points are integer hundredths.

-- One row per player per final game.
create view public.player_games with (security_invoker = true) as
  select s.crew_id, s.id as season_id, s.month, g.id as game_id, g.date, g.phase,
    side.user_id, side.opponent_id, side.score, side.opp_score, g.is_forfeit,
    case when g.winner = side.user_id then 'W' when g.winner is null then 'T' else 'L' end as result
  from public.games g
  join public.seasons s on s.id = g.season_id and s.status <> 'cancelled'
  cross join lateral (values
    (g.player_a, g.player_b, g.score_a, g.score_b),
    (g.player_b, g.player_a, g.score_b, g.score_a)
  ) side (user_id, opponent_id, score, opp_score)
  where g.status = 'final';

-- Runs of consecutive wins across seasons.
create view public.win_streaks with (security_invoker = true) as
  select crew_id, user_id, count(*)::int as length, min(date) as started, max(date) as ended
  from (
    select crew_id, user_id, date, result,
      row_number() over (partition by crew_id, user_id order by date, game_id)
      - row_number() over (partition by crew_id, user_id, result order by date, game_id) as run
    from public.player_games
  ) x
  where result = 'W'
  group by crew_id, user_id, run;

-- Locked days of season players inside their season's month.
create view public.season_days with (security_invoker = true) as
  select s.crew_id, s.id as season_id, sp.user_id, d.local_date as date, d.steps
  from public.seasons s
  join public.season_players sp on sp.season_id = s.id
  join public.daily_stats d on d.user_id = sp.user_id
    and d.local_date >= s.month and d.local_date < (s.month + interval '1 month')::date
  where s.status <> 'cancelled' and d.status = 'locked';

create view public.career_stats with (security_invoker = true) as
  with entered as (
    select s.crew_id, sp.user_id, count(*)::int as seasons, sum(sp.points_for)::int as points_for,
      count(*) filter (where s.champion_id = sp.user_id)::int as championships
    from public.season_players sp
    join public.seasons s on s.id = sp.season_id and s.status <> 'cancelled'
    group by s.crew_id, sp.user_id
  ), played as (
    select crew_id, user_id,
      count(*) filter (where phase = 'regular' and result = 'W')::int as wins,
      count(*) filter (where phase = 'regular' and result = 'L')::int as losses,
      count(*) filter (where phase = 'regular' and result = 'T')::int as ties,
      count(*) filter (where phase = 'playoff' and result = 'W')::int as playoff_wins,
      count(*) filter (where phase = 'playoff' and result = 'L')::int as playoff_losses,
      round(avg(score))::int as average_score,
      max(score) as high_score,
      min(score) as low_score
    from public.player_games group by crew_id, user_id
  ), ten as (
    select crew_id, user_id, count(distinct date)::int as ten_k_days
    from public.season_days where steps >= 10000 group by crew_id, user_id
  ), streaks as (
    select crew_id, user_id, max(length) as longest_win_streak
    from public.win_streaks group by crew_id, user_id
  )
  select e.crew_id, e.user_id, e.seasons, e.championships, e.points_for,
    coalesce(p.wins, 0) as wins, coalesce(p.losses, 0) as losses, coalesce(p.ties, 0) as ties,
    coalesce(p.playoff_wins, 0) as playoff_wins, coalesce(p.playoff_losses, 0) as playoff_losses,
    p.average_score, p.high_score, p.low_score,
    coalesce(t.ten_k_days, 0) as ten_k_days,
    coalesce(k.longest_win_streak, 0) as longest_win_streak
  from entered e
  left join played p using (crew_id, user_id)
  left join ten t using (crew_id, user_id)
  left join streaks k using (crew_id, user_id);

create view public.head_to_head with (security_invoker = true) as
  select crew_id, user_id, opponent_id,
    count(*) filter (where result = 'W')::int as wins,
    count(*) filter (where result = 'L')::int as losses,
    count(*) filter (where result = 'T')::int as ties,
    coalesce(sum(score) filter (where not is_forfeit), 0)::int as points_for,
    coalesce(sum(opp_score) filter (where not is_forfeit), 0)::int as points_against
  from public.player_games
  group by crew_id, user_id, opponent_id;

-- One holder per record; the earliest holder keeps a tied record.
create view public.record_book with (security_invoker = true) as
  with marks as (
    select crew_id, 'highest_game' as record, score as value, score as sort, user_id,
      opponent_id, date
    from public.player_games where score is not null
    union all
    select crew_id, 'biggest_blowout', score - opp_score, score - opp_score, user_id,
      opponent_id, date
    from public.player_games where result = 'W' and not is_forfeit
    union all
    -- Each game once: from the winner's side, or the lower id in a tie.
    select crew_id, 'closest_game', abs(score - opp_score), -abs(score - opp_score), user_id,
      opponent_id, date
    from public.player_games
    where not is_forfeit and (result = 'W' or (result = 'T' and user_id < opponent_id))
    union all
    select s.crew_id, 'season_points', sp.points_for, sp.points_for, sp.user_id, null, s.month
    from public.season_players sp
    join public.seasons s on s.id = sp.season_id and s.status <> 'cancelled'
    where sp.points_for > 0
    union all
    select crew_id, 'win_streak', length, length, user_id, null, ended from public.win_streaks
    union all
    select crew_id, 'most_titles', count(*)::int, count(*)::int, champion_id, null, max(month)
    from public.seasons where champion_id is not null and status <> 'cancelled'
    group by crew_id, champion_id
  )
  select distinct on (crew_id, record) crew_id, record, value, user_id, opponent_id, date
  from marks
  order by crew_id, record, sort desc, date, user_id;

create view public.trophies with (security_invoker = true) as
  select s.crew_id, s.id as season_id, s.month as date, s.champion_id as user_id,
    'champion' as badge
  from public.seasons s where s.champion_id is not null and s.status <> 'cancelled'
  union all
  select c.crew_id, c.season_id, c.end_date, c.winner, 'consolation'
  from public.challenges c
  where c.type = 'consolation' and c.status = 'completed' and c.winner is not null
    and exists (select 1 from public.seasons s where s.id = c.season_id and s.status <> 'cancelled')
  union all
  -- Best Crew Game record of a finished season; ties go to more points.
  select crew_id, season_id, month, user_id, 'crew_mvp'
  from (
    select distinct on (s.id) s.crew_id, s.id as season_id, s.month, sp.user_id
    from public.seasons s
    join public.season_players sp on sp.season_id = s.id and sp.status = 'active'
    where s.status = 'final' and sp.crew_w + sp.crew_l + sp.crew_t > 0
    order by s.id, (2 * sp.crew_w + sp.crew_t)::numeric / (sp.crew_w + sp.crew_l + sp.crew_t) desc,
      sp.points_for desc, sp.user_id
  ) mvp
  union all
  -- The first time a player strings together 7 days of 10,000 steps.
  select distinct on (crew_id, user_id) crew_id, season_id, date, user_id, 'streak_10k'
  from (
    select crew_id, season_id, user_id, date,
      count(*) over (partition by crew_id, user_id order by date
        range between interval '6 days' preceding and current row) as days
    from public.season_days where steps >= 10000
  ) w
  where days = 7;

revoke all on public.player_games, public.win_streaks, public.season_days, public.career_stats,
  public.head_to_head, public.record_book, public.trophies from anon, authenticated;
grant select on public.player_games, public.win_streaks, public.season_days, public.career_stats,
  public.head_to_head, public.record_book, public.trophies to authenticated;

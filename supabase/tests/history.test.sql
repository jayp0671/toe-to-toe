-- P3.4: two hand-built seasons; careers, head-to-head, records and trophies match hand-computed
-- values, outsiders see nothing, and a cancelled season counts for nothing.
begin;
select plan(9);

insert into auth.users (id, email)
select ('00000000-0000-4000-f500-' || lpad(n::text, 12, '0'))::uuid, 'h' || n || '@history.test'
from generate_series(1, 3) n;
insert into public.users (id, email, display_name, username, default_tz)
select ('00000000-0000-4000-f500-' || lpad(n::text, 12, '0'))::uuid, 'h' || n || '@history.test',
  'H' || n, 'history_h' || n, 'America/Halifax'
from generate_series(1, 3) n;
create temp table t as select public.crew_create(
  '00000000-0000-4000-f500-000000000001', 'History', 'HISTORY1') as crew,
  '00000000-0000-4000-f500-000000000001'::uuid as a,
  '00000000-0000-4000-f500-000000000002'::uuid as b;
grant select on t to authenticated;

insert into public.seasons (id, crew_id, month, start_date, status, champion_id)
select ('00000000-0000-4000-f600-00000000000' || n)::uuid, crew,
  make_date(2027, n, 1), make_date(2027, n, 1),
  case n when 3 then 'cancelled' else 'final' end::public.season_status, case n when 3 then null else a end
from t, generate_series(1, 3) n;
insert into public.season_players (season_id, user_id, home_tz, points_for, crew_w, crew_l)
select s.id, p.id, 'America/Halifax', p.pf, p.cw, p.cl
from public.seasons s, t,
  lateral (values (t.a, 30000, 3, 0), (t.b, 20000, 0, 3)) p (id, pf, cw, cl)
where s.crew_id = t.crew;

-- January: A wins, B wins, tie. February: A wins twice (one playoff). March is cancelled.
insert into public.games
  (season_id, date, phase, player_a, player_b, score_a, score_b, status, winner)
select ('00000000-0000-4000-f600-00000000000' || g.s)::uuid, g.d::date, g.phase, t.a, t.b,
  g.x, g.y, 'final', case when g.x > g.y then t.a when g.y > g.x then t.b end
from t, (values
  (1, '2027-01-01', 'regular', 12000, 9000),
  (1, '2027-01-02', 'regular', 8000, 11000),
  (1, '2027-01-03', 'regular', 7000, 7000),
  (2, '2027-02-01', 'regular', 10100, 10000),
  (2, '2027-02-26', 'playoff', 15000, 5000),
  (3, '2027-03-01', 'regular', 99000, 1)) g (s, d, phase, x, y);
-- A walks 10,000+ for eight straight days.
insert into public.daily_stats (user_id, local_date, home_tz, steps, status, locked_at)
select t.a, date '2027-01-01' + n, 'America/Halifax', 10000, 'locked', public.app_now()
from t, generate_series(0, 7) n;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f500-000000000001","role":"authenticated"}', true);
set local role authenticated;
select results_eq(
  $$select seasons, championships, wins, losses, ties, playoff_wins, playoff_losses, points_for,
      average_score, high_score, low_score, ten_k_days, longest_win_streak
    from public.career_stats c, t where c.user_id = t.a$$,
  $$values (2, 2, 2, 1, 1, 1, 0, 60000, 10420, 15000, 7000, 8, 2)$$, 'career of A');
select results_eq(
  $$select wins, losses, ties, points_for, points_against from public.head_to_head h, t
    where h.user_id = t.b and h.opponent_id = t.a$$,
  $$values (1, 3, 1, 42000, 52100)$$, 'head to head from B');
select results_eq(
  $$select record, value, date::text from public.record_book order by record$$,
  $$values ('biggest_blowout', 10000, '2027-02-26'), ('closest_game', 0, '2027-01-03'),
    ('highest_game', 15000, '2027-02-26'), ('most_titles', 2, '2027-02-01'),
    ('season_points', 30000, '2027-01-01'), ('win_streak', 2, '2027-02-26')$$, 'record book');
select results_eq(
  $$select badge, count(*)::int from public.trophies group by badge order by badge$$,
  $$values ('champion', 2), ('crew_mvp', 2), ('streak_10k', 1)$$, 'trophies');
select is((select date::text from public.trophies where badge = 'streak_10k'), '2027-01-07',
  'the streak badge dates from its seventh day');
select ok(not has_table_privilege('authenticated', 'public.career_stats', 'delete'), 'read only');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f500-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from public.career_stats), 0, 'outsider: no careers');
select is((select count(*)::int from public.record_book), 0, 'outsider: no records');
select is((select count(*)::int from public.trophies), 0, 'outsider: no trophies');

select * from finish();
rollback;

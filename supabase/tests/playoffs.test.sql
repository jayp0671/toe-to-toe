-- P3.1: the bracket writer is safe to repeat, drops Game 3 after 2-0 and keeps results, and the
-- Consolation Race is readable by the crew only.
begin;
select plan(11);

insert into auth.users (id, email)
select ('00000000-0000-4000-f300-' || lpad(n::text, 12, '0'))::uuid, 'p' || n || '@playoffs.test'
from generate_series(1, 5) n;
insert into public.users (id, email, display_name, username, default_tz)
select ('00000000-0000-4000-f300-' || lpad(n::text, 12, '0'))::uuid, 'p' || n || '@playoffs.test',
  'P' || n, 'playoffs_p' || n, 'America/Halifax'
from generate_series(1, 5) n;
create temp table t as select public.crew_create(
  '00000000-0000-4000-f300-000000000001', 'Playoffs', 'PLAYOFF1') as crew;
grant select on t to authenticated;
update public.app_config set test_mode = true, fake_now = '2027-01-29T16:00:00Z';
insert into public.seasons (id, crew_id, month, start_date, status, bracket_size)
select '00000000-0000-4000-f400-000000000001', crew, '2027-01-01', '2027-01-01', 'rest', 2 from t;
insert into public.season_players (season_id, user_id, home_tz)
select '00000000-0000-4000-f400-000000000001', id, 'America/Halifax' from public.users
where username like 'playoffs_p%';

create temp table doc as
with ids(a, b, c) as (values ('00000000-0000-4000-f300-000000000001',
  '00000000-0000-4000-f300-000000000002', '00000000-0000-4000-f300-000000000003'))
select jsonb_build_object(
  'seeds', jsonb_build_array(jsonb_build_object('seed', 1, 'playerId', a),
    jsonb_build_object('seed', 2, 'playerId', b)),
  'series', jsonb_build_array(jsonb_build_object('round', 2,
    'a', jsonb_build_object('seed', 1, 'playerId', a),
    'b', jsonb_build_object('seed', 2, 'playerId', b),
    'winsA', 0, 'winsB', 0, 'winner', null,
    'games', (select jsonb_agg(jsonb_build_object('date', d, 'result', null))
      from unnest(array['2027-01-29', '2027-01-30', '2027-01-31']) d))),
  'champion', null,
  'consolation', jsonb_build_object('winner', null,
    'entries', jsonb_build_array(jsonb_build_object('playerId', c, 'points', 0, 'rank', 1))),
  'finished', false) as d
from ids;

select public.season_apply_playoffs('00000000-0000-4000-f400-000000000001', d) from doc;
select public.season_apply_playoffs('00000000-0000-4000-f400-000000000001', d) from doc;
select is((select count(*)::int from public.games
  where season_id = '00000000-0000-4000-f400-000000000001'), 3, 'three games, once');
select is((select status::text from public.seasons
  where id = '00000000-0000-4000-f400-000000000001'), 'playoffs', 'playoffs have started');

-- 2-0: Game 3 goes, the champion is stored.
select public.season_apply_playoffs('00000000-0000-4000-f400-000000000001',
  jsonb_set(jsonb_set(d, '{series,0,games}',
      '[{"date":"2027-01-29","result":{"scoreA":2,"scoreB":1,"winner":"00000000-0000-4000-f300-000000000001"}},
        {"date":"2027-01-30","result":{"scoreA":2,"scoreB":1,"winner":"00000000-0000-4000-f300-000000000001"}}]'),
    '{champion}', '"00000000-0000-4000-f300-000000000001"'))
from doc;
select is((select count(*)::int from public.games
  where season_id = '00000000-0000-4000-f400-000000000001' and status = 'final'), 2, 'two finals');
select is((select count(*)::int from public.games
  where season_id = '00000000-0000-4000-f400-000000000001'), 2, 'Game 3 is not played');
select is((select champion_id::text from public.seasons
  where id = '00000000-0000-4000-f400-000000000001'),
  '00000000-0000-4000-f300-000000000001', 'champion stored');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f300-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.challenge_entries), 1, 'member reads the race');
select ok((select count(*) from public.season_audit_log
  where season_id = '00000000-0000-4000-f400-000000000001') > 0, 'member reads the season log');
select throws_ok($$update public.challenges set winner = gen_random_uuid()$$,
  '42501', null, 'clients cannot write challenges');
select throws_ok($$select public.season_apply_playoffs(gen_random_uuid(), '{}')$$,
  '42501', null, 'clients cannot write brackets');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f300-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.challenges), 0, 'outsider: no race');
select is((select count(*)::int from public.season_audit_log), 0, 'outsider: no log');

select * from finish();
rollback;

-- P2.4: season rows are readable by the crew only, writable by no client, and modifiers stay hidden
-- until 8 PM the night before in the reader's zone.
begin;
select plan(13);

insert into auth.users (id, email)
select ('00000000-0000-4000-f100-' || lpad(n::text, 12, '0'))::uuid, 's' || n || '@seasons.test'
from generate_series(1, 2) n;
insert into public.users (id, email, display_name, username, default_tz)
select ('00000000-0000-4000-f100-' || lpad(n::text, 12, '0'))::uuid, 's' || n || '@seasons.test',
  'S' || n, 'seasons_s' || n, 'America/Halifax'
from generate_series(1, 2) n;
create temp table t as select public.crew_create(
  '00000000-0000-4000-f100-000000000001', 'Seasons', 'SEASONS1') as crew;
grant select on t to authenticated;
insert into public.seasons (id, crew_id, month, start_date, draw_seed)
select '00000000-0000-4000-f200-000000000001', crew, '2027-01-01', '2027-01-01', 'secret' from t;
insert into public.modifiers (season_id, date, type)
values ('00000000-0000-4000-f200-000000000001', '2027-01-10', 'double_steps');
-- 7:59 PM in Halifax on Jan 9.
update public.app_config set test_mode = true, fake_now = '2027-01-09T23:59:00Z';

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f100-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select count(id)::int from public.seasons), 1, 'member reads the season');
select throws_ok('select draw_seed from public.seasons', '42501', null, 'the draw seed is hidden');
select throws_ok('select * from public.modifiers', '42501', null, 'modifiers table is closed');
select is((select count(*)::int from public.revealed_modifiers), 0, 'hidden before 8 PM');
select throws_ok($$insert into public.games (season_id, date, player_a, player_b)
  values ('00000000-0000-4000-f200-000000000001', '2027-01-01', gen_random_uuid(), gen_random_uuid())$$,
  '42501', null, 'clients cannot write games');
select throws_ok($$select public.season_publish('00000000-0000-4000-f200-000000000001', '[]', '[]')$$,
  '42501', null, 'clients cannot call lifecycle functions');
select throws_ok('select public.tick_days()', '42501', null, 'clients cannot run jobs');
reset role;
update public.app_config set fake_now = '2027-01-10T00:00:00Z';
set local role authenticated;
select is((select type from public.revealed_modifiers), 'double_steps', 'revealed at 8 PM');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f100-000000000002","role":"authenticated"}', true);
select is((select count(id)::int from public.seasons), 0, 'outsider: no season');
select is((select count(*)::int from public.revealed_modifiers), 0, 'outsider: no modifiers');

reset role;
-- The crew trigger and the frozen home zone.
select public.crew_join('00000000-0000-4000-f100-000000000002', 'SEASONS1');
insert into public.season_players (season_id, user_id, home_tz)
values ('00000000-0000-4000-f200-000000000001', '00000000-0000-4000-f100-000000000002', 'America/Vancouver');
insert into public.sync_keys (user_id, key_hash)
values ('00000000-0000-4000-f100-000000000002', repeat('a', 64));
select is((select home_tz from public.sync_auth(repeat('a', 64))), 'America/Halifax',
  'before the roster lock /sync uses the profile zone');
update public.seasons set rosters_locked_at = public.app_now(), status = 'live';
select is((select home_tz from public.sync_auth(repeat('a', 64))), 'America/Vancouver',
  'a locked season freezes the zone');
select public.crew_leave('00000000-0000-4000-f100-000000000002', (select crew from t));
select is((select status from public.season_players
  where user_id = '00000000-0000-4000-f100-000000000002'), 'inactive', 'leaving the crew leaves the season');

select * from finish();
rollback;

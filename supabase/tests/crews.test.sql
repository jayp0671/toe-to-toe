-- P1.3: outsiders see nothing, the 13th join is rejected, the commissioner role transfers.
begin;
select plan(13);

insert into auth.users (id, email)
select ('00000000-0000-4000-f000-' || lpad(n::text, 12, '0'))::uuid, 'c' || n || '@crews.test'
from generate_series(1, 14) n;
insert into public.users (id, email, display_name, username, default_tz)
select ('00000000-0000-4000-f000-' || lpad(n::text, 12, '0'))::uuid, 'c' || n || '@crews.test',
  'C' || n, 'crews_c' || n, 'America/Halifax'
from generate_series(1, 14) n;

create function pg_temp.u(n int) returns uuid language sql as
  $$ select ('00000000-0000-4000-f000-' || lpad(n::text, 12, '0'))::uuid $$;
create temp table t as select public.crew_create(pg_temp.u(1), 'Cap', 'CAPCODE1') as crew;
grant select on t to authenticated;

select is((select crew_tz from public.crews where id = (select crew from t)), 'America/Halifax',
  'the crew clock is the commissioner''s zone');
select is((select count(*)::int from generate_series(2, 12) n,
  lateral public.crew_join(pg_temp.u(n), 'CAPCODE1') j where j.result = 'joined'), 11, '12 fit');
select is((select result from public.crew_join(pg_temp.u(13), 'CAPCODE1')), 'full', '13th is rejected');
select is((select result from public.crew_join(pg_temp.u(2), 'CAPCODE1')), 'already_member', 'twice');
select is((select result from public.crew_join(pg_temp.u(13), 'NOPE')), 'bad_code', 'bad code');

update public.crew_members set joined_at = '2020-01-01' where user_id = pg_temp.u(5);
select is(public.crew_leave(pg_temp.u(1), (select crew from t)), 'left', 'commissioner leaves');
select is((select commissioner_id from public.crews where id = (select crew from t)), pg_temp.u(5),
  'the longest-tenured member takes over');
select is((select count(*)::int from public.audit_log where action = 'crew.commissioner_transfer'
  and after ->> 'commissioner_id' = pg_temp.u(5)::text), 1, 'logged');

select public.crew_create(pg_temp.u(14), 'Solo', 'SOLOCODE');
select is(public.crew_leave(pg_temp.u(14), (select id from public.crews where invite_code = 'SOLOCODE')),
  'last_member', 'the only member cannot leave');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f000-000000000014","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.crews where id = (select crew from t)), 0, 'outsider: no crew');
select is((select count(*)::int from public.crew_members where crew_id = (select crew from t)), 0,
  'outsider: no members');
select is((select count(*)::int from public.crew_last_synced((select crew from t))), 0,
  'outsider: no sync times');
select throws_ok($$select public.crew_join('00000000-0000-4000-f000-000000000014', 'CAPCODE1')$$,
  '42501', null, 'clients cannot call crew_join');

select * from finish();
rollback;

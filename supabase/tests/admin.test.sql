-- P3.5: only a flagged admin sees the overview, and no client can flag one.
begin;
select plan(5);
delete from public.invariant_runs;

insert into auth.users (id, email)
values ('00000000-0000-4000-f700-000000000001', 'admin@admin.test');
insert into public.users (id, email, display_name, username, default_tz)
values ('00000000-0000-4000-f700-000000000001', 'admin@admin.test', 'Boss', 'admin_boss',
  'America/Halifax');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f700-000000000001","role":"authenticated"}', true);
set local role authenticated;
select ok(public.admin_overview() is null, 'not an admin: nothing');
select throws_ok($$insert into public.app_admins values ('00000000-0000-4000-f700-000000000001')$$,
  '42501', null, 'cannot flag yourself');
select throws_ok('select * from public.invariant_runs', '42501', null, 'results are closed');
reset role;
insert into public.app_admins values ('00000000-0000-4000-f700-000000000001');
select public.record_invariant_run(1, '["a"]');
select public.record_invariant_run(1, '[]');
set local role authenticated;
select is(jsonb_array_length(public.admin_overview() -> 'invariants'), 1, 'one row a day');
select ok((public.admin_overview() ->> 'db_size_bytes')::bigint > 0, 'admin sees the database size');

select * from finish();
rollback;

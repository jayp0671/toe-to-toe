-- P1.6: deleting an account leaves no Health rows, keys or subscriptions behind.
begin;
select plan(5);

insert into auth.users (id, email) values
  ('00000000-0000-4000-aaaa-000000000001', 'gone@account.test'),
  ('00000000-0000-4000-aaaa-000000000002', 'stays@account.test');
insert into public.users (id, email, display_name, username, default_tz) values
  ('00000000-0000-4000-aaaa-000000000001', 'gone@account.test', 'Gone', 'acct_gone', 'America/New_York'),
  ('00000000-0000-4000-aaaa-000000000002', 'stays@account.test', 'Stays', 'acct_stays', 'America/New_York');
create temp table t as
  select public.crew_create('00000000-0000-4000-aaaa-000000000001', 'Acct', 'ACCTCODE') as crew;
select public.crew_join('00000000-0000-4000-aaaa-000000000002', 'ACCTCODE');
select public.crew_create('00000000-0000-4000-aaaa-000000000001', 'Solo', 'ACCTSOLO');

insert into public.sync_keys (user_id, key_hash) values
  ('00000000-0000-4000-aaaa-000000000001', repeat('a', 64));
insert into public.hours (user_id, hour_start_utc, steps) values
  ('00000000-0000-4000-aaaa-000000000001', '2027-01-11 15:00:00+00', 1);
insert into public.source_hours (user_id, hour_start_utc, source_name, steps) values
  ('00000000-0000-4000-aaaa-000000000001', '2027-01-11 15:00:00+00', 'iPhone', 1);
insert into public.daily_stats (user_id, local_date, home_tz, steps) values
  ('00000000-0000-4000-aaaa-000000000001', '2027-01-11', 'America/New_York', 1);
insert into public.push_subscriptions (endpoint, user_id, keys) values
  ('https://push.test/gone', '00000000-0000-4000-aaaa-000000000001', '{}');

select public.account_prepare_delete('00000000-0000-4000-aaaa-000000000001');
delete from auth.users where id = '00000000-0000-4000-aaaa-000000000001';

-- Every public table with a user_id column, so later tables are covered too.
create function pg_temp.orphans() returns bigint language plpgsql as $$
declare
  r record;
  n bigint;
  total bigint := 0;
begin
  for r in select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'user_id' loop
    execute format('select count(*) from public.%I where user_id = %L', r.table_name,
      '00000000-0000-4000-aaaa-000000000001') into n;
    total := total + n;
  end loop;
  return total;
end;
$$;

select is(pg_temp.orphans(), 0::bigint, 'no rows left for the deleted user');
select is((select count(*)::int from public.users where email = 'gone@account.test'), 0, 'profile gone');
select is((select commissioner_id from public.crews where id = (select crew from t)),
  '00000000-0000-4000-aaaa-000000000002'::uuid, 'the shared crew was handed over');
select is((select count(*)::int from public.crews where invite_code = 'ACCTSOLO'), 0, 'solo crew removed');
select is((select count(*)::int from public.audit_log where action = 'crew.commissioner_transfer'
  and actor is null and after ->> 'crew_id' = (select crew::text from t)), 1, 'the audit entry stays, anonymized');

select * from finish();
rollback;

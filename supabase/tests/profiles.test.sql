-- P1.2: a user creates only their own profile.
begin;
select plan(6);

insert into auth.users (id, email) values
  ('00000000-0000-4000-e000-00000000000a', 'new@profile.test'),
  ('00000000-0000-4000-e000-00000000000b', 'other@profile.test');

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-e000-00000000000a","role":"authenticated","email":"new@profile.test"}', true);
set local role authenticated;

select throws_ok($$insert into public.users (id, email, display_name, username, default_tz)
  values ('00000000-0000-4000-e000-00000000000b', 'other@profile.test', 'X', 'pr_other', 'America/New_York')$$,
  '42501', null, 'cannot create someone else''s profile');
select throws_ok($$insert into public.users (id, email, display_name, username, default_tz)
  values ('00000000-0000-4000-e000-00000000000a', 'other2@profile.test', 'X', 'pr_new', 'America/New_York')$$,
  '42501', null, 'cannot claim another email');
select throws_ok($$insert into public.users (id, email, display_name, username, default_tz)
  values ('00000000-0000-4000-e000-00000000000a', 'new@profile.test', 'X', 'Bad Name', 'America/New_York')$$,
  '23514', null, 'username format is checked');
select lives_ok($$insert into public.users (id, email, display_name, username, default_tz)
  values ('00000000-0000-4000-e000-00000000000a', 'new@profile.test', 'New', 'pr_new', 'America/Halifax')$$,
  'can create own profile');
select throws_ok($$update public.users set username = 'jay' where id = '00000000-0000-4000-e000-00000000000a'$$,
  '23505', null, 'username is unique');
select lives_ok($$update public.users set display_name = 'Newer' where id = '00000000-0000-4000-e000-00000000000a'$$,
  'can edit own profile');

select * from finish();
rollback;

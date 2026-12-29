-- P4.4: reviews are written only by the service role; the queue is closed to clients.
begin;
select plan(11);

select ok(not has_table_privilege('authenticated', 'public.day_flags', 'insert'), 'no flag inserts');
select ok(not has_table_privilege('authenticated', 'public.day_flags', 'update'), 'no flag updates');
select ok(not has_table_privilege('authenticated', 'public.review_votes', 'insert'),
  'votes go through /api');
select ok(not has_table_privilege('authenticated', 'public.notification_queue', 'select'),
  'the notification queue is closed');
select ok(not has_table_privilege('authenticated', 'public.game_leads', 'select'),
  'lead tracking is closed');
select ok(not has_function_privilege('authenticated', 'public.review_close(uuid, boolean)', 'execute'),
  'clients cannot close a review');
select ok(not has_function_privilege('authenticated', 'public.review_vote(uuid, uuid, text)', 'execute'),
  'clients cannot vote as someone else');
select policies_are('public', 'day_flags', array['day_flags_select']);

select ok(not has_table_privilege('authenticated', 'public.comments', 'insert'),
  'comments go through /api');
select ok(not has_table_privilege('authenticated', 'public.nudges', 'insert'), 'no direct nudges');
select policies_are('public', 'comments', array['comments_select', 'comments_delete']);

select * from finish();
rollback;

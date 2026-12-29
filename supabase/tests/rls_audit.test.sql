-- P6.1 RLS audit over every table, view and client-callable function. Row-by-row behavior is proven
-- in the per-feature tests; this file fails when anything new is exposed without being listed here.
begin;
select plan(7);

select is_empty($$
  select relname::text from pg_class
  where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity
$$, 'every table has row level security');

select is_empty($$
  select c.relname::text from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm')
    and (has_any_column_privilege('anon', c.oid, 'select,insert,update')
      or has_table_privilege('anon', c.oid, 'delete'))
$$, 'signed-out visitors can touch no table or view');

select is_empty($$
  select relname::text from pg_class
  where relnamespace = 'public'::regnamespace and relkind = 'v'
    and not coalesce(reloptions::text ~ '(security_invoker|security_barrier)=true', false)
$$, 'every view applies the caller''s policies or is a barrier view');

select results_eq($$
  select x::text collate "default" from (
  select c.relname::text from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and not has_any_column_privilege('authenticated', c.oid, 'select')
  order by c.relname collate "C") t(x)
$$, array['app_admins',
  'app_config',
  'audit_log',
  'game_leads',
  'invariant_runs',
  'invite_misses',
  'modifiers',
  'notification_queue',
  'nudges',
  'source_hours',
  'sync_keys',
  'sync_log'], 'tables signed-in players cannot read');

select results_eq($$
  select x::text collate "default" from (
  select c.relname::text || ':' || a.priv
  from pg_class c, (values ('insert'), ('update'), ('delete')) a(priv)
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
    and case when a.priv = 'delete' then has_table_privilege('authenticated', c.oid, a.priv)
      else has_any_column_privilege('authenticated', c.oid, a.priv) end
  order by 1) t(x)
$$, array['comments:delete',
  'phase0_checks:insert',
  'phase0_checks:update',
  'users:insert',
  'users:update'], 'tables signed-in players can write');

select results_eq($$
  select x::text collate "default" from (
  select tablename::text || ':' || cmd || ':' || policyname from pg_policies
  where schemaname = 'public' order by 1) t(x)
$$, array['byes:SELECT:byes_select',
  'challenge_days:SELECT:challenge_days_select',
  'challenge_entries:SELECT:challenge_entries_select',
  'challenges:SELECT:challenges_select',
  'comments:DELETE:comments_delete',
  'comments:SELECT:comments_select',
  'crew_games:SELECT:crew_games_select',
  'crew_members:SELECT:crew_members_select_member',
  'crews:SELECT:crews_select_member',
  'daily_stats:SELECT:daily_stats_select_crew',
  'day_flags:SELECT:day_flags_select',
  'games:SELECT:games_select',
  'hours:SELECT:hours_select_crew',
  'journey_days:SELECT:journey_days_select',
  'journey_milestones:SELECT:journey_milestones_select',
  'journeys:SELECT:journeys_select',
  'phase0_checks:INSERT:phase0_checks_insert_own',
  'phase0_checks:SELECT:phase0_checks_select_own',
  'phase0_checks:UPDATE:phase0_checks_update_own',
  'playoff_series:SELECT:playoff_series_select',
  'push_subscriptions:SELECT:push_subscriptions_select_own',
  'review_votes:SELECT:review_votes_select',
  'season_players:SELECT:season_players_select',
  'seasons:SELECT:seasons_select',
  'users:INSERT:users_insert_own',
  'users:SELECT:users_select_crew',
  'users:UPDATE:users_update_own'], 'the policy list');

select results_eq($$
  select x::text collate "default" from (
  select p.proname::text from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and has_function_privilege('authenticated', p.oid, 'execute')
  order by p.proname collate "C") t(x)
$$, array['admin_overview',
  'app_now',
  'crew_last_synced',
  'journey_meters',
  'journey_totals',
  'my_sync_status'], 'functions signed-in players can call');

select * from finish();
rollback;

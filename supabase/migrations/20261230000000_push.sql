-- P4.1/P4.2: notification queue and the data the planner reads (docs/PLAN.md §9). Service role only.

create table public.notification_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  type text not null,
  -- One notification per user per thing: running a job again adds nothing.
  dedupe_key text not null,
  title text not null,
  body text not null,
  url text not null,
  due_at_utc timestamptz not null,
  created_at timestamptz not null default public.app_now(),
  sent_at timestamptz,
  unique (user_id, dedupe_key)
);
create index notification_queue_unsent_idx on public.notification_queue (due_at_utc)
  where sent_at is null;
revoke all on table public.notification_queue from anon, authenticated;
alter table public.notification_queue enable row level security;

-- Who was ahead in a game when we last looked, for "Opponent took the lead".
create table public.game_leads (
  game_id uuid primary key references public.games (id) on delete cascade,
  leader uuid not null
);
revoke all on table public.game_leads from anon, authenticated;
alter table public.game_leads enable row level security;

-- Sends everything due: each row is claimed once, so two runs never send it twice.
create function public.notification_claim_due()
returns setof public.notification_queue
language sql
security definer
set search_path = ''
as $$
  update public.notification_queue q set sent_at = public.app_now()
  where q.sent_at is null and q.due_at_utc <= public.app_now()
  returning q.*;
$$;

-- The seasons that can still notify someone: all of them, or those of one player.
create function public.notify_season_ids(p_user_id uuid default null)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id from public.seasons s
  where (s.status in ('scheduled', 'live', 'rest', 'playoffs')
      -- A finished season still owes its last results.
      or (s.status = 'final'
        and public.app_now() < s.month + interval '1 month' + interval '3 days'))
    and (p_user_id is null or exists (select 1 from public.season_players sp
      where sp.season_id = s.id and sp.user_id = p_user_id));
$$;

-- One season as the notification planner sees it.
create function public.notify_data(p_season_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with s as (select * from public.seasons where id = p_season_id),
  today as (select (public.app_now() at time zone 'UTC')::date as d)
  select jsonb_build_object(
    'now', public.app_now(),
    'month', s.month,
    'status', s.status,
    'bracket_size', s.bracket_size,
    'crew_game_on', s.crew_game_on,
    'scoring_config', s.scoring_config,
    'players', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', sp.user_id, 'name', coalesce(u.display_name, 'Former player'), 'tz', sp.home_tz,
        'inactive_from', sp.inactive_from, 'rank', sp.rank,
        'h2h_w', sp.h2h_w, 'h2h_l', sp.h2h_l, 'h2h_t', sp.h2h_t,
        'crew_w', sp.crew_w, 'crew_l', sp.crew_l, 'crew_t', sp.crew_t,
        'last_sync_at', (select max(l.synced_at) from public.sync_log l
          where l.user_id = sp.user_id)) order by sp.user_id), '[]')
      from public.season_players sp
      left join public.users u on u.id = sp.user_id
      where sp.season_id = s.id),
    'games', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', g.id, 'date', g.date, 'a', g.player_a, 'b', g.player_b, 'status', g.status,
        'score_a', g.score_a, 'score_b', g.score_b, 'winner', g.winner,
        'is_forfeit', g.is_forfeit,
        'leader', (select l.leader from public.game_leads l where l.game_id = g.id))
        order by g.date, g.id), '[]')
      from public.games g where g.season_id = s.id),
    'dates', (select coalesce(jsonb_agg(x.date order by x.date), '[]') from (
        select g.date from public.games g where g.season_id = s.id and g.phase = 'regular'
        union select b.date from public.byes b where b.season_id = s.id) x),
    'playoff_dates', (select coalesce(jsonb_agg(p order by p), '[]')
      from private.playoff_dates(s.month, s.bracket_size) p),
    'modifiers', (select coalesce(jsonb_object_agg(m.date, m.type), '{}')
      from public.modifiers m where m.season_id = s.id),
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', d.user_id, 'date', d.local_date, 'steps', d.steps, 'flights', d.flights,
        'voided', d.status = 'voided',
        'hours', (select coalesce(jsonb_agg(jsonb_build_object(
              'hourStartUtc', h.hour_start_utc, 'steps', h.steps,
              'localHour', extract(hour from h.hour_start_utc at time zone d.home_tz)::int)), '[]')
          from public.hours h
          where h.user_id = d.user_id
            and h.hour_start_utc >= d.local_date::timestamp at time zone d.home_tz
            and h.hour_start_utc < (d.local_date + 1)::timestamp at time zone d.home_tz))), '[]')
      from public.daily_stats d
      join public.season_players sp on sp.season_id = s.id and sp.user_id = d.user_id
      cross join today t
      where d.local_date between t.d - 2 and t.d + 1),
    'lead_sent', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', q.user_id, 'game_id', split_part(q.dedupe_key, ':', 2),
        'at', q.created_at)), '[]')
      from public.notification_queue q
      join public.season_players sp on sp.season_id = s.id and sp.user_id = q.user_id
      where q.type = 'lead_change' and q.created_at > public.app_now() - interval '1 hour')
  )
  from s;
$$;

revoke all on function
  public.notification_claim_due(),
  public.notify_season_ids(uuid),
  public.notify_data(uuid)
from public, anon, authenticated;
grant execute on function
  public.notification_claim_due(),
  public.notify_season_ids(uuid),
  public.notify_data(uuid)
to service_role;

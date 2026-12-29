-- P4.5: reactions, trash talk and nudges (docs/PLAN.md §7.4). Written through /api; a player may
-- delete their own comments.

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null check (kind in ('reaction', 'text')),
  body text not null check (char_length(body) between 1 and 140),
  created_at timestamptz not null default public.app_now()
);
create index comments_game_id_idx on public.comments (game_id, created_at);
-- One of each emoji per player per game.
create unique index comments_reaction_once on public.comments (game_id, user_id, body)
  where kind = 'reaction';

create table public.nudges (
  from_id uuid not null references public.users (id) on delete cascade,
  to_id uuid not null references public.users (id) on delete cascade,
  -- The sender's home-zone date.
  day date not null,
  primary key (from_id, to_id, day)
);

revoke all on table public.comments, public.nudges from anon, authenticated;
alter table public.comments enable row level security;
alter table public.nudges enable row level security;
grant select, delete on public.comments to authenticated;

create policy comments_select on public.comments
  for select to authenticated using (game_id in (
    select g.id from public.games g where g.season_id in (select private.my_season_ids())));
create policy comments_delete on public.comments
  for delete to authenticated using (user_id = (select auth.uid()));
alter publication supabase_realtime add table public.comments;

-- result: ok | not_found
create function public.comment_add(p_user_id uuid, p_game_id uuid, p_kind text, p_body text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.games g
    join public.seasons s on s.id = g.season_id
    where g.id = p_game_id and private.is_member(s.crew_id, p_user_id)) then
    return 'not_found';
  end if;
  insert into public.comments (game_id, user_id, kind, body)
  values (p_game_id, p_user_id, p_kind, p_body)
  on conflict do nothing;
  return 'ok';
end;
$$;

-- One nudge per friend per day, queued as a push. result: ok | not_found | already
create function public.nudge_send(p_from uuid, p_to uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.users;
  v_to public.users;
  v_day date;
  v_steps integer;
begin
  select * into v_from from public.users u where u.id = p_from;
  select * into v_to from public.users u where u.id = p_to;
  if v_from.id is null or v_to.id is null or p_from = p_to or not exists (
    select 1 from public.crew_members a
    join public.crew_members b on b.crew_id = a.crew_id and b.user_id = p_to and b.status = 'active'
    where a.user_id = p_from and a.status = 'active') then
    return 'not_found';
  end if;
  v_day := (public.app_now() at time zone v_from.default_tz)::date;
  insert into public.nudges (from_id, to_id, day) values (p_from, p_to, v_day)
  on conflict do nothing;
  if not found then
    return 'already';
  end if;
  select coalesce(max(d.steps), 0) into v_steps from public.daily_stats d
  where d.user_id = p_to and d.local_date = (public.app_now() at time zone v_to.default_tz)::date;
  insert into public.notification_queue
    (user_id, type, dedupe_key, title, body, url, due_at_utc)
  values (p_to, 'nudge', 'nudge:' || p_from || ':' || v_day, 'Toe to Toe',
    v_from.display_name || ' nudged you'
      || case when v_steps < 10000
        then ': ' || to_char(10000 - v_steps, 'FM99,999') || ' steps from 10K 👀'
        else ' 👀' end,
    '/', public.app_now())
  on conflict do nothing;
  return 'ok';
end;
$$;

revoke all on function
  public.comment_add(uuid, uuid, text, text),
  public.nudge_send(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.comment_add(uuid, uuid, text, text),
  public.nudge_send(uuid, uuid)
to service_role;

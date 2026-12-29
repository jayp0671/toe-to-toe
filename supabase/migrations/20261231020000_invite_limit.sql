-- P6.1 abuse limit: wrong invite codes per signed-in user. Not a game rule. Only the API (service
-- role) reads or writes it.
create table public.invite_misses (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default public.app_now()
);
create index invite_misses_user on public.invite_misses (user_id, at);
alter table public.invite_misses enable row level security;
revoke all on public.invite_misses from anon, authenticated;

-- True once a user has entered 10 wrong codes in the past hour.
create function public.invite_blocked(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) >= 10 from public.invite_misses m
  where m.user_id = p_user_id and m.at > public.app_now() - interval '1 hour';
$$;

create function public.invite_miss(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.invite_misses where user_id = p_user_id and at <= public.app_now() - interval '1 hour';
  insert into public.invite_misses (user_id) values (p_user_id);
$$;

revoke all on function public.invite_blocked(uuid), public.invite_miss(uuid)
from public, anon, authenticated;
grant execute on function public.invite_blocked(uuid), public.invite_miss(uuid) to service_role;

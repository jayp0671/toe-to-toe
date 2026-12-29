-- P1.4: resumable onboarding progress and Web Push subscriptions (docs/PLAN.md §12.1, §13, B7).

alter table public.users add column onboarding_step text not null default 'crew'
  check (onboarding_step in ('crew', 'notifications', 'sync', 'automations', 'verify', 'done'));
grant update (onboarding_step) on table public.users to authenticated;

-- One row per device. Written only by /api (service role), so clients have no access.
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  keys jsonb not null,
  prefs jsonb not null default '{}',
  created_at timestamptz not null default public.app_now()
);
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);
revoke all on table public.push_subscriptions from anon, authenticated;
alter table public.push_subscriptions enable row level security;

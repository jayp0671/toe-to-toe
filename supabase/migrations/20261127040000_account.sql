-- P1.6: account deletion and notification preferences (docs/PLAN.md §9, §14).

-- A player reads their own devices' preferences; writes go through /api.
grant select (endpoint, user_id, prefs) on table public.push_subscriptions to authenticated;
create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Before the auth user is deleted: hand over or remove the crews that point at them. Everything
-- else (Health rows, keys, subscriptions, memberships) goes with the user by cascade.
-- Audit log rows stay, with actor set to null. A crew with no one else left is removed.
create function public.account_prepare_delete(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_crew uuid;
begin
  for v_crew in
    select m.crew_id from public.crew_members m where m.user_id = p_user_id and m.status = 'active'
  loop
    if public.crew_leave(p_user_id, v_crew) = 'last_member' then
      delete from public.crews c where c.id = v_crew;
    end if;
  end loop;
end;
$$;
revoke all on function public.account_prepare_delete(uuid) from public, anon, authenticated;
grant execute on function public.account_prepare_delete(uuid) to service_role;

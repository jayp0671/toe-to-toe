-- P3.3: commissioner powers after the start (docs/PLAN.md §5.8) and the season's public audit log.

-- audit_log itself stays closed. This view (runs as its owner) shows a crew its seasons' entries.
create view public.season_audit_log
with (security_barrier = true)
as
  select a.id, a.season_id, a.actor, a.action, a.before, a.after, a.at
  from public.audit_log a
  where a.season_id in (select private.my_season_ids());
revoke all on public.season_audit_log from anon, authenticated;
grant select on public.season_audit_log to authenticated;

-- result: ok | not_found | forbidden | closed
create function public.season_remove_player(p_actor uuid, p_season_id uuid, p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.id is null or not private.is_member(v_season.crew_id, p_actor) then
    return 'not_found';
  end if;
  if not exists (select 1 from public.crews c
    where c.id = v_season.crew_id and c.commissioner_id = p_actor) then
    return 'forbidden';
  end if;
  if v_season.status in ('final', 'cancelled') then
    return 'closed';
  end if;
  if not private.drop_player(p_user_id, v_season) then
    return 'not_found';
  end if;
  insert into public.audit_log (season_id, actor, action, after)
  values (p_season_id, p_actor, 'season.remove_player', jsonb_build_object('user_id', p_user_id));
  return 'ok';
end;
$$;

-- Kept in history marked Cancelled; no champion.
-- result: ok | not_found | forbidden | closed
create function public.season_cancel(p_actor uuid, p_season_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
begin
  select * into v_season from public.seasons s where s.id = p_season_id for update;
  if v_season.id is null or not private.is_member(v_season.crew_id, p_actor) then
    return 'not_found';
  end if;
  if not exists (select 1 from public.crews c
    where c.id = v_season.crew_id and c.commissioner_id = p_actor) then
    return 'forbidden';
  end if;
  if v_season.status in ('final', 'cancelled') or v_season.champion_id is not null then
    return 'closed';
  end if;
  update public.seasons s set status = 'cancelled' where s.id = p_season_id;
  insert into public.audit_log (season_id, actor, action, before)
  values (p_season_id, p_actor, 'season.cancelled',
    jsonb_build_object('status', v_season.status));
  return 'ok';
end;
$$;

revoke all on function
  public.season_remove_player(uuid, uuid, uuid), public.season_cancel(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.season_remove_player(uuid, uuid, uuid), public.season_cancel(uuid, uuid)
to service_role;

-- P1.3: create, join and leave crews (docs/PLAN.md §2, §5.8, Appendix A6). Service role only:
-- /api calls these for the signed-in user.

-- Avatar/chart color, assigned at crew join (Appendix B2): 0–9.
alter table public.crew_members add column color smallint not null default 0 check (color between 0 and 9);

-- The least used color in the crew, lowest first.
create function private.next_color(p_crew_id uuid)
returns smallint
language sql
stable
set search_path = ''
as $$
  select c::smallint
  from generate_series(0, 9) c
  left join public.crew_members m on m.crew_id = p_crew_id and m.color = c and m.status = 'active'
  group by c
  order by count(m.user_id), c
  limit 1;
$$;

create function public.crew_create(p_user_id uuid, p_name text, p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_crew uuid;
begin
  -- The crew clock starts as the commissioner's zone (PLAN §4).
  insert into public.crews (name, invite_code, commissioner_id, crew_tz)
  select p_name, p_invite_code, u.id, u.default_tz from public.users u where u.id = p_user_id
  returning id into v_crew;
  if v_crew is null then
    raise foreign_key_violation using message = 'no profile';
  end if;
  insert into public.crew_members (crew_id, user_id, role) values (v_crew, p_user_id, 'commissioner');
  return v_crew;
end;
$$;

-- result: joined | bad_code | already_member | full | removed
create function public.crew_join(p_user_id uuid, p_invite_code text)
returns table (result text, crew_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_crew uuid;
  v_status text;
begin
  -- Locking the crew row serializes joins, so two cannot both take the 12th place.
  select c.id into v_crew from public.crews c where c.invite_code = p_invite_code for update;
  if v_crew is null then
    return query select 'bad_code', null::uuid;
    return;
  end if;
  select m.status into v_status from public.crew_members m
  where m.crew_id = v_crew and m.user_id = p_user_id;
  if v_status = 'active' then
    return query select 'already_member', v_crew;
  elsif v_status = 'removed' then
    return query select 'removed', null::uuid;
  elsif (select count(*) from public.crew_members m where m.crew_id = v_crew and m.status = 'active') >= 12 then
    return query select 'full', null::uuid;
  else
    -- Rejoining restarts tenure.
    insert into public.crew_members as t (crew_id, user_id, color)
    values (v_crew, p_user_id, private.next_color(v_crew))
    on conflict on constraint crew_members_pkey do update
    set status = 'active', role = 'member', joined_at = public.app_now(), color = excluded.color;
    return query select 'joined', v_crew;
  end if;
end;
$$;

-- result: left | not_member | last_member
create function public.crew_leave(p_user_id uuid, p_crew_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_next uuid;
begin
  perform 1 from public.crews c where c.id = p_crew_id for update;
  select m.role into v_role from public.crew_members m
  where m.crew_id = p_crew_id and m.user_id = p_user_id and m.status = 'active';
  if v_role is null then
    return 'not_member';
  end if;

  if v_role = 'commissioner' then
    -- The longest-tenured remaining member takes over (PLAN §5.8).
    select m.user_id into v_next from public.crew_members m
    where m.crew_id = p_crew_id and m.user_id <> p_user_id and m.status = 'active'
    order by m.joined_at, m.user_id
    limit 1;
    if v_next is null then
      return 'last_member';
    end if;
  end if;

  update public.crew_members m set status = 'left', role = 'member'
  where m.crew_id = p_crew_id and m.user_id = p_user_id;

  if v_next is not null then
    update public.crew_members m set role = 'commissioner'
    where m.crew_id = p_crew_id and m.user_id = v_next;
    update public.crews c set commissioner_id = v_next where c.id = p_crew_id;
    insert into public.audit_log (actor, action, before, after)
    values (p_user_id, 'crew.commissioner_transfer',
      jsonb_build_object('crew_id', p_crew_id, 'commissioner_id', p_user_id),
      jsonb_build_object('crew_id', p_crew_id, 'commissioner_id', v_next));
  end if;
  return 'left';
end;
$$;

revoke all on function
  private.next_color(uuid),
  public.crew_create(uuid, text, text),
  public.crew_join(uuid, text),
  public.crew_leave(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.crew_create(uuid, text, text),
  public.crew_join(uuid, text),
  public.crew_leave(uuid, uuid)
to service_role;

-- "Last synced" for the Crew screen. sync_keys stays closed; this returns only the sync time, and
-- only to active members of that crew.
create function public.crew_last_synced(p_crew_id uuid)
returns table (user_id uuid, last_sync_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, k.last_used_at
  from public.crew_members m
  left join public.sync_keys k on k.user_id = m.user_id
  where m.crew_id = p_crew_id and m.status = 'active'
    and p_crew_id in (select private.my_crew_ids());
$$;
revoke all on function public.crew_last_synced(uuid) from public, anon;
grant execute on function public.crew_last_synced(uuid) to authenticated;

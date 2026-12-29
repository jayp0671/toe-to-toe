-- P7.2: First to X, Personal Best, Team Battle and Survival (docs/PLAN.md §7.2).

alter table public.challenges
  drop constraint challenges_type_check,
  add constraint challenges_type_check check (type in ('race', 'king_of_the_hill', 'consolation',
    'first_to_x', 'personal_best', 'team_battle', 'survival')),
  -- The target, minimum and lives. Frozen at creation, like config.
  add column rules jsonb not null default '{}';

alter table public.challenge_entries
  add column team smallint check (team in (1, 2)),
  add column lives smallint;

create or replace function private.challenge_name(p_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'race' then 'Race' when 'king_of_the_hill' then 'King of the Hill'
    when 'first_to_x' then 'First to X' when 'personal_best' then 'Personal Best'
    when 'team_battle' then 'Team Battle' when 'survival' then 'Survival'
    else 'Consolation Race' end;
$$;

drop function public.challenge_create(uuid, uuid, text, uuid[], date, integer, jsonb);

-- result: ok | forbidden | bad_dates | bad_invitees | bad_rules
create function public.challenge_create(
  p_user_id uuid, p_crew_id uuid, p_type text, p_invitees uuid[], p_start date, p_days integer,
  p_config jsonb, p_rules jsonb default '{}', p_team_two uuid[] default '{}')
returns table (result text, challenge_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user public.users;
  v_today date;
  v_id uuid;
  v_invitees uuid[];
begin
  select * into v_user from public.users u where u.id = p_user_id;
  if v_user.id is null or not private.is_member(p_crew_id, p_user_id) then
    return query select 'forbidden', null::uuid;
    return;
  end if;
  v_today := (public.app_now() at time zone v_user.default_tz)::date;
  if p_type not in ('race', 'king_of_the_hill', 'first_to_x', 'personal_best', 'team_battle',
       'survival')
     or p_days not between 1 and 14 or p_start < v_today or p_start > v_today + 30 then
    return query select 'bad_dates', null::uuid;
    return;
  end if;
  select array_agg(distinct i) into v_invitees from unnest(p_invitees) i where i <> p_user_id;
  if v_invitees is null or exists (
    select 1 from unnest(v_invitees) i where not private.is_member(p_crew_id, i)) then
    return query select 'bad_invitees', null::uuid;
    return;
  end if;
  -- First to X needs a target; a second team needs someone invited on it.
  if (p_type = 'first_to_x' and p_rules -> 'target' is null)
     or (p_type = 'team_battle' and not (p_team_two && v_invitees)) then
    return query select 'bad_rules', null::uuid;
    return;
  end if;

  insert into public.challenges
    (crew_id, type, config, rules, start_date, end_date, status, creator_id)
  values (p_crew_id, p_type, p_config, p_rules, p_start, p_start + p_days - 1,
    case when p_start > v_today then 'upcoming' else 'active' end, p_user_id)
  returning id into v_id;
  insert into public.challenge_entries (challenge_id, user_id, status, home_tz, team)
  values (v_id, p_user_id, 'accepted', v_user.default_tz,
    case when p_type = 'team_battle' then 1 end);
  insert into public.challenge_entries (challenge_id, user_id, status, team)
  select v_id, i, 'invited',
    case when p_type = 'team_battle' then case when i = any (p_team_two) then 2 else 1 end end
  from unnest(v_invitees) i;

  insert into public.notification_queue
    (user_id, type, dedupe_key, title, body, url, due_at_utc)
  select i, 'challenge', 'challenge:invite:' || v_id, 'Toe to Toe',
    v_user.display_name || ' challenged you: ' || p_days || '-day '
      || private.challenge_name(p_type) || '. Join by ' || to_char(p_start, 'Mon FMDD') || '.',
    '/challenges/' || v_id, public.app_now()
  from unnest(v_invitees) i
  on conflict do nothing;
  return query select 'ok', v_id;
end;
$$;

revoke all on function
  public.challenge_create(uuid, uuid, text, uuid[], date, integer, jsonb, jsonb, uuid[])
from public, anon, authenticated;
grant execute on function
  public.challenge_create(uuid, uuid, text, uuid[], date, integer, jsonb, jsonb, uuid[])
to service_role;

-- As before, plus lives.
create or replace function public.challenge_apply(
  p_challenge_id uuid, p_status text, p_entries jsonb, p_days jsonb, p_winners uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.challenges;
  v_name text;
  v_winners text;
begin
  select * into v_challenge from public.challenges c where c.id = p_challenge_id for update;
  if v_challenge.id is null or v_challenge.status = 'completed' then
    return;
  end if;
  v_name := private.challenge_name(v_challenge.type);

  update public.challenge_entries e
  set points = x.points, steps = x.steps, crowns = x.crowns, rank = x.rank, lives = x.lives
  from jsonb_to_recordset(p_entries)
    as x ("playerId" uuid, points integer, steps integer, crowns smallint, rank smallint,
      lives smallint)
  where e.challenge_id = p_challenge_id and e.user_id = x."playerId";

  delete from public.challenge_days d where d.challenge_id = p_challenge_id;
  insert into public.challenge_days (challenge_id, user_id, date, points, steps, crown)
  select p_challenge_id, x."playerId", x.date, x.points, x.steps, x.crown
  from jsonb_to_recordset(p_days)
    as x ("playerId" uuid, date date, points integer, steps integer, crown boolean);

  update public.challenges c
  set status = p_status,
    winner = case when p_status = 'completed' and cardinality(p_winners) = 1 then p_winners[1] end
  where c.id = p_challenge_id;

  if p_status = v_challenge.status then
    return;
  end if;
  select string_agg(u.display_name, ' and ' order by u.display_name) into v_winners
  from public.users u where u.id = any (p_winners);
  insert into public.notification_queue
    (user_id, type, dedupe_key, title, body, url, due_at_utc)
  select e.user_id, 'challenge', 'challenge:' || p_status || ':' || p_challenge_id, 'Toe to Toe',
    case when p_status = 'active' then 'Your ' || v_name || ' is on.'
      when v_winners is null then 'Your ' || v_name || ' ended with no winner.'
      else v_winners || ' won the ' || v_name || ' 🏆' end,
    '/challenges/' || p_challenge_id, public.app_now()
  from public.challenge_entries e
  join public.users u on u.id = e.user_id
  where e.challenge_id = p_challenge_id and e.status = 'accepted' and e.left_on is null
  on conflict do nothing;
end;
$$;

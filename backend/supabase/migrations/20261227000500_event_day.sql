-- Check-in, roles, and the admin's team tools.

create function private.check_in(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k public.tickets; first_time boolean;
begin
  if not (private.has_role('volunteer') or private.is_admin()) then raise exception 'Only volunteers and admins can check people in.'; end if;
  select x.* into k from public.tickets x join public.teams t on t.id = x.team_id where x.token = lower(btrim(p_token)) and t.status = 'confirmed';
  if not found then raise exception 'This ticket is not valid.'; end if;
  insert into public.checkins (user_id, checked_in_by) values (k.user_id, auth.uid()) on conflict do nothing;
  first_time := found;
  return (select jsonb_build_object('name', p.full_name, 'team', t.name, 'already', not first_time, 'checked_in_at', c.checked_in_at)
          from public.profiles p join public.checkins c on c.user_id = p.user_id join public.teams t on t.id = k.team_id where p.user_id = k.user_id);
end $$;

create function private.undo_check_in(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  delete from public.checkins where user_id = p_user;
  if not found then raise exception 'They are not checked in.'; end if;
  perform private.log('undo check-in', p_user::text);
end $$;

create function private.set_role(p_user uuid, p_role public.app_role, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_on then
    if p_role = 'evaluator' and exists (select 1 from public.team_members m join public.teams t on t.id = m.team_id where m.user_id = p_user and t.status <> 'cancelled') then
      raise exception 'This person is in a team, so they cannot be an evaluator.';
    end if;
    insert into public.user_roles (user_id, role, granted_by) values (p_user, p_role, auth.uid()) on conflict do nothing;
  else
    perform 1 from public.user_roles where role = 'admin' for update;
    if p_role = 'admin' and not exists (select 1 from public.user_roles where role = 'admin' and user_id <> p_user) then raise exception 'There must be at least one admin.'; end if;
    delete from public.user_roles where user_id = p_user and role = p_role;
  end if;
end $$;

create function private.set_team_status(p_team uuid, p_status public.team_status, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.teams;
begin
  perform private.require_admin();
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a short reason.'; end if;
  select * into t from public.teams where id = p_team for update;
  if not found then raise exception 'No such team.'; end if;
  if not exists (select 1 from public.team_members where team_id = p_team) then raise exception 'This team has no members.'; end if;
  update public.teams set status = p_status, confirmed_at = case when p_status = 'confirmed' then coalesce(confirmed_at, now()) end where id = p_team;
  if p_status = 'confirmed' then perform private.issue_tickets(p_team); else delete from public.tickets where team_id = p_team; end if;
  if p_status in ('confirmed', 'cancelled') and p_status <> t.status then
    insert into public.email_queue (user_id, kind, details) select user_id, 'team_' || p_status, jsonb_build_object('team', t.name) from public.team_members where team_id = p_team;
  end if;
  perform private.log('set team status', p_team::text, jsonb_build_object('from', t.status, 'to', p_status, 'reason', p_reason));
exception when unique_violation then raise exception 'Another team now uses this name.';
end $$;

create function private.give_extra_time(p_team uuid, p_round int, p_until timestamptz, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_until <= now() then raise exception 'Choose a time in the future.'; end if;
  insert into public.deadline_exceptions (team_id, round_id, until, reason) values (p_team, p_round, p_until, p_reason);
end $$;

-- Names with emails, which only admins may see. Up to 100 at a time.
create function private.find_people(p_search text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(x), '[]') from (
    select u.id as user_id, u.email, p.full_name, p.phone, coalesce(c.name, p.college_other) as college, t.name as team, t.status as team_status,
      (select coalesce(jsonb_agg(role order by role), '[]') from public.user_roles where user_id = u.id) as roles
    from auth.users u left join public.profiles p on p.user_id = u.id left join public.colleges c on c.id = p.college_id
      left join public.team_members m on m.user_id = u.id left join public.teams t on t.id = m.team_id
    where strpos(lower(concat_ws(' ', u.email, p.full_name, c.name, p.college_other, t.name)), lower(btrim(coalesce(p_search, '')))) > 0
    order by p.full_name nulls last, u.email limit 100) x);
end $$;

create function public.check_in(p_token text) returns jsonb language sql set search_path = '' as $$ select private.check_in(p_token) $$;
create function public.undo_check_in(p_user uuid) returns void language sql set search_path = '' as $$ select private.undo_check_in(p_user) $$;
create function public.set_role(p_user uuid, p_role public.app_role, p_on boolean) returns void language sql set search_path = '' as $$ select private.set_role(p_user, p_role, p_on) $$;
create function public.set_team_status(p_team uuid, p_status public.team_status, p_reason text) returns void language sql set search_path = '' as $$ select private.set_team_status(p_team, p_status, p_reason) $$;
create function public.give_extra_time(p_team uuid, p_until timestamptz, p_reason text, p_round int default null) returns void language sql set search_path = '' as $$ select private.give_extra_time(p_team, p_round, p_until, p_reason) $$;
create function public.find_people(p_search text default '') returns jsonb language sql stable set search_path = '' as $$ select private.find_people(p_search) $$;

-- Opens each public function, and the private one with the same name behind it, to logged-in people.
-- Visitors who are not logged in can call none of them.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, q.oid::regprocedure as inner_sig
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
             join pg_proc q on q.proname = p.proname join pg_namespace m on m.oid = q.pronamespace and m.nspname = 'private' loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.inner_sig);
  end loop;
end $$;

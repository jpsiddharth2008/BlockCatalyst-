-- Check-in, roles, and the admin's team tools.

-- One ticket per team. Without p_members it shows who is on the ticket; with them, it checks those people in.
-- Takes the whole code, or its first 8 characters when it will not scan.
create function private.check_in(p_token text, p_members uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t public.teams; asked text := lower(regexp_replace(coalesce(p_token, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if not (private.has_role('volunteer') or private.is_admin()) then raise exception 'Only volunteers and admins can check people in.'; end if;
  if char_length(asked) = 8 and (select count(*) from public.tickets where left(token, 8) = asked) > 1 then raise exception 'Two tickets start with this code. Scan it instead.'; end if;
  select x.* into t from public.teams x join public.tickets k on k.team_id = x.id
    where (k.token = asked or (char_length(asked) = 8 and left(k.token, 8) = asked)) and x.status = 'confirmed';
  if not found then raise exception 'This ticket is not valid.'; end if;
  update public.team_members set checked_in_at = now(), checked_in_by = auth.uid() where team_id = t.id and id = any (p_members) and checked_in_at is null;
  return jsonb_build_object('number', t.number, 'team', t.name, 'members',
    (select jsonb_agg(jsonb_build_object('id', id, 'name', full_name, 'roll_number', roll_number, 'checked_in_at', checked_in_at) order by position) from public.team_members where team_id = t.id));
end $$;

create function private.undo_check_in(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.team_members set checked_in_at = null, checked_in_by = null where id = p_member and checked_in_at is not null;
  if not found then raise exception 'They are not checked in.'; end if;
  perform private.log('undo check-in', (select team_id::text from public.team_members where id = p_member));
end $$;

create function private.set_role(p_user uuid, p_role public.app_role, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_on then
    if p_role = 'evaluator' and exists (select 1 from public.teams where leader_id = p_user and status <> 'cancelled') then
      raise exception 'This person has a team, so they cannot be an evaluator.';
    end if;
    insert into public.user_roles (user_id, role, granted_by) values (p_user, p_role, auth.uid()) on conflict do nothing;
  else
    perform 1 from public.user_roles where role = 'admin' for update;
    if p_role = 'admin' and not exists (select 1 from public.user_roles where role = 'admin' and user_id <> p_user) then raise exception 'There must be at least one admin.'; end if;
    delete from public.user_roles where user_id = p_user and role = p_role;
  end if;
end $$;

-- Adds a team (no p_team) or changes one. Admins are not held to the exact team size, the dates or the limit.
-- The contact person signs up with p_email to see the ticket and submit work.
create function private.admin_save_team(p_team uuid, p_name text, p_problem text, p_abstract text, p_members jsonb, p_email text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.teams; owner uuid; mail text := lower(btrim(coalesce(p_email, ''))); before jsonb;
begin
  perform private.require_admin();
  perform 1 from public.event_settings for update;            -- one change at a time, like registration
  if p_team is not null then
    select * into t from public.teams where id = p_team for update;
    if not found then raise exception 'No such team.'; end if;
    before := to_jsonb(t) || jsonb_build_object('members', private.members_of(t.id));
  end if;
  if jsonb_typeof(p_members) is distinct from 'array' or jsonb_array_length(p_members) not between 1 and 10 then raise exception 'Add 1 to 10 members.'; end if;
  if mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Check the contact email.'; end if;
  perform private.check_team(p_name, p_problem, p_abstract, p_team);
  if p_team is null then
    insert into public.teams (name, contact_email, contact_phone, problem_code, abstract)
    values (btrim(p_name), mail, nullif(btrim(p_phone), ''), p_problem, btrim(p_abstract)) returning * into t;
    insert into public.tickets (team_id) values (t.id);
    insert into public.email_queue (team_id, email, kind, details) values (t.id, mail, 'team_added', jsonb_build_object('team', t.name));
  else
    -- a new contact email hands the team to that person
    update public.teams set name = btrim(p_name), contact_email = mail, contact_phone = nullif(btrim(p_phone), ''), problem_code = p_problem, abstract = btrim(p_abstract),
      leader_id = case when lower(contact_email) = mail then leader_id end, updated_at = now() where id = t.id;
  end if;
  perform private.write_members(t.id, p_members);
  select u.id into owner from auth.users u join public.profiles p on p.user_id = u.id where lower(u.email) = mail;
  if owner is not null then perform private.claim_team(owner); end if;
  perform private.log(case when p_team is null then 'add team' else 'edit team' end, t.id::text, jsonb_strip_nulls(jsonb_build_object('before', before)));
  return t.id;
exception when unique_violation then raise exception 'That team name or contact email already belongs to another team.';
end $$;

create function private.set_team_status(p_team uuid, p_status public.team_status, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.teams;
begin
  perform private.require_admin();
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a short reason.'; end if;
  perform 1 from public.event_settings for update;
  select * into t from public.teams where id = p_team for update;
  if not found then raise exception 'No such team.'; end if;
  if t.status = p_status then raise exception 'This team is already %.', p_status; end if;
  update public.teams set status = p_status, updated_at = now() where id = p_team;
  if p_status <> 'cancelled' then perform private.refuse_repeats(p_team); end if;
  if p_status = 'confirmed' then insert into public.tickets (team_id) values (p_team) on conflict do nothing; else delete from public.tickets where team_id = p_team; end if;
  insert into public.email_queue (team_id, email, kind, details) values (p_team, t.contact_email, 'team_' || p_status, jsonb_build_object('team', t.name));
  perform private.log('set team status', p_team::text, jsonb_build_object('from', t.status, 'to', p_status, 'reason', p_reason));
exception when unique_violation then raise exception 'Another team now uses this name or contact.';
end $$;

create function private.give_extra_time(p_team uuid, p_round int, p_until timestamptz, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_until is null or p_until <= now() then raise exception 'Choose a time in the future.'; end if;
  insert into public.deadline_exceptions (team_id, round_id, until, reason) values (p_team, p_round, p_until, p_reason);
end $$;

create function public.check_in(p_token text, p_members uuid[] default null) returns jsonb language sql set search_path = '' as $$ select private.check_in(p_token, p_members) $$;
create function public.undo_check_in(p_member uuid) returns void language sql set search_path = '' as $$ select private.undo_check_in(p_member) $$;
create function public.set_role(p_user uuid, p_role public.app_role, p_on boolean) returns void language sql set search_path = '' as $$ select private.set_role(p_user, p_role, p_on) $$;
create function public.admin_save_team(p_team uuid, p_name text, p_problem text, p_abstract text, p_members jsonb, p_email text, p_phone text default null) returns uuid
  language sql set search_path = '' as $$ select private.admin_save_team(p_team, p_name, p_problem, p_abstract, p_members, p_email, p_phone) $$;
create function public.set_team_status(p_team uuid, p_status public.team_status, p_reason text) returns void language sql set search_path = '' as $$ select private.set_team_status(p_team, p_status, p_reason) $$;
create function public.give_extra_time(p_team uuid, p_until timestamptz, p_reason text, p_round int default null) returns void language sql set search_path = '' as $$ select private.give_extra_time(p_team, p_round, p_until, p_reason) $$;

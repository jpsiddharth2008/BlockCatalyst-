-- Names that are really names, correcting contact details, and undoing a withdrawal.

-- "12345" is not a name and "??" is not a department. Any script counts, and so do initials and dots.
create function private.has_letters(p text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(p, '') ~ '[[:alpha:]].*[[:alpha:]]' $$;

create function private.check_person() returns trigger
language plpgsql set search_path = '' as $$
declare who text := case when tg_table_name = 'team_members' then 'Member ' || (to_jsonb(new) ->> 'position') || ': ' else '' end;
begin
  if not private.has_letters(new.full_name) then raise exception '%', who || 'use letters for the name.'; end if;
  if tg_table_name = 'team_members' and not private.has_letters(to_jsonb(new) ->> 'department') then raise exception '%', who || 'use letters for the department.'; end if;
  return new;
end $$;
create trigger check_person before insert or update of full_name on public.profiles for each row execute function private.check_person();
create trigger check_person before insert or update of full_name, department on public.team_members for each row execute function private.check_person();

-- When the contact person corrects their phone, their team shows the new one.
create function private.keep_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.teams set contact_phone = new.phone where leader_id = new.user_id and status <> 'cancelled';
  return new;
end $$;
create trigger keep_phone after update of phone on public.profiles for each row when (old.phone is distinct from new.phone) execute function private.keep_phone();

-- The team this person withdrew themselves, if they can still bring it back. A team an admin cancelled stays cancelled.
create function private.withdrawn_team() returns uuid
language sql stable security definer set search_path = '' as $$
  select t.id from public.teams t
  where t.id = (select id from public.teams where leader_id = auth.uid() and status = 'cancelled' order by updated_at desc, number desc limit 1)
    and private.registration_open() and private.my_team_id() is null
    and (select action from public.audit_log where target = t.id::text and action in ('withdraw team', 'set team status') order by id desc limit 1) = 'withdraw team'
$$;

create function private.restore_team() returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user(); s public.event_settings; t public.teams;
begin
  select * into s from public.event_settings for update;      -- one at a time, like registering
  select * into t from public.teams where id = private.withdrawn_team() for update;
  if not found then raise exception 'This team cannot be brought back. Register again, or ask an organiser.'; end if;
  if private.has_role('evaluator') then raise exception 'Evaluators cannot take part.'; end if;
  t.status := case when s.max_teams is not null and (select count(*) from public.teams where status = 'confirmed') >= s.max_teams then 'waitlisted' else 'confirmed' end::public.team_status;
  update public.teams set status = t.status, updated_at = now() where id = t.id;
  perform private.refuse_repeats(t.id);
  if t.status = 'confirmed' then insert into public.tickets (team_id) values (t.id) on conflict do nothing; end if;
  insert into public.email_queue (team_id, email, kind, details) values (t.id, t.contact_email, 'team_' || t.status, jsonb_build_object('team', t.name));
  perform private.log('restore team', t.id::text);
  return t.status;
exception when unique_violation then raise exception 'Another team has taken this name. Register again with a new one.';
end $$;

create function public.restore_team() returns text language sql set search_path = '' as $$ select private.restore_team() $$;
revoke all on function public.restore_team() from public, anon;
grant execute on function public.restore_team(), private.restore_team() to authenticated;

-- my_home also says whether a withdrawn team can come back.
create or replace function private.my_home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.require_user(); t public.teams; s public.event_settings;
begin
  select * into s from public.event_settings;
  select * into t from public.teams where id = private.my_team_id();
  return jsonb_build_object(
    'profile', (select jsonb_build_object('full_name', full_name, 'phone', phone) from public.profiles where user_id = me),
    'roles', (select coalesce(jsonb_agg(role order by role), '[]') from public.user_roles where user_id = me),
    'registration_open', private.registration_open(), 'registration_opens_at', s.registration_opens_at, 'team_size', s.team_size,
    'team', case when t.id is not null then jsonb_build_object('id', t.id, 'number', t.number, 'name', t.name, 'status', t.status, 'problem_code', t.problem_code,
      'abstract', t.abstract, 'can_change', private.team_can_change(t.id), 'can_undo', private.registration_open(), 'members', private.members_of(t.id)) end,
    'cancelled', case when t.id is null then (select name from public.teams where leader_id = me and status = 'cancelled' order by updated_at desc, number desc limit 1) end,
    'can_restore', private.withdrawn_team() is not null,
    'ticket', (select token from public.tickets where team_id = t.id));
end $$;

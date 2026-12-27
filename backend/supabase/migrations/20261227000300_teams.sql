-- Accounts, teams and tickets. Each function checks the rules with the database's own clock.
-- One person registers the whole team. The web calls the short versions in "public" at the bottom.

-- Rules -----------------------------------------------------------------------------------------
create function private.registration_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(now() >= registration_opens_at and (registration_closes_at is null or now() < registration_closes_at), false)
  from public.event_settings
$$;

create function private.team_can_change(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.registration_open()
    or exists (select 1 from public.deadline_exceptions where team_id = p_team and round_id is null and until > now())
$$;

create function private.lock_my_team() returns public.teams   -- locked so two changes cannot cross
language plpgsql security definer set search_path = '' as $$
declare t public.teams;
begin
  select * into t from public.teams where id = private.my_team_id() for update;
  if not found then raise exception 'You have not registered a team yet.'; end if;
  return t;
end $$;

create function private.members_of(p_team uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', full_name, 'roll_number', roll_number, 'department', department, 'year', study_year,
    'checked_in_at', checked_in_at) order by position), '[]') from public.team_members where team_id = p_team
$$;

-- Nobody may be in two teams. Called after a team's people are saved, while registrations are locked.
create function private.refuse_repeats(p_team uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare again text;
begin
  select m.roll_number into again from public.team_members m
    where m.team_id = p_team and exists (select 1 from public.team_members o join public.teams t on t.id = o.team_id
      where o.roll_number = m.roll_number and o.id <> m.id and t.status <> 'cancelled') limit 1;
  if found then raise exception 'Roll number % is already in a team.', again; end if;
end $$;

-- p_members looks like [{"name": ..., "roll_number": ..., "department": ..., "year": 2}, ...]
create function private.write_members(p_team uuid, p_members jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m jsonb; i int := 0; roll text;
begin
  for m in select * from jsonb_array_elements(p_members) loop
    i := i + 1;
    roll := upper(regexp_replace(coalesce(m ->> 'roll_number', ''), '\s', '', 'g'));
    if char_length(btrim(coalesce(m ->> 'name', ''))) not between 2 and 100 then raise exception 'Member %: fill in the name.', i; end if;
    if roll !~ '^[A-Z0-9./-]{4,30}$' then raise exception 'Member %: check the roll number.', i; end if;
    if char_length(btrim(coalesce(m ->> 'department', ''))) not between 2 and 100 then raise exception 'Member %: fill in the department.', i; end if;
    if coalesce(m ->> 'year', '') !~ '^[1-6]$' then raise exception 'Member %: choose the year.', i; end if;
    insert into public.team_members as old (team_id, position, full_name, roll_number, department, study_year)
    values (p_team, i, btrim(m ->> 'name'), roll, btrim(m ->> 'department'), (m ->> 'year')::smallint)
    on conflict (team_id, position) do update set full_name = excluded.full_name, roll_number = excluded.roll_number, department = excluded.department, study_year = excluded.study_year,
      -- someone new in this place has not checked in yet
      checked_in_at = case when old.roll_number = excluded.roll_number then old.checked_in_at end, checked_in_by = case when old.roll_number = excluded.roll_number then old.checked_in_by end;
  end loop;
  delete from public.team_members where team_id = p_team and position > i;
  perform private.refuse_repeats(p_team);
end $$;

create function private.check_team(p_name text, p_problem text, p_abstract text, p_team uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 40 then raise exception 'Use 2 to 40 characters for the team name.'; end if;
  if exists (select 1 from public.teams where lower(btrim(name)) = lower(btrim(p_name)) and status <> 'cancelled' and id is distinct from p_team) then raise exception 'That team name is taken.'; end if;
  if not exists (select 1 from public.problems p join public.tracks k on k.id = p.track_id where p.code = p_problem and p.is_active and k.is_active)
     and not exists (select 1 from public.teams where id = p_team and problem_code = p_problem) then raise exception 'Choose a problem statement.'; end if;
  if char_length(btrim(coalesce(p_abstract, ''))) not between 50 and 3000 then raise exception 'Write the idea abstract in 50 to 3,000 characters.'; end if;
end $$;

-- Actions ---------------------------------------------------------------------------------------
-- If an admin added a team with this person's email, it becomes theirs once they have confirmed that email.
create function private.claim_team(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.teams t set leader_id = p_user, contact_phone = coalesce(t.contact_phone, (select phone from public.profiles where user_id = p_user))
  from auth.users u where u.id = p_user and u.email_confirmed_at is not null and lower(t.contact_email) = lower(u.email) and t.leader_id is null and t.status <> 'cancelled'
    and not exists (select 1 from public.teams where leader_id = p_user and status <> 'cancelled')
    and not exists (select 1 from public.user_roles where user_id = p_user and role = 'evaluator')
$$;

create function private.save_profile(p_full_name text, p_phone text, p_consent boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user();
begin
  if not coalesce(p_consent, false) then raise exception 'Please agree to the privacy note.'; end if;
  insert into public.profiles (user_id, full_name, phone) values (me, btrim(p_full_name), btrim(p_phone))
  on conflict (user_id) do update set full_name = excluded.full_name, phone = excluded.phone, updated_at = now();
  perform private.claim_team(me);
end $$;

-- Registers the caller's team, or changes it. Returns confirmed, or waitlisted if a limit is set and reached.
create function private.save_team(p_name text, p_problem text, p_abstract text, p_members jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user(); s public.event_settings; t public.teams; who public.profiles;
begin
  select * into s from public.event_settings for update;      -- one registration at a time, so limits and roll numbers hold
  select * into t from public.teams where id = private.my_team_id() for update;
  if t.id is null and not private.registration_open() then raise exception 'Registration is not open.'; end if;
  if t.id is not null and not private.team_can_change(t.id) then raise exception 'Registration is closed, so your team cannot be changed. Ask an organiser.'; end if;
  select * into who from public.profiles where user_id = me;
  if not found then raise exception 'Fill in your details first.'; end if;
  if private.has_role('evaluator') then raise exception 'Evaluators cannot take part.'; end if;
  if jsonb_typeof(p_members) is distinct from 'array' or jsonb_array_length(p_members) <> s.team_size then raise exception 'A team has exactly % members.', s.team_size; end if;
  perform private.check_team(p_name, p_problem, p_abstract, t.id);
  if t.id is null then
    insert into public.teams (name, leader_id, contact_email, contact_phone, problem_code, abstract, status)
    values (btrim(p_name), me, (select email from auth.users where id = me), who.phone, p_problem, btrim(p_abstract),
      case when s.max_teams is not null and (select count(*) from public.teams where status = 'confirmed') >= s.max_teams then 'waitlisted' else 'confirmed' end::public.team_status)
    returning * into t;
    if t.status = 'confirmed' then insert into public.tickets (team_id) values (t.id); end if;
    insert into public.email_queue (team_id, email, kind, details) values (t.id, t.contact_email, 'team_' || t.status, jsonb_build_object('team', t.name));
  else
    update public.teams set name = btrim(p_name), problem_code = p_problem, abstract = btrim(p_abstract), updated_at = now() where id = t.id;
  end if;
  perform private.write_members(t.id, p_members);
  return t.status;
exception when unique_violation then raise exception 'That team name was just taken, or your email already has a team.';
end $$;

create function private.withdraw_team() returns void
language plpgsql security definer set search_path = '' as $$
declare t public.teams := private.lock_my_team();
begin
  if not private.team_can_change(t.id) then raise exception 'Registration is closed. Ask an organiser.'; end if;
  update public.teams set status = 'cancelled', updated_at = now() where id = t.id;
  delete from public.tickets where team_id = t.id;
  perform private.log('withdraw team', t.id::text);
end $$;

-- Everything the logged-in person's own pages need, in one call.
create function private.my_home() returns jsonb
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
      'abstract', t.abstract, 'can_change', private.team_can_change(t.id), 'members', private.members_of(t.id)) end,
    'cancelled', case when t.id is null then (select name from public.teams where leader_id = me and status = 'cancelled' order by updated_at desc limit 1) end,
    'ticket', (select token from public.tickets where team_id = t.id));
end $$;

-- What the web can call ---------------------------------------------------------------------------
create function public.save_profile(p_full_name text, p_phone text, p_consent boolean) returns void language sql set search_path = '' as $$ select private.save_profile(p_full_name, p_phone, p_consent) $$;
create function public.save_team(p_name text, p_problem text, p_abstract text, p_members jsonb) returns text language sql set search_path = '' as $$ select private.save_team(p_name, p_problem, p_abstract, p_members) $$;
create function public.withdraw_team() returns void language sql set search_path = '' as $$ select private.withdraw_team() $$;
create function public.my_home() returns jsonb language sql stable set search_path = '' as $$ select private.my_home() $$;

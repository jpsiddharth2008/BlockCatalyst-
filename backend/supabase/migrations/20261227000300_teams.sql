-- Profiles, teams and tickets. Each function checks the rules with the database's own clock.
-- The web calls the short versions in "public" at the bottom.

-- Rules -----------------------------------------------------------------------------------------
create function private.registration_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(now() >= registration_opens_at and (registration_closes_at is null or now() < registration_closes_at), false)
  from public.event_settings
$$;

create function private.members_can_change(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.registration_open()
    or exists (select 1 from public.deadline_exceptions where team_id = p_team and round_id is null and until > now())
$$;

-- One comparable name per college, whether picked from the list or typed under "Other".
create function private.college_of(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select lower(btrim(coalesce(c.name, p.college_other)))
  from public.profiles p left join public.colleges c on c.id = p.college_id where p.user_id = p_user
$$;

create function private.has_mixed_colleges(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(distinct private.college_of(user_id)) > 1 from public.team_members where team_id = p_team
$$;

create function private.new_code() returns text   -- no 0, O, 1 or I, which are easy to mix up
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, i) % 32 + 1, 1), '')
  from (select extensions.gen_random_bytes(8) as b) r, generate_series(0, 7) i
$$;

-- The caller's own team, locked so two changes cannot cross.
create function private.lock_my_team(p_leader_only boolean) returns public.teams
language plpgsql security definer set search_path = '' as $$
declare t public.teams;
begin
  select * into t from public.teams where id = private.my_team_id() for update;
  if not found then raise exception 'You are not in a team yet.'; end if;
  if p_leader_only and t.leader_id is distinct from auth.uid() then raise exception 'Only the team leader can do this.'; end if;
  return t;
end $$;

-- Keeps the team right whenever a member goes, for any reason.
create function private.after_member_left() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.teams; left_over int; needed int;
begin
  select * into t from public.teams where id = old.team_id for update;
  if not found then return null; end if;
  select count(*) into left_over from public.team_members where team_id = t.id;
  if left_over = 0 then
    update public.teams set status = 'cancelled', leader_id = null, confirmed_at = null where id = t.id;
    delete from private.team_invites where team_id = t.id;
    return null;
  end if;
  if t.leader_id is null or t.leader_id = old.user_id then
    update public.teams set leader_id = (select user_id from public.team_members where team_id = t.id order by joined_at, user_id limit 1) where id = t.id;
  end if;
  select coalesce(team_min, 1) into needed from public.event_settings;
  if t.status in ('confirmed', 'waitlisted') and left_over < needed and private.registration_open() then
    update public.teams set status = 'forming', confirmed_at = null where id = t.id;
    delete from public.tickets where team_id = t.id;
  end if;
  return null;
end $$;
create trigger after_member_left after delete on public.team_members for each row execute function private.after_member_left();

-- Actions ---------------------------------------------------------------------------------------
create function private.save_profile(p_full_name text, p_phone text, p_college_id bigint, p_college_other text, p_course text, p_study_year int, p_consent boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user(); college_before text := private.college_of(me);
begin
  if not coalesce(p_consent, false) then raise exception 'Please agree to the privacy note.'; end if;
  if (p_college_id is null) = (nullif(btrim(p_college_other), '') is null) then raise exception 'Choose your college, or type its name under Other.'; end if;
  if p_college_id is not null and not exists (select 1 from public.colleges where id = p_college_id and is_active) then raise exception 'Choose your college from the list.'; end if;
  insert into public.profiles (user_id, full_name, phone, college_id, college_other, course, study_year)
  values (me, btrim(p_full_name), btrim(p_phone), p_college_id, nullif(btrim(p_college_other), ''), btrim(p_course), p_study_year)
  on conflict (user_id) do update set full_name = excluded.full_name, phone = excluded.phone, college_id = excluded.college_id,
    college_other = excluded.college_other, course = excluded.course, study_year = excluded.study_year, updated_at = now();
  -- The college decides who may judge whom, so it cannot change once that matters.
  if college_before is distinct from private.college_of(me) and college_before is not null and (
      exists (select 1 from public.teams where id = private.my_team_id() and status in ('confirmed', 'waitlisted'))
      or exists (select 1 from public.assignments where evaluator_id = me)) then
    raise exception 'Your college cannot be changed now. Ask an organiser.';
  end if;
end $$;

create function private.create_team(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user(); new_team uuid;
begin
  if not private.registration_open() then raise exception 'Registration is not open.'; end if;
  if not exists (select 1 from public.profiles where user_id = me) then raise exception 'Fill in your details first.'; end if;
  if private.has_role('evaluator') then raise exception 'Evaluators cannot join a team.'; end if;
  if private.my_team_id() is not null then raise exception 'You are already in a team.'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 40 then raise exception 'Use 2 to 40 characters for the team name.'; end if;
  if exists (select 1 from public.teams where lower(btrim(name)) = lower(btrim(p_name)) and status <> 'cancelled') then raise exception 'That team name is taken.'; end if;
  insert into public.teams (name, leader_id) values (btrim(p_name), me) returning id into new_team;
  insert into public.team_members (user_id, team_id) values (me, new_team);
  insert into private.team_invites (team_id, code) values (new_team, private.new_code());
exception when unique_violation then
  raise exception 'That team name was just taken, or you are already in a team.';
end $$;

-- Returns {"ok": false, "message": ...} for a wrong code instead of an error, so the attempt is still counted.
create function private.join_team(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user(); t public.teams; s public.event_settings; members int;
begin
  if not exists (select 1 from public.profiles where user_id = me) then raise exception 'Fill in your details first.'; end if;
  if private.has_role('evaluator') then raise exception 'Evaluators cannot join a team.'; end if;
  if private.my_team_id() is not null then raise exception 'You are already in a team.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('join ' || me::text, 0));   -- one attempt at a time per person
  if (select count(*) from private.invite_attempts where user_id = me and tried_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'message', 'Too many wrong codes. Try again in an hour.');
  end if;
  select x.* into t from public.teams x join private.team_invites i on i.team_id = x.id
    where i.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update of x;
  if not found or t.status = 'cancelled' then
    insert into private.invite_attempts (user_id) values (me);
    return jsonb_build_object('ok', false, 'message', 'That invite code does not match a team.');
  end if;
  if not private.members_can_change(t.id) then raise exception 'Registration is not open.'; end if;
  select * into s from public.event_settings;
  if s.team_max is null then raise exception 'The team size has not been announced yet.'; end if;
  select count(*) into members from public.team_members where team_id = t.id;
  if members >= s.team_max then raise exception 'That team is full.'; end if;
  insert into public.team_members (user_id, team_id) values (me, t.id);
  if s.allow_mixed_colleges is false and private.has_mixed_colleges(t.id) then raise exception 'Everyone in a team must be from the same college.'; end if;
  if t.status = 'confirmed' then insert into public.tickets (user_id, team_id) values (me, t.id); end if;
  return jsonb_build_object('ok', true);
exception when unique_violation then
  raise exception 'You are already in a team.';
end $$;

create function private.leave_team() returns void
language plpgsql security definer set search_path = '' as $$
declare t public.teams := private.lock_my_team(false);
begin
  if t.status <> 'cancelled' and not private.members_can_change(t.id) then raise exception 'Teams are locked now. Ask an organiser.'; end if;
  delete from public.team_members where user_id = auth.uid();
end $$;

create function private.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.teams := private.lock_my_team(true);
begin
  if p_user = auth.uid() then raise exception 'Use Leave team to leave.'; end if;
  if not private.members_can_change(t.id) then raise exception 'Teams are locked now. Ask an organiser.'; end if;
  delete from public.team_members where user_id = p_user and team_id = t.id;
  if not found then raise exception 'That person is not in your team.'; end if;
  update private.team_invites set code = private.new_code() where team_id = t.id;   -- the old code must not let them back in
end $$;

create function private.new_invite_code() returns void
language plpgsql security definer set search_path = '' as $$
declare t public.teams := private.lock_my_team(true);
begin
  update private.team_invites set code = private.new_code() where team_id = t.id;
end $$;

create function private.choose_problem(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.teams := private.lock_my_team(true);
begin
  if not private.registration_open() then raise exception 'The problem can only be changed while registration is open.'; end if;
  if not exists (select 1 from public.problems p join public.tracks k on k.id = p.track_id where p.code = p_code and p.is_active and k.is_active) then
    raise exception 'Choose a problem from the list.';
  end if;
  update public.teams set problem_code = p_code where id = t.id;
end $$;

create function private.issue_tickets(p_team uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.tickets (user_id, team_id) select user_id, team_id from public.team_members where team_id = p_team on conflict do nothing;
$$;

-- Returns the new status: confirmed, or waitlisted if a limit is set and reached.
create function private.confirm_team() returns text
language plpgsql security definer set search_path = '' as $$
declare t public.teams; s public.event_settings; members int; new_status public.team_status := 'confirmed';
begin
  select * into s from public.event_settings for update;      -- one confirmation at a time, so a limit holds
  t := private.lock_my_team(true);
  if not private.registration_open() then raise exception 'Registration is not open.'; end if;
  if t.status <> 'forming' then raise exception 'This team is already %.', t.status; end if;
  if s.team_min is null or s.team_max is null or s.allow_mixed_colleges is null then raise exception 'The team rules have not been announced yet.'; end if;
  if t.problem_code is null then raise exception 'Choose a problem statement first.'; end if;
  select count(*) into members from public.team_members where team_id = t.id;
  if members not between s.team_min and s.team_max then
    raise exception 'A team needs % to % people. Yours has %.', s.team_min, s.team_max, members;
  end if;
  if not s.allow_mixed_colleges and private.has_mixed_colleges(t.id) then raise exception 'Everyone in a team must be from the same college.'; end if;
  if s.max_teams is not null and (select count(*) from public.teams where status = 'confirmed') >= s.max_teams then new_status := 'waitlisted'; end if;
  update public.teams set status = new_status, confirmed_at = case when new_status = 'confirmed' then now() end where id = t.id;
  if new_status = 'confirmed' then perform private.issue_tickets(t.id); end if;
  insert into public.email_queue (user_id, kind, details)
    select user_id, 'team_' || new_status, jsonb_build_object('team', t.name) from public.team_members where team_id = t.id;
  return new_status;
end $$;

-- Everything the logged-in person's own pages need, in one call.
create function private.my_home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.require_user(); t public.teams; s public.event_settings;
begin
  select * into s from public.event_settings;
  select * into t from public.teams where id = private.my_team_id();
  return jsonb_build_object(
    'profile', (select to_jsonb(p) - 'user_id' || jsonb_build_object('college', coalesce(c.name, p.college_other))
                from public.profiles p left join public.colleges c on c.id = p.college_id where p.user_id = me),
    'roles', (select coalesce(jsonb_agg(role order by role), '[]') from public.user_roles where user_id = me),
    'registration_open', private.registration_open(),
    'team_min', s.team_min, 'team_max', s.team_max,
    'team', case when t.id is not null then jsonb_build_object(
      'id', t.id, 'number', t.number, 'name', t.name, 'status', t.status, 'problem_code', t.problem_code,
      'is_leader', t.leader_id is not distinct from me,
      'can_change', private.members_can_change(t.id),
      'invite_code', (select code from private.team_invites where team_id = t.id),
      'members', (select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', p.full_name, 'is_leader', m.user_id = t.leader_id, 'is_me', m.user_id = me) order by m.joined_at, m.user_id)
                  from public.team_members m join public.profiles p on p.user_id = m.user_id where m.team_id = t.id)) end,
    'ticket', (select token from public.tickets where user_id = me),
    'checked_in_at', (select checked_in_at from public.checkins where user_id = me));
end $$;

-- What the web can call ---------------------------------------------------------------------------
create function public.save_profile(p_full_name text, p_phone text, p_college_id bigint, p_college_other text, p_course text, p_study_year int, p_consent boolean) returns void
  language sql set search_path = '' as $$ select private.save_profile(p_full_name, p_phone, p_college_id, p_college_other, p_course, p_study_year, p_consent) $$;
create function public.create_team(p_name text) returns void language sql set search_path = '' as $$ select private.create_team(p_name) $$;
create function public.join_team(p_code text) returns jsonb language sql set search_path = '' as $$ select private.join_team(p_code) $$;
create function public.leave_team() returns void language sql set search_path = '' as $$ select private.leave_team() $$;
create function public.remove_member(p_user uuid) returns void language sql set search_path = '' as $$ select private.remove_member(p_user) $$;
create function public.new_invite_code() returns void language sql set search_path = '' as $$ select private.new_invite_code() $$;
create function public.choose_problem(p_code text) returns void language sql set search_path = '' as $$ select private.choose_problem(p_code) $$;
create function public.confirm_team() returns text language sql set search_path = '' as $$ select private.confirm_team() $$;
create function public.my_home() returns jsonb language sql stable set search_path = '' as $$ select private.my_home() $$;

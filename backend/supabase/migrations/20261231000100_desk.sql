-- The check-in desk without a ticket, undoing a wrong check-in, and telling a judge that a review was reopened.

create function private.require_desk() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.has_role('volunteer') or private.is_admin()) then raise exception 'Only volunteers and admins can check people in.'; end if;
end $$;

-- What the desk sees of a team: names and roll numbers to compare with ID cards, no contact details.
create function private.desk_team(t public.teams) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'number', t.number, 'team', t.name, 'members',
    (select jsonb_agg(jsonb_build_object('id', id, 'name', full_name, 'roll_number', roll_number, 'checked_in_at', checked_in_at,
      'can_undo', checked_in_at is not null and (private.is_admin() or (checked_in_by = auth.uid() and checked_in_at > now() - interval '15 minutes'))) order by position)
     from public.team_members where team_id = t.id))
$$;

create or replace function private.check_in(p_token text, p_members uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t public.teams; asked text := lower(regexp_replace(coalesce(p_token, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  perform private.require_desk();
  if char_length(asked) = 8 and (select count(*) from public.tickets where left(token, 8) = asked) > 1 then raise exception 'Two tickets start with this code. Scan it instead.'; end if;
  select x.* into t from public.teams x join public.tickets k on k.team_id = x.id
    where (k.token = asked or (char_length(asked) = 8 and left(k.token, 8) = asked)) and x.status = 'confirmed';
  if not found then raise exception 'This ticket is not valid.'; end if;
  update public.team_members set checked_in_at = now(), checked_in_by = auth.uid() where team_id = t.id and id = any (p_members) and checked_in_at is null;
  return private.desk_team(t);
end $$;

-- For a team that lost its ticket: find it by team name or number, or by a member's name or roll number. Confirmed teams only, 8 at most.
create function private.find_team(p_search text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, ''))); n text := substring(q from '^(?:team\s*)?#?(\d{1,9})$');
begin
  perform private.require_desk();
  if n is null and char_length(q) < 3 then raise exception 'Type at least 3 letters.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'number', x.number, 'team', x.name, 'names', x.names) order by x.number) from (
    select t.id, t.number, t.name, (select string_agg(full_name, ', ' order by position) from public.team_members where team_id = t.id) as names
    from public.teams t
    where t.status = 'confirmed' and (t.number = n::int or (char_length(q) >= 3 and (position(q in lower(t.name)) > 0
      or exists (select 1 from public.team_members m where m.team_id = t.id and (position(q in lower(m.full_name)) > 0 or position(q in lower(m.roll_number)) > 0)))))
    order by (t.number = n::int) desc nulls last, t.number limit 8) x), '[]');
end $$;

create function private.check_in_team(p_team uuid, p_members uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t public.teams;
begin
  perform private.require_desk();
  select * into t from public.teams where id = p_team and status = 'confirmed';
  if not found then raise exception 'This team is not confirmed. Ask an admin.'; end if;
  update public.team_members set checked_in_at = now(), checked_in_by = auth.uid() where team_id = t.id and id = any (p_members) and checked_in_at is null;
  return private.desk_team(t);
end $$;

-- Volunteers can undo their own check-ins for 15 minutes. Admins can undo any.
create or replace function private.undo_check_in(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.team_members;
begin
  perform private.require_desk();
  select * into m from public.team_members where id = p_member for update;
  if m.checked_in_at is null then raise exception 'They are not checked in.'; end if;
  if not private.is_admin() and (m.checked_in_by is distinct from auth.uid() or m.checked_in_at <= now() - interval '15 minutes') then
    raise exception 'Ask an admin to undo this. You can undo only your own check-ins, for 15 minutes.';
  end if;
  update public.team_members set checked_in_at = null, checked_in_by = null where id = p_member;
  perform private.log('undo check-in', m.team_id::text);
end $$;

create function public.find_team(p_search text) returns jsonb language sql stable set search_path = '' as $$ select private.find_team(p_search) $$;
create function public.check_in_team(p_team uuid, p_members uuid[] default null) returns jsonb language sql set search_path = '' as $$ select private.check_in_team(p_team, p_members) $$;

-- my_assignments also says whether an admin reopened the review and it has not been submitted again.
create index audit_log_target on public.audit_log (target);
create or replace function private.my_assignments() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'assignment_id', a.id, 'round_id', a.round_id, 'team_number', t.number, 'problem_code', t.problem_code, 'abstract', t.abstract,
    'title', b.title, 'summary', b.summary, 'repo_url', b.repo_url, 'video_url', b.video_url, 'file_path', b.file_path,
    'conflict_reason', a.conflict_reason, 'open', private.judging_open(a.team_id, a.round_id),
    'reopened', r.assignment_id is not null and r.submitted_at is null and exists (select 1 from public.audit_log where target = a.id::text and action = 'reopen review'),
    'comment_for_team', r.comment_for_team, 'private_note', r.private_note, 'submitted_at', r.submitted_at,
    'scores', (select coalesce(jsonb_object_agg(criterion_id, score), '{}') from public.scores where assignment_id = a.id)) order by a.round_id, t.number), '[]')
  from public.assignments a join public.teams t on t.id = a.team_id
    left join public.submissions b on b.team_id = a.team_id and b.round_id = a.round_id
    left join public.reviews r on r.assignment_id = a.id
  where a.evaluator_id = auth.uid() and private.has_role('evaluator')
$$;

revoke all on function private.require_desk(), private.desk_team(public.teams), private.find_team(text), private.check_in_team(uuid, uuid[]), public.find_team(text), public.check_in_team(uuid, uuid[]) from public, anon, authenticated;
grant execute on function private.find_team(text), private.check_in_team(uuid, uuid[]), public.find_team(text), public.check_in_team(uuid, uuid[]) to authenticated;

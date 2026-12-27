-- What the admin, evaluator, check-in and submission pages need. Same pattern as before:
-- the work and the checks are in "private", the web calls the short versions in "public".

-- Admin: overview -----------------------------------------------------------------------------------
-- The round the event is in: the first one without published results, or else the last one.
create function private.current_round() returns public.rounds
language sql stable security definer set search_path = '' as $$
  select r from public.rounds r order by (r.results_published_at is not null),
    case when r.results_published_at is null then r.sort end, case when r.results_published_at is null then r.id end, r.sort desc, r.id desc limit 1
$$;

create function private.name_of(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select full_name from public.profiles where user_id = p_user), (select email::text from auth.users where id = p_user))
$$;

-- Signed up, but registered no team and has no role.
create function private.accounts_without_team() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from auth.users u where u.email_confirmed_at is not null and not exists (select 1 from public.user_roles where user_id = u.id)
    and not exists (select 1 from public.teams where leader_id = u.id and status <> 'cancelled')
$$;

create function private.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.event_settings; r public.rounds; reg text; sub text; judging text; res text; signals jsonb;
begin
  perform private.require_admin();
  select * into s from public.event_settings;
  r := private.current_round();
  reg := case when s.registration_opens_at is null or now() < s.registration_opens_at then 'next' when private.registration_open() then 'now' else 'done' end;
  sub := case when r.id is null or r.submissions_open_at is null or r.submissions_close_at is null or now() < r.submissions_open_at then 'next'
              when now() < r.submissions_close_at then 'now' else 'done' end;
  judging := case when r.results_published_at is not null then 'done' when sub = 'done' then 'now' else 'next' end;
  res := case when r.results_published_at is not null then 'done' else 'next' end;

  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'n', n) order by ord), '[]') into signals from (
    select 1 as ord, 'no_opening_date' as code, 1::bigint as n where s.registration_opens_at is null
    union all select 2, 'waitlisted', count(*) from public.teams where status = 'waitlisted'
    union all select 3, 'no_closing_date', 1 where reg = 'now' and s.registration_closes_at is null
    union all select 4, 'no_round', 1 where r.id is null and reg <> 'next'
    union all select 5, 'no_criteria', 1 where r.id is not null and r.results_published_at is null and not exists (select 1 from public.criteria where round_id = r.id)
    union all select 6, 'teams_short', count(*) from public.submissions b join public.teams t on t.id = b.team_id and t.status = 'confirmed'
      where judging = 'now' and b.round_id = r.id and (select count(*) from public.assignments a where a.round_id = r.id and a.team_id = t.id and a.conflict_reason is null) < s.evaluators_per_team
    union all select 9, 'evaluators_not_started', count(*) from (
        select a.evaluator_id from public.assignments a left join public.reviews v on v.assignment_id = a.id
        where judging = 'now' and a.round_id = r.id and a.conflict_reason is null group by 1 having count(v.submitted_at) = 0) x
    union all select 10, 'scores_apart', count(*) from public.results x
      where judging = 'now' and x.round_id = r.id and x.spread > s.disagreement_points
    union all select 11, 'reviews_done', 1 where judging = 'now'
      and exists (select 1 from public.assignments where round_id = r.id)
      and not exists (select 1 from public.assignments a left join public.reviews v on v.assignment_id = a.id where a.round_id = r.id and a.conflict_reason is null and v.submitted_at is null)
    union all select 12, 'no_team', private.accounts_without_team() where reg = 'now'
  ) list where n > 0;

  return jsonb_build_object(
    'round', r.name, 'stages', jsonb_build_object('registration', reg, 'submissions', sub, 'evaluation', judging, 'results', res),
    'people', (select count(*) from public.team_members m join public.teams t on t.id = m.team_id where t.status = 'confirmed'),
    'checked_in', (select count(*) from public.team_members m join public.teams t on t.id = m.team_id where t.status = 'confirmed' and m.checked_in_at is not null),
    'no_team', private.accounts_without_team(),
    'waitlisted', (select count(*) from public.teams where status = 'waitlisted'),
    'confirmed', (select count(*) from public.teams where status = 'confirmed'),
    'submitted', (select count(*) from public.submissions b join public.teams t on t.id = b.team_id and t.status = 'confirmed' where b.round_id = r.id),
    'reviews', (select count(*) from public.assignments where round_id = r.id and conflict_reason is null),
    'reviews_done', (select count(*) from public.assignments a join public.reviews v on v.assignment_id = a.id and v.submitted_at is not null where a.round_id = r.id and a.conflict_reason is null),
    'evaluators_per_team', s.evaluators_per_team, 'disagreement_points', s.disagreement_points,
    'signals', signals,
    'tracks', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'color', k.color,
        'confirmed', (select count(*) from public.teams t join public.problems p on p.code = t.problem_code where p.track_id = k.id and t.status = 'confirmed'),
        'submitted', (select count(*) from public.submissions b join public.teams t on t.id = b.team_id and t.status = 'confirmed' join public.problems p on p.code = t.problem_code
                      where p.track_id = k.id and b.round_id = r.id)) order by k.id), '[]') from public.tracks k where k.is_active),
    'log', (select coalesce(jsonb_agg(x), '[]') from (
        select l.at, l.action, l.details, coalesce(private.name_of(l.actor), 'Someone in Supabase') as who, l.target,
          (select number from public.teams where id::text = coalesce(l.details #>> '{after,team_id}', l.target)) as team,
          (select full_name from public.profiles where user_id::text = l.target) as person
        from public.audit_log l where l.actor is not null order by l.id desc limit 8) x));
end $$;

-- Admin: teams and people ---------------------------------------------------------------------------
create function private.admin_teams() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'number', t.number, 'name', t.name, 'status', t.status, 'problem_code', t.problem_code,
    'problem', (select title from public.problems where code = t.problem_code),
    'abstract', t.abstract, 'contact_email', t.contact_email, 'contact_phone', t.contact_phone, 'has_account', t.leader_id is not null, 'created_at', t.created_at,
    'members', private.members_of(t.id),
    'work', (select coalesce(jsonb_agg(jsonb_build_object('round', r.name, 'title', b.title, 'summary', b.summary, 'repo_url', b.repo_url, 'video_url', b.video_url,
        'file_path', b.file_path, 'updated_at', b.updated_at) order by r.sort, r.id), '[]') from public.submissions b join public.rounds r on r.id = b.round_id where b.team_id = t.id),
    'extra', (select coalesce(jsonb_agg(jsonb_build_object('round', r.name, 'until', d.until, 'reason', d.reason) order by d.id desc), '[]')
      from public.deadline_exceptions d left join public.rounds r on r.id = d.round_id where d.team_id = t.id)) order by t.number), '[]')
  from public.teams t);
end $$;

create function private.find_people(p_search text, p_show text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(x), '[]') from (
    select u.id as user_id, u.email, u.email_confirmed_at is not null as confirmed, p.full_name, p.phone, t.number as team_number, t.name as team, g.roles
    from auth.users u left join public.profiles p on p.user_id = u.id left join public.teams t on t.leader_id = u.id and t.status <> 'cancelled'
      cross join lateral (select coalesce(jsonb_agg(role order by role), '[]') as roles from public.user_roles where user_id = u.id) g
    where strpos(lower(concat_ws(' ', u.email, p.full_name, t.name)), lower(btrim(coalesce(p_search, '')))) > 0
      and case p_show when 'no_team' then u.email_confirmed_at is not null and t.id is null and g.roles = '[]' when 'staff' then g.roles <> '[]' else true end
    order by p.full_name nulls last, u.email limit 100) x);
end $$;

-- Admin: evaluation and results ---------------------------------------------------------------------
create function private.evaluation_board(p_round int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'scoring_started', exists (select 1 from public.scores k join public.criteria c on c.id = k.criterion_id where c.round_id = p_round),
    'not_submitted', (select coalesce(jsonb_agg(jsonb_build_object('number', number, 'name', name) order by number), '[]') from public.teams t
      where status = 'confirmed' and not exists (select 1 from public.submissions where round_id = p_round and team_id = t.id)),
    'teams', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'number', t.number, 'name', t.name, 'problem_code', t.problem_code, 'title', b.title,
        'score', x.score, 'place', x.place, 'award', x.award, 'spread', x.spread, 'flagged', x.flagged, 'calculated_at', x.calculated_at,
        'reviews', (select coalesce(jsonb_agg(jsonb_build_object('assignment_id', a.id, 'evaluator', private.name_of(a.evaluator_id), 'conflict_reason', a.conflict_reason,
            'started', v.assignment_id is not null, 'submitted_at', v.submitted_at,
            'comment', v.comment_for_team, 'note', v.private_note,
            'total', case when v.submitted_at is not null then (select round(sum(c.weight * k.score / c.max_score) / sum(c.weight) * 100, 2)
                       from public.scores k join public.criteria c on c.id = k.criterion_id where k.assignment_id = a.id) end) order by a.created_at, a.id), '[]')
          from public.assignments a left join public.reviews v on v.assignment_id = a.id where a.round_id = p_round and a.team_id = t.id)) order by t.number), '[]')
      from public.submissions b join public.teams t on t.id = b.team_id and t.status = 'confirmed' left join public.results x on x.round_id = p_round and x.team_id = t.id
      where b.round_id = p_round),
    'evaluators', (select coalesce(jsonb_agg(jsonb_build_object('user_id', u.user_id, 'name', private.name_of(u.user_id),
        'teams', (select count(*) from public.assignments where round_id = p_round and evaluator_id = u.user_id and conflict_reason is null),
        'done', (select count(*) from public.assignments a join public.reviews v on v.assignment_id = a.id and v.submitted_at is not null
                 where a.round_id = p_round and a.evaluator_id = u.user_id and a.conflict_reason is null)) order by private.name_of(u.user_id)), '[]')
      from public.user_roles u where u.role = 'evaluator'));
end $$;

-- Participants: their work in every round -------------------------------------------------------------
create function private.my_work() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('round_id', r.id, 'name', r.name, 'guide', r.guide, 'opens_at', r.submissions_open_at,
    'closes_at', greatest(r.submissions_close_at, (select max(until) from public.deadline_exceptions where team_id = t.id and round_id = r.id)),
    'open', private.submission_open(t.id, r.id),
    'work', (select jsonb_build_object('title', title, 'summary', summary, 'repo_url', repo_url, 'video_url', video_url, 'file_path', file_path, 'updated_at', updated_at)
             from public.submissions where team_id = t.id and round_id = r.id)) order by r.sort, r.id), '[]')
  from public.rounds r, public.teams t where t.id = private.my_team_id()
$$;

-- What the web can call -------------------------------------------------------------------------------
create function public.admin_overview() returns jsonb language sql stable set search_path = '' as $$ select private.admin_overview() $$;
create function public.admin_teams() returns jsonb language sql stable set search_path = '' as $$ select private.admin_teams() $$;
create function public.find_people(p_search text default '', p_show text default 'all') returns jsonb language sql stable set search_path = '' as $$ select private.find_people(p_search, p_show) $$;
create function public.evaluation_board(p_round int) returns jsonb language sql stable set search_path = '' as $$ select private.evaluation_board(p_round) $$;
create function public.my_work() returns jsonb language sql stable set search_path = '' as $$ select private.my_work() $$;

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

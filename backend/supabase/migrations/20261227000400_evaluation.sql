-- Submissions, evaluation and results.

create function private.submission_open(p_team uuid, p_round smallint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams where id = p_team and status = 'confirmed') and (
    exists (select 1 from public.rounds where id = p_round and now() >= submissions_open_at and now() < submissions_close_at)
    or exists (select 1 from public.deadline_exceptions where team_id = p_team and round_id = p_round and until > now()))
$$;

create function private.judging_open(p_team uuid, p_round smallint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rounds where id = p_round and now() >= submissions_close_at and results_published_at is null)
    and not private.submission_open(p_team, p_round)
$$;

-- PDFs: private bucket, 10 MB, stored as <team id>/<round id>/<name>.pdf ----------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('submissions', 'submissions', false, 10485760, array['application/pdf']);

create function private.can_write_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_name !~ '^[0-9a-f-]{36}/[0-9]{1,4}/[A-Za-z0-9_-]{1,80}\.pdf$' then return false; end if;
  return split_part(p_name, '/', 1) = private.my_team_id()::text
    and private.submission_open(private.my_team_id(), split_part(p_name, '/', 2)::smallint);
end $$;

create function private.can_read_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(split_part(p_name, '/', 1) = private.my_team_id()::text, false) or private.is_admin()
    or exists (select 1 from public.submissions s join public.assignments a on a.team_id = s.team_id and a.round_id = s.round_id
               where s.file_path = p_name and a.evaluator_id = auth.uid() and a.conflict_reason is null and private.has_role('evaluator'))
$$;
grant execute on function private.can_write_file(text), private.can_read_file(text) to authenticated;

create policy "team adds its PDF" on storage.objects for insert to authenticated with check (bucket_id = 'submissions' and private.can_write_file(name));
create policy "team removes its PDF" on storage.objects for delete to authenticated using (bucket_id = 'submissions' and private.can_write_file(name));
create policy "team, its evaluators and admins open it" on storage.objects for select to authenticated using (bucket_id = 'submissions' and private.can_read_file(name));

create function private.save_submission(p_round int, p_title text, p_summary text, p_repo_url text, p_video_url text, p_file_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.teams := private.lock_my_team(false);
begin
  if t.status <> 'confirmed' then raise exception 'Confirm your team first.'; end if;
  if not private.submission_open(t.id, p_round::smallint) then raise exception 'Submissions are closed.'; end if;
  if nullif(btrim(p_file_path), '') is not null and (split_part(p_file_path, '/', 1) <> t.id::text or split_part(p_file_path, '/', 2) <> p_round::text
      or not exists (select 1 from storage.objects where bucket_id = 'submissions' and name = p_file_path)) then
    raise exception 'Upload the PDF again.';
  end if;
  insert into public.submissions (team_id, round_id, title, summary, repo_url, video_url, file_path, submitted_by)
  values (t.id, p_round, btrim(p_title), btrim(p_summary), nullif(btrim(p_repo_url), ''), nullif(btrim(p_video_url), ''), nullif(btrim(p_file_path), ''), auth.uid())
  on conflict (team_id, round_id) do update set title = excluded.title, summary = excluded.summary, repo_url = excluded.repo_url,
    video_url = excluded.video_url, file_path = excluded.file_path, submitted_by = excluded.submitted_by, updated_at = now();
end $$;

-- Assigning ---------------------------------------------------------------------------------------
create function private.shares_college(p_team uuid, p_evaluator uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where team_id = p_team and private.college_of(user_id) = private.college_of(p_evaluator))
$$;

create function private.can_judge(p_team uuid, p_evaluator uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = p_evaluator and role = 'evaluator')
    and private.college_of(p_evaluator) is not null            -- without a college we cannot rule out a conflict
    and not exists (select 1 from public.team_members where user_id = p_evaluator and team_id = p_team)
    and not private.shares_college(p_team, p_evaluator)
$$;

-- Gives every submitted team enough evaluators, always picking whoever has the fewest teams.
create function private.assign_evaluators(p_round int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.event_settings; sub record; pick uuid; have int; added int := 0; short int[] := '{}';
begin
  perform private.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('assign evaluators', 0));
  if not exists (select 1 from public.rounds where id = p_round and now() >= submissions_close_at and results_published_at is null) then
    raise exception 'Assign evaluators after submissions close and before results are published.';
  end if;
  select * into s from public.event_settings;
  for sub in select t.id, t.number from public.submissions b join public.teams t on t.id = b.team_id
             where b.round_id = p_round and t.status = 'confirmed' order by random() loop
    select count(*) into have from public.assignments where round_id = p_round and team_id = sub.id and conflict_reason is null;
    while have < s.evaluators_per_team loop
      select r.user_id into pick from public.user_roles r
        where r.role = 'evaluator' and private.can_judge(sub.id, r.user_id)
          and not exists (select 1 from public.assignments a where a.round_id = p_round and a.team_id = sub.id and a.evaluator_id = r.user_id)
        order by (select count(*) from public.assignments a where a.round_id = p_round and a.evaluator_id = r.user_id and a.conflict_reason is null), random() limit 1;
      if not found then short := short || sub.number; exit; end if;
      insert into public.assignments (round_id, team_id, evaluator_id) values (p_round, sub.id, pick);
      have := have + 1; added := added + 1;
    end loop;
  end loop;
  perform private.log('assign evaluators', p_round::text, jsonb_build_object('added', added, 'teams_short', short));
  return jsonb_build_object('added', added, 'teams_short', short);
end $$;

create function private.assign_one(p_round int, p_team uuid, p_evaluator uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not private.can_judge(p_team, p_evaluator) then raise exception 'This person cannot judge this team: same college, no profile, or not an evaluator.'; end if;
  insert into public.assignments (round_id, team_id, evaluator_id) values (p_round, p_team, p_evaluator);
  perform private.log('assign evaluator', p_team::text, jsonb_build_object('round', p_round, 'evaluator', p_evaluator));
exception when unique_violation then raise exception 'They already have this team.';
end $$;

create function private.unassign(p_assignment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assignments;
begin
  perform private.require_admin();
  if exists (select 1 from public.reviews where assignment_id = p_assignment and submitted_at is not null) then raise exception 'This review is already submitted. Reopen it first.'; end if;
  delete from public.assignments where id = p_assignment returning * into a;
  if not found then raise exception 'No such assignment.'; end if;
  perform private.log('unassign evaluator', a.team_id::text, to_jsonb(a));
end $$;

-- Evaluating --------------------------------------------------------------------------------------
-- Team number and work only: no names, no college, no team name.
create function private.my_assignments() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'assignment_id', a.id, 'round_id', a.round_id, 'team_number', t.number, 'problem_code', t.problem_code,
    'title', b.title, 'summary', b.summary, 'repo_url', b.repo_url, 'video_url', b.video_url, 'file_path', b.file_path,
    'conflict_reason', a.conflict_reason, 'open', private.judging_open(a.team_id, a.round_id),
    'comment_for_team', r.comment_for_team, 'private_note', r.private_note, 'submitted_at', r.submitted_at,
    'scores', (select coalesce(jsonb_object_agg(criterion_id, score), '{}') from public.scores where assignment_id = a.id)) order by a.round_id, t.number), '[]')
  from public.assignments a join public.teams t on t.id = a.team_id
    left join public.submissions b on b.team_id = a.team_id and b.round_id = a.round_id
    left join public.reviews r on r.assignment_id = a.id
  where a.evaluator_id = auth.uid() and private.has_role('evaluator')
$$;

create function private.lock_my_assignment(p_assignment uuid) returns public.assignments
language plpgsql security definer set search_path = '' as $$
declare a public.assignments;
begin
  select * into a from public.assignments where id = p_assignment and evaluator_id = auth.uid() for update;
  if not found or not private.has_role('evaluator') then raise exception 'This team is not assigned to you.'; end if;
  if a.conflict_reason is not null then raise exception 'You stepped aside from this team.'; end if;
  if exists (select 1 from public.reviews where assignment_id = a.id and submitted_at is not null) then raise exception 'This review is submitted and locked. Ask an admin to reopen it.'; end if;
  return a;
end $$;

create function private.declare_conflict(p_assignment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assignments := private.lock_my_assignment(p_assignment);
begin
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say briefly why you are stepping aside.'; end if;
  delete from public.reviews where assignment_id = a.id;
  update public.assignments set conflict_reason = btrim(p_reason) where id = a.id;
end $$;

-- p_scores looks like {"<criterion id>": 7.5, ...}. p_final = false saves a draft; true submits and locks.
create function private.submit_review(p_assignment uuid, p_scores jsonb, p_comment text, p_note text, p_final boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assignments := private.lock_my_assignment(p_assignment); c public.criteria; given jsonb;
begin
  if not private.judging_open(a.team_id, a.round_id) then raise exception 'Evaluation is not open for this team.'; end if;
  if jsonb_typeof(coalesce(p_scores, '{}')) <> 'object' then raise exception 'The scores could not be read.'; end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p_scores, '{}')) k where k not in (select id::text from public.criteria where round_id = a.round_id)) then
    raise exception 'The scores do not match this round.';
  end if;
  insert into public.reviews (assignment_id, comment_for_team, private_note, submitted_at, updated_at)
  values (a.id, nullif(btrim(p_comment), ''), nullif(btrim(p_note), ''), case when p_final then clock_timestamp() end, clock_timestamp())
  on conflict (assignment_id) do update set comment_for_team = excluded.comment_for_team, private_note = excluded.private_note,
    submitted_at = excluded.submitted_at, updated_at = excluded.updated_at;
  delete from public.scores where assignment_id = a.id;
  for c in select * from public.criteria where round_id = a.round_id loop
    given := p_scores -> c.id::text;
    if given is null or jsonb_typeof(given) = 'null' then
      if p_final then raise exception 'Give a score for "%".', c.name; end if;
    elsif jsonb_typeof(given) <> 'number' or given::numeric not between 0 and c.max_score then
      raise exception '"%" is scored from 0 to %.', c.name, c.max_score;
    else
      insert into public.scores values (a.id, c.id, given::numeric);
    end if;
  end loop;
  if p_final and not exists (select 1 from public.scores where assignment_id = a.id) then raise exception 'This round has no scoring criteria yet.'; end if;
end $$;

create function private.reopen_review(p_assignment uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if exists (select 1 from public.assignments a join public.rounds r on r.id = a.round_id where a.id = p_assignment and r.results_published_at is not null) then
    raise exception 'Take the published results back first.';
  end if;
  update public.reviews set submitted_at = null, updated_at = clock_timestamp() where assignment_id = p_assignment and submitted_at is not null;
  if not found then raise exception 'There is no submitted review to reopen.'; end if;
  perform private.log('reopen review', p_assignment::text);
end $$;

-- Marks already given must keep their meaning.
create function private.keep_criteria() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.scores s join public.criteria c on c.id = s.criterion_id
             where c.round_id = any (array[case when tg_op <> 'INSERT' then old.round_id end, case when tg_op <> 'DELETE' then new.round_id end]))
     and (tg_op <> 'UPDATE' or (old.max_score, old.weight, old.round_id) is distinct from (new.max_score, new.weight, new.round_id)) then
    raise exception 'Scoring has started, so the criteria for this round are locked.';
  end if;
  return coalesce(new, old);
end $$;
create trigger keep_criteria before insert or update or delete on public.criteria for each row execute function private.keep_criteria();

-- Results -----------------------------------------------------------------------------------------
-- Each evaluator: sum of (score / max x weight) / sum of weights, out of 100. Team: average of its evaluators.
create function private.calculate_results(p_round int) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.event_settings;
begin
  perform private.require_admin();
  if not exists (select 1 from public.rounds where id = p_round and results_published_at is null) then raise exception 'These results are already published.'; end if;
  select * into s from public.event_settings;
  delete from public.results x where x.round_id = p_round
    and not exists (select 1 from public.submissions b join public.teams t on t.id = b.team_id where b.round_id = p_round and b.team_id = x.team_id and t.status = 'confirmed');
  with one as (
    select a.team_id, sum(c.weight * k.score / c.max_score) / sum(c.weight) * 100 as total
    from public.assignments a join public.reviews r on r.assignment_id = a.id and r.submitted_at is not null
      join public.scores k on k.assignment_id = a.id join public.criteria c on c.id = k.criterion_id
    where a.round_id = p_round and a.conflict_reason is null group by a.id, a.team_id
  ), team as (
    select b.team_id, round(avg(one.total), 2) as score, count(one.total) as n, round(max(one.total) - min(one.total), 2) as spread
    from public.submissions b join public.teams t on t.id = b.team_id and t.status = 'confirmed' left join one on one.team_id = b.team_id
    where b.round_id = p_round group by b.team_id
  )
  insert into public.results as x (round_id, team_id, score, place, reviews_counted, spread, flagged, calculated_at)
  select p_round, team_id, score, case when score is not null then rank() over (order by score desc nulls last) end, n, spread,
    n < s.evaluators_per_team or coalesce(spread > s.disagreement_points, false), clock_timestamp() from team
  on conflict (round_id, team_id) do update set score = excluded.score, place = excluded.place, reviews_counted = excluded.reviews_counted,
    spread = excluded.spread, flagged = excluded.flagged, calculated_at = excluded.calculated_at;
  perform private.log('calculate results', p_round::text);
end $$;

create function private.set_place(p_round int, p_team uuid, p_place int, p_award text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.results x set place = p_place, award = nullif(btrim(p_award), '') from public.rounds r
    where r.id = x.round_id and x.round_id = p_round and x.team_id = p_team and r.results_published_at is null;
  if not found then raise exception 'Calculate the results first, or take the published results back.'; end if;
  perform private.log('set place', p_team::text, jsonb_build_object('round', p_round, 'place', p_place, 'award', p_award));
end $$;

-- p_anyway publishes even if some reviews are missing. Ties and out-of-date totals always stop it.
create function private.publish_results(p_round int, p_anyway boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform 1 from public.rounds where id = p_round and results_published_at is null for update;
  if not found then raise exception 'These results are already published.'; end if;
  if not exists (select 1 from public.results where round_id = p_round) then raise exception 'Calculate the results first.'; end if;
  if exists (select 1 from public.reviews r join public.assignments a on a.id = r.assignment_id
             where a.round_id = p_round and r.updated_at > (select min(calculated_at) from public.results where round_id = p_round)) then
    raise exception 'A review changed since the results were calculated. Calculate them again.';
  end if;
  if exists (select 1 from public.results where round_id = p_round and place is not null group by place having count(*) > 1) then
    raise exception 'Some teams are tied. Give each one its own place first.';
  end if;
  if not coalesce(p_anyway, false) and (exists (select 1 from public.results where round_id = p_round and score is null)
      or exists (select 1 from public.assignments a left join public.reviews r on r.assignment_id = a.id
                 where a.round_id = p_round and a.conflict_reason is null and r.submitted_at is null)) then
    raise exception 'Some reviews are not finished yet.';
  end if;
  update public.rounds set results_published_at = now() where id = p_round;
  insert into public.email_queue (user_id, kind, details)
    select m.user_id, 'results_out', jsonb_build_object('round', r.name) from public.results x join public.team_members m on m.team_id = x.team_id
      join public.rounds r on r.id = x.round_id where x.round_id = p_round;
  perform private.log('publish results', p_round::text, jsonb_build_object('anyway', p_anyway));
end $$;

create function private.unpublish_results(p_round int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.rounds set results_published_at = null where id = p_round and results_published_at is not null;
  if not found then raise exception 'These results are not published.'; end if;
  delete from public.email_queue where kind = 'results_out' and sent_at is null and details ->> 'round' = (select name from public.rounds where id = p_round);
  perform private.log('take back results', p_round::text);
end $$;

-- A team's own published results. Comments come without the evaluator's name.
create function private.my_results() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('round', r.name, 'score', x.score, 'place', x.place, 'award', x.award,
    'comments', (select coalesce(jsonb_agg(v.comment_for_team order by md5(v.assignment_id::text)), '[]') from public.assignments a join public.reviews v on v.assignment_id = a.id
                 where a.round_id = x.round_id and a.team_id = x.team_id and v.submitted_at is not null and v.comment_for_team is not null)) order by r.sort, r.id), '[]')
  from public.results x join public.rounds r on r.id = x.round_id where x.team_id = private.my_team_id() and r.results_published_at <= now()
$$;

-- What the web can call -----------------------------------------------------------------------------
create function public.save_submission(p_round int, p_title text, p_summary text, p_repo_url text default null, p_video_url text default null, p_file_path text default null) returns void
  language sql set search_path = '' as $$ select private.save_submission(p_round, p_title, p_summary, p_repo_url, p_video_url, p_file_path) $$;
create function public.assign_evaluators(p_round int) returns jsonb language sql set search_path = '' as $$ select private.assign_evaluators(p_round) $$;
create function public.assign_one(p_round int, p_team uuid, p_evaluator uuid) returns void language sql set search_path = '' as $$ select private.assign_one(p_round, p_team, p_evaluator) $$;
create function public.unassign(p_assignment uuid) returns void language sql set search_path = '' as $$ select private.unassign(p_assignment) $$;
create function public.my_assignments() returns jsonb language sql stable set search_path = '' as $$ select private.my_assignments() $$;
create function public.declare_conflict(p_assignment uuid, p_reason text) returns void language sql set search_path = '' as $$ select private.declare_conflict(p_assignment, p_reason) $$;
create function public.submit_review(p_assignment uuid, p_scores jsonb, p_comment text default null, p_note text default null, p_final boolean default false) returns void
  language sql set search_path = '' as $$ select private.submit_review(p_assignment, p_scores, p_comment, p_note, p_final) $$;
create function public.reopen_review(p_assignment uuid) returns void language sql set search_path = '' as $$ select private.reopen_review(p_assignment) $$;
create function public.calculate_results(p_round int) returns void language sql set search_path = '' as $$ select private.calculate_results(p_round) $$;
create function public.set_place(p_round int, p_team uuid, p_place int, p_award text default null) returns void language sql set search_path = '' as $$ select private.set_place(p_round, p_team, p_place, p_award) $$;
create function public.publish_results(p_round int, p_anyway boolean default false) returns void language sql set search_path = '' as $$ select private.publish_results(p_round, p_anyway) $$;
create function public.unpublish_results(p_round int) returns void language sql set search_path = '' as $$ select private.unpublish_results(p_round) $$;
create function public.my_results() returns jsonb language sql stable set search_path = '' as $$ select private.my_results() $$;

begin;
\ir helpers.psql
select no_plan();
select tests.person('Asha', 'College A'), tests.person('Bala', 'College B'), tests.person('Chitra', 'College C'), tests.person('Root', 'College R', 'admin'),
  tests.person('Eva', 'College E', 'evaluator'), tests.person('Farid', 'College F', 'evaluator'), tests.person('Gita', ' college a ', 'evaluator');
update public.event_settings set registration_opens_at = now() - interval '9 days', team_min = 1, team_max = 3, allow_mixed_colleges = true;
do $$ declare n text; begin
  foreach n in array array['Asha', 'Bala', 'Chitra'] loop
    perform tests.login(n); perform public.create_team(n || ' crew'); perform public.choose_problem('BRIG26-A0H-PS01'); perform public.confirm_team(); perform set_config('role', 'postgres', true);
  end loop; end $$;
insert into public.rounds (name, submissions_open_at, submissions_close_at) values ('Round 1', now() + interval '1 second', now() + interval '1 day');
create temp table r as select id, id::text as s from public.rounds; grant select on r to authenticated;
insert into public.criteria (round_id, name, max_score, weight) select id, 'Idea', 10, 3 from r union all select id, 'Build', 20, 1 from r;
create function tests.submit(p_file text default null) returns void language sql as $$ select public.save_submission((select id from r), 'Our work', 'A long enough summary', 'https://github.com/x/y', null, p_file) $$;
create function tests.marks(i numeric, b numeric) returns jsonb language sql as $$ select jsonb_object_agg(id::text, case name when 'Idea' then i else b end) from public.criteria $$;
create function tests.job(p_eval text, p_leader text) returns uuid language sql security definer as $$ select id from public.assignments where evaluator_id = tests.id(p_eval) and team_id = tests.team(p_leader) $$;
grant execute on all functions in schema tests to authenticated;

-- Submitting
select tests.login('Asha'); select throws_like('select tests.submit()', 'Submissions are closed%', 'closed one second before opening'); reset role;
update public.rounds set submissions_open_at = now() - interval '1 day', submissions_close_at = now() + interval '1 second';
select tests.login('Asha');
select lives_ok('select tests.submit()', 'open one second before the deadline');
select lives_ok('select tests.submit()', 'and can be edited');
select throws_ok($$select public.save_submission((select id from r), 'Our work', 'A long enough summary', 'javascript:alert(1)')$$, '23514', null, 'only https links');
select throws_like(format('select tests.submit(%L)', tests.team('Bala') || '/' || (select s from r) || '/a.pdf'), 'Upload the PDF%', 'another team''s file is refused');
select lives_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'submissions', tests.team('Asha') || '/' || (select s from r) || '/a.pdf'), 'a team adds its PDF');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'submissions', tests.team('Bala') || '/' || (select s from r) || '/a.pdf'), '42501', null, 'but not in another team''s folder');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('submissions', 'x/../a.pdf')$$, '42501', null, 'odd file names are refused');
select tests.submit(tests.team('Asha') || '/' || (select s from r) || '/a.pdf');
reset role;
select tests.login('Bala'); select tests.submit(); select is((select count(*)::int from storage.objects), 0, 'other teams cannot open the PDF'); reset role;
select tests.login('Chitra'); select tests.submit(); reset role;
select tests.login('Root', 'aal2'); select throws_like($$select public.assign_evaluators((select id from r))$$, 'Assign evaluators after%', 'assigning waits for the deadline'); reset role;

update public.rounds set submissions_close_at = now();
select tests.login('Asha');
select throws_like('select tests.submit()', 'Submissions are closed%', 'closed exactly at the deadline');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'submissions', tests.team('Asha') || '/' || (select s from r) || '/late.pdf'), '42501', null, 'no late PDFs');
reset role;

-- Assigning: Gita shares a college with Asha, typed differently
select tests.login('Root', 'aal2');
select is(public.assign_evaluators((select id from r)) -> 'teams_short', '[]'::jsonb, 'every team gets enough evaluators');
select is((select count(*)::int from public.assignments), 6, 'two evaluators for each of three teams');
select is(tests.job('Gita', 'Asha'), null, 'nobody judges their own college');
select throws_like($$select public.assign_one((select id from r), tests.team('Asha'), tests.id('Gita'))$$, 'This person cannot judge%', 'not even by hand');
select is((public.assign_evaluators((select id from r)) ->> 'added')::int, 0, 'running it again adds nothing');
reset role;
select ok((select max(n) - min(n) <= 2 from (select count(*) n from public.assignments group by evaluator_id) x), 'work is shared out');

-- Make the pairs fixed for the sums: Eva and Farid judge everyone
delete from public.assignments;
insert into public.assignments (round_id, team_id, evaluator_id) select r.id, tests.team(l), tests.id(e) from r, unnest(array['Asha','Bala','Chitra']) l, unnest(array['Eva','Farid']) e;

-- Evaluating
select tests.login('Eva');
select is(jsonb_array_length(public.my_assignments()), 3, 'an evaluator sees their teams');
select ok(public.my_assignments()::text !~* 'crew|college|Asha', 'without names or colleges');
select is((select count(*)::int from storage.objects), 1, 'and can open the PDF');
select throws_like($$select public.submit_review(tests.job('Farid', 'Asha'), tests.marks(5, 5))$$, 'This team is not assigned%', 'not someone else''s review');
select throws_like($$select public.submit_review(tests.job('Eva', 'Asha'), tests.marks(11, 5))$$, '"Idea" is scored from 0 to 10%', 'no marks above the maximum');
select throws_like($$select public.submit_review(tests.job('Eva', 'Asha'), tests.marks(-1, 5))$$, '"Idea" is scored%', 'no negative marks');
select throws_like($$select public.submit_review(tests.job('Eva', 'Asha'), '{"999": 5}')$$, 'The scores do not match%', 'no unknown criteria');
select throws_like($$select public.submit_review(tests.job('Eva', 'Asha'), '{}', null, null, true)$$, 'Give a score for%', 'a final review needs every score');
select lives_ok($$select public.submit_review(tests.job('Eva', 'Asha'), '{}', 'draft')$$, 'a draft does not');
select public.submit_review(tests.job('Eva', 'Asha'), tests.marks(8, 10), 'Clear idea', 'private words', true);
select throws_like($$select public.submit_review(tests.job('Eva', 'Asha'), tests.marks(10, 20))$$, '%submitted and locked%', 'a submitted review is locked');
select public.submit_review(tests.job('Eva', 'Bala'), tests.marks(9, 18), null, null, true);
select public.submit_review(tests.job('Eva', 'Chitra'), tests.marks(2, 4), null, null, true);
reset role;
select tests.login('Farid');
select is((select count(*)::int from public.scores), 0, 'evaluators cannot see each other''s scores');
select public.submit_review(tests.job('Farid', 'Asha'), tests.marks(6, 20), null, null, true);
reset role;
select throws_like($$update public.criteria set max_score = 5 where name = 'Idea'$$, 'Scoring has started%', 'criteria lock once scoring starts');
select tests.login('Root', 'aal2');
select public.calculate_results((select id from r));
select throws_like($$select public.publish_results((select id from r))$$, 'Some reviews are not finished%', 'missing reviews stop publishing');
reset role;
select tests.login('Farid');
select public.submit_review(tests.job('Farid', 'Bala'), tests.marks(4, 8), null, null, true);
select public.submit_review(tests.job('Farid', 'Chitra'), tests.marks(2, 4), null, null, true);
reset role;

-- By hand: Asha  Eva (8/10x3 + 10/20x1)/4 = 72.5, Farid (6/10x3 + 20/20x1)/4 = 70, average 71.25
--          Bala  Eva 90, Farid 40, average 65, 50 apart.   Chitra 20 and 20.
select tests.login('Root', 'aal2');
select throws_like($$select public.publish_results((select id from r))$$, 'A review changed%', 'out-of-date totals stop publishing');
select public.calculate_results((select id from r));
select results_eq($$select place, score, spread, flagged from public.results order by place$$, $$values (1, 71.25, 2.50, false), (2, 65.00, 50.00, true), (3, 20.00, 0.00, false)$$, 'scores match the sums done by hand, and big disagreement is flagged');
select public.set_place((select id from r), tests.team('Bala'), 1, null);
select throws_like($$select public.publish_results((select id from r))$$, 'Some teams are tied%', 'ties stop publishing');
select public.set_place((select id from r), tests.team('Bala'), 2, 'Best build');
reset role;
select tests.login('Asha');
select is(public.my_results(), '[]'::jsonb, 'no results before publishing');
select is((select count(*)::int from public.results) + (select count(*)::int from public.scores) + (select count(*)::int from public.reviews), 0, 'and no way to read them directly');
reset role;
select tests.login('Root', 'aal2'); select lives_ok($$select public.publish_results((select id from r))$$, 'publishing works'); reset role;
select tests.login('Asha');
select is(public.my_results() -> 0 ->> 'place', '1', 'a team sees its place after publishing');
select is(public.my_results() -> 0 -> 'comments', '["Clear idea"]'::jsonb, 'and the comment meant for it');
select ok(public.my_results()::text !~ 'private words|crew', 'but no private notes or other teams');
reset role;
select tests.login('Root', 'aal2');
select throws_like($$select public.reopen_review(tests.job('Eva', 'Asha'))$$, 'Take the published%', 'published reviews stay locked');
select public.unpublish_results((select id from r)); select public.reopen_review(tests.job('Eva', 'Asha'));
reset role;
select tests.login('Asha'); select is(public.my_results(), '[]'::jsonb, 'results can be taken back'); reset role;
select tests.login('Eva');
select lives_ok($$select public.declare_conflict(tests.job('Eva', 'Asha'), 'I mentored them')$$, 'an evaluator can step aside');
select is((select count(*)::int from storage.objects), 0, 'and then cannot open the work');
reset role;
select * from finish();
rollback;

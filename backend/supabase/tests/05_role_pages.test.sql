begin;
\ir helpers.psql
select no_plan();
select tests.person('Asha'), tests.person('Bala'), tests.person('Eva', 'evaluator'), tests.person('Finn', 'evaluator'), tests.person('Vik', 'volunteer'), tests.person('Root', 'admin');
update public.event_settings set registration_opens_at = now() - interval '1 day', evaluators_per_team = 2;
select tests.login('Asha'); select tests.register('Alpha'); reset role;

-- Who may call them
select tests.login('Asha');
select throws_like('select public.' || f, 'Only an admin%', f || ' refuses participants') from unnest(array['admin_overview()', 'admin_teams()', 'find_people()', 'evaluation_board(1)']) f;
reset role;
select tests.login('Root');
select throws_like('select public.' || f, 'Only an admin%', f || ' needs the authenticator code') from unnest(array['admin_overview()', 'admin_teams()', 'find_people()', 'evaluation_board(1)']) f;

-- Registration stage
select tests.login('Root', 'aal2');
select is(public.admin_overview() -> 'stages', '{"registration": "now", "submissions": "next", "evaluation": "next", "results": "next"}'::jsonb, 'stages during registration');
select is(public.admin_overview() ->> 'people', '4', 'people are the members of confirmed teams');
select is((select string_agg(x ->> 'code', ',') from jsonb_array_elements(public.admin_overview() -> 'signals') x), 'no_closing_date,no_round,no_team', 'what needs attention during registration');
select is(public.find_people('', 'no_team') #>> '{0,email}', 'bala@example.test', 'the no-team list has only participants without one');
select is(jsonb_array_length(public.find_people('', 'staff')), 4, 'the staff list');
select is(public.admin_teams() #>> '{0,contact_email}', 'asha@example.test', 'admins see how to reach a team');

-- Submissions
insert into public.rounds (name, submissions_open_at, submissions_close_at) values ('Round T', now() - interval '2 days', now() + interval '1 day');
insert into public.criteria (round_id, name, max_score) select id, 'Idea', 10 from public.rounds where name = 'Round T';
reset role;
create temp table rt as select id from public.rounds where name = 'Round T'; grant select on rt to authenticated;
select tests.login('Asha');
select is(public.my_work() #>> '{0,open}', 'true', 'a confirmed team can submit');
select public.save_submission((select id from rt), 'Work', 'A long enough summary');
select is(public.my_work() #>> '{0,work,title}', 'Work', 'and sees what it sent');
reset role;
select tests.login('Bala'); select is(public.my_work(), '[]'::jsonb, 'no team, no work'); reset role;

-- Evaluation
update public.rounds set submissions_close_at = now() - interval '1 hour' where name = 'Round T';
select tests.login('Root', 'aal2');
select is(public.admin_overview() -> 'stages' ->> 'evaluation', 'now', 'evaluation starts when submissions close');
select ok(public.admin_overview() -> 'signals' @> '[{"code": "teams_short", "n": 1}]', 'a team without evaluators is flagged');
select public.assign_evaluators((select id from rt));
select ok(public.admin_overview() -> 'signals' @> '[{"code": "evaluators_not_started", "n": 2}]', 'evaluators who have not started are flagged');
reset role;
select tests.login('Eva');
select public.submit_review((public.my_assignments() #>> '{0,assignment_id}')::uuid, (select jsonb_build_object(id::text, 8) from public.criteria where round_id = (select id from rt)), 'Good', 'Quiet note', true);
select throws_like($$select public.evaluation_board(1)$$, 'Only an admin%', 'evaluators cannot open the board');
reset role;
select tests.login('Root', 'aal2');
select is((select x ->> 'total' from jsonb_array_elements(public.evaluation_board((select id from rt)) #> '{teams,0,reviews}') x where x ->> 'evaluator' = 'Eva Test')::numeric, 80::numeric, 'the board shows a submitted total');
select is((select x ->> 'total' from jsonb_array_elements(public.evaluation_board((select id from rt)) #> '{teams,0,reviews}') x where x ->> 'evaluator' = 'Finn Test'), null, 'and none for an unfinished review');
select is(public.evaluation_board((select id from rt)) ->> 'scoring_started', 'true', 'the board knows scoring has started');
reset role;

select * from finish();
rollback;

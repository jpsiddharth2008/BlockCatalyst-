begin;
\ir helpers.psql
select no_plan();
select tests.person('Asha'), tests.person('Bala'), tests.person('Vik', 'volunteer'), tests.person('Uma', 'volunteer'), tests.person('Eva', 'evaluator'), tests.person('Root', 'admin');
update public.event_settings set registration_opens_at = now() - interval '1 day';
select tests.login('Asha'); select tests.register('Alpha'); reset role;
select tests.login('Bala'); select tests.register('Beta'); reset role;
create temp table t as select id, number, name from public.teams; grant select on t to authenticated;
create temp table m as select m.id, m.position from public.team_members m join t on t.id = m.team_id where t.name = 'Alpha'; grant select on m to authenticated;

-- Finding a team without its ticket
select tests.login('Asha');
select throws_like($$select public.find_team('Beta')$$, 'Only volunteers%', 'a team cannot search');
select throws_like($$select public.check_in_team((select id from t where name = 'Alpha'))$$, 'Only volunteers%', 'or check itself in'); reset role;
select tests.login('Eva'); select throws_like($$select public.find_team('Beta')$$, 'Only volunteers%', 'a judge cannot see who is in a team'); reset role;
select tests.login('Root'); select throws_like($$select public.find_team('Beta')$$, 'Only volunteers%', 'an admin needs their code'); reset role;
select tests.login('Vik');
select is(public.find_team(' ALPH ') #>> '{0,team}', 'Alpha', 'part of a team name, in any case');
select is(public.find_team('beta member 2') #>> '{0,team}', 'Beta', 'a member''s name');
select is(public.find_team('cb.test.beta3') #>> '{0,team}', 'Beta', 'a roll number');
select is(public.find_team('Team ' || (select number from t where name = 'Beta')) #>> '{0,team}', 'Beta', 'the team number');
select is(jsonb_array_length(public.find_team('%%%')), 0, 'search signs are plain text');
select is(jsonb_array_length(public.find_team('member')), 2, 'several teams can match');
select throws_like($$select public.find_team('a')$$, 'Type at least 3%', 'one letter is not enough');
select ok(public.find_team('alpha')::text !~ 'example.test|00000 00000|token', 'no contact details and no ticket');

-- Checking in and undoing
select is((select count(*)::int from jsonb_array_elements(public.check_in_team((select id from t where name = 'Alpha'), (select array_agg(id) from m where position < 3)) -> 'members') x where (x ->> 'can_undo')::boolean), 2, 'only the ticked people are checked in, and can be undone');
select lives_ok($$select public.undo_check_in((select id from m where position = 1))$$, 'a volunteer undoes their own check-in');
select throws_like($$select public.undo_check_in((select id from m where position = 1))$$, 'They are not checked in%', 'once'); reset role;
select tests.login('Uma');
select is((select count(*)::int from jsonb_array_elements(public.check_in_team((select id from t where name = 'Alpha')) -> 'members') x where (x ->> 'can_undo')::boolean), 0, 'another volunteer is not offered it');
select throws_like($$select public.undo_check_in((select id from m where position = 2))$$, 'Ask an admin%', 'and cannot'); reset role;
select tests.login('Asha'); select throws_like($$select public.undo_check_in((select id from m where position = 2))$$, 'Only volunteers%', 'nor can the team'); reset role;
select is((select count(*)::int from public.audit_log where action = 'undo check-in'), 1, 'the undo is on record');
update public.teams set status = 'cancelled' where name = 'Beta';
select tests.login('Vik');
select is(jsonb_array_length(public.find_team('beta')), 0, 'a cancelled team is not found');
select throws_like($$select public.check_in_team((select id from t where name = 'Beta'))$$, 'This team is not confirmed%', 'or checked in'); reset role;

-- A reopened review says so until it is submitted again
insert into public.rounds (name, submissions_open_at, submissions_close_at) values ('Round 1', now() - interval '2 days', now() - interval '1 day');
insert into public.criteria (round_id, name, max_score, weight) select id, 'Idea', 10, 1 from public.rounds;
insert into public.assignments (round_id, team_id, evaluator_id) select r.id, (select id from t where name = 'Alpha'), tests.id('Eva') from public.rounds r;
create temp table a as select a.id, (select jsonb_build_object(id::text, 5) from public.criteria) as marks from public.assignments a; grant select on a to authenticated;
select tests.login('Eva');
select public.submit_review((select id from a), '{}'); select is(public.my_assignments() #>> '{0,reopened}', 'false', 'a draft is not reopened');
select public.submit_review((select id from a), (select marks from a), null, null, true); reset role;
select tests.login('Root', 'aal2'); select public.reopen_review((select id from a)); reset role;
select tests.login('Eva'); select is(public.my_assignments() #>> '{0,reopened}', 'true', 'a reopened one is');
select public.submit_review((select id from a), (select marks from a)); select is(public.my_assignments() #>> '{0,reopened}', 'true', 'still, while it is a draft');
select public.submit_review((select id from a), (select marks from a), null, null, true); select is(public.my_assignments() #>> '{0,reopened}', 'false', 'not once it is submitted'); reset role;
select * from finish();
rollback;

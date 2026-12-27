begin;
\ir helpers.psql
select no_plan();
select tests.person('Asha'), tests.person('Bala'), tests.person('Vik', 'College V', 'volunteer'), tests.person('Root', 'College R', 'admin');
update public.event_settings set registration_opens_at = now() - interval '1 day', team_min = 1, team_max = 3, allow_mixed_colleges = true;
select tests.login('Asha'); select public.create_team('Alpha'); select public.choose_problem('BRIG26-A0H-PS01'); select public.confirm_team(); reset role;
create temp table k as select token from public.tickets; grant select on k to authenticated;

select tests.login('Vik');
select throws_like($$select public.check_in('nonsense')$$, 'This ticket is not valid%', 'a made-up ticket is refused');
select is(public.check_in((select token from k)) - 'checked_in_at', '{"name": "Asha Test", "team": "Alpha", "already": false}'::jsonb, 'a volunteer sees only name and team');
select is(public.check_in((select token from k)) ->> 'already', 'true', 'a second scan says so');
select throws_like($$select public.undo_check_in(tests.id('Asha'))$$, 'Only an admin%', 'volunteers cannot undo');
select throws_like($$select public.find_people('')$$, 'Only an admin%', 'volunteers cannot look people up');
reset role;
select tests.login('Root', 'aal2');
select lives_ok($$select public.undo_check_in(tests.id('Asha'))$$, 'an admin can undo');
select is(public.find_people('asha@') #>> '{0,team}', 'Alpha', 'an admin finds people by email');
select is(jsonb_array_length(public.find_people('%')), 0, 'search signs are plain text');
select throws_like($$select public.set_role(tests.id('Asha'), 'evaluator', true)$$, 'This person is in a team%', 'a competitor cannot become an evaluator');
select throws_like($$select public.set_team_status(tests.team('Asha'), 'cancelled', '')$$, 'Give a short reason%', 'cancelling needs a reason');
select public.set_team_status(tests.team('Asha'), 'cancelled', 'duplicate team');
reset role;
select tests.login('Vik'); select throws_like($$select public.check_in((select token from k))$$, 'This ticket is not valid%', 'a cancelled team''s ticket stops working'); reset role;
update public.event_settings set registration_closes_at = now();
select tests.login('Asha'); select lives_ok($$select public.leave_team()$$, 'members can always leave a cancelled team'); reset role;
select is((select details ->> 'reason' from public.audit_log where action = 'set team status'), 'duplicate team', 'the reason is logged');
select * from finish();
rollback;

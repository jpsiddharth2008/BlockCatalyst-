begin;
\ir helpers.psql
select no_plan();
select tests.person('Asha'), tests.person('Bala', 'College B'), tests.person('Chitra'), tests.person('Dev'), tests.person('Eva', 'College E', 'evaluator'), tests.person('Root', 'College R', 'admin');
insert into auth.users (id, email) values (gen_random_uuid(), 'new@example.test');

-- Nothing is decided yet
select tests.login('Asha');
select throws_like($$select public.create_team('Alpha')$$, 'Registration is not open%', 'closed until a date is set');
reset role;
update public.event_settings set registration_opens_at = now() + interval '1 second';
select tests.login('Asha'); select throws_like($$select public.create_team('Alpha')$$, 'Registration is not open%', 'closed one second before opening'); reset role;
update public.event_settings set registration_opens_at = now() - interval '1 day', registration_closes_at = now() + interval '1 second';

select tests.login('New');
select throws_like($$select public.create_team('Alpha')$$, 'Fill in your details%', 'details come before a team');
select throws_like($$select public.save_profile('New Person', '9000000000', null, 'College N', 'CSE', 1, false)$$, '%privacy note%', 'consent is required');
select throws_like($$select public.save_profile('New Person', '9000000000', null, '  ', 'CSE', 1, true)$$, 'Choose your college%', 'college is required');
select lives_ok($$select public.save_profile('New Person', '9000000000', null, 'College N', 'CSE', 1, true)$$, 'details save');
select is(public.my_home() #>> '{profile,college}', 'College N', 'details come back');
reset role;

select tests.login('Eva'); select throws_like($$select public.create_team('Judges')$$, 'Evaluators cannot%', 'evaluators cannot compete'); reset role;
select tests.login('Asha');
select lives_ok($$select public.create_team('Alpha')$$, 'one second before closing still works');
select throws_like($$select public.create_team('Second')$$, 'You are already%', 'one team per person');
select matches(public.my_home() #>> '{team,invite_code}', '^[A-HJ-NP-Z2-9]{8}$', 'the leader gets an invite code');
select throws_like($$select public.confirm_team()$$, 'The team rules%', 'confirming waits for the team size');
reset role;
select tests.login('Bala'); select throws_like($$select public.create_team(' alpha ')$$, 'That team name is taken%', 'team names are unique'); select throws_like(format('select public.join_team(%L)', tests.code('Asha')), 'The team size%', 'joining waits for the team size'); reset role;
update public.event_settings set team_min = 2, team_max = 3, allow_mixed_colleges = false;

select tests.login('Bala'); select throws_like(format('select public.join_team(%L)', tests.code('Asha')), '%same college%', 'mixed colleges refused when not allowed'); reset role;
update public.event_settings set allow_mixed_colleges = true;
select tests.login('Bala');
select is(public.join_team('WRONGCDE') ->> 'ok', 'false', 'a wrong code is refused');
select is(public.join_team(lower(left(tests.code('Asha'), 4)) || '-' || substr(tests.code('Asha'), 5)) ->> 'ok', 'true', 'the code works in small letters with a dash');
select is(public.my_home() #>> '{team,members,0,name}', 'Asha Test', 'teammates see names');
select ok(public.my_home()::text not like '%example.test%', 'teammates do not see emails');
select throws_like($$select public.confirm_team()$$, 'Only the team leader%', 'only the leader confirms');
select throws_like($$select public.remove_member(tests.id('Asha'))$$, 'Only the team leader%', 'only the leader removes people');
select throws_like($$select public.new_invite_code()$$, 'Only the team leader%', 'only the leader changes the code');
reset role;
select tests.login('Asha');
select throws_like($$select public.confirm_team()$$, 'Choose a problem%', 'a problem is needed');
select throws_like($$select public.choose_problem('NOPE')$$, 'Choose a problem%', 'the problem must exist');
select public.choose_problem('BRIG26-A0H-PS20');
select is(public.confirm_team(), 'confirmed', 'a complete team is confirmed automatically');
select ok(public.my_home() ->> 'ticket' is not null, 'tickets appear');
select throws_like($$select public.save_profile('Asha Test', '9000000000', null, 'Elsewhere', 'CSE', 2, true)$$, 'Your college cannot%', 'college is fixed after confirming');
select lives_ok($$select public.save_profile('Asha New', '9000000000', null, 'College A', 'CSE', 3, true)$$, 'other details can still change');
reset role;
select is((select count(*)::int from public.email_queue where kind = 'team_confirmed'), 2, 'each member gets an email queued');
select tests.login('Chitra'); select public.join_team(tests.code('Asha')); select ok(public.my_home() ->> 'ticket' is not null, 'joining a confirmed team gives a ticket'); reset role;
select tests.login('Dev'); select throws_like(format('select public.join_team(%L)', tests.code('Asha')), 'That team is full%', 'a full team is full'); reset role;

-- Leaving
select tests.login('Asha'); select public.leave_team(); reset role;
select is((select leader_id from public.teams where name = 'Alpha'), tests.id('Bala'), 'leadership passes to the next member');
select is((select count(*)::int from public.tickets), 2, 'the ticket goes with the member');
create temp table old_code as select tests.code('Bala') as c; grant select on old_code to authenticated;
select tests.login('Bala'); select public.remove_member(tests.id('Chitra')); reset role;
select is((select status::text from public.teams where name = 'Alpha'), 'forming', 'too few people: no longer confirmed');
select is((select count(*)::int from public.tickets), 0, 'and no tickets');
select tests.login('Chitra'); select is(public.join_team((select c from old_code)) ->> 'ok', 'false', 'a removed person cannot use the old code'); select public.join_team(tests.code('Bala')); reset role;

-- A limit, for later
update public.event_settings set max_teams = 1;
select tests.login('Bala'); select is(public.confirm_team(), 'confirmed', 'first team fits the limit'); reset role;
update public.event_settings set team_min = 1;
select tests.login('Dev'); select public.create_team('Delta'); select public.choose_problem('BRIG26-A0H-PS02'); select is(public.confirm_team(), 'waitlisted', 'the next one waits'); select is(public.my_home() ->> 'ticket', null, 'no ticket while waiting'); reset role;
select tests.login('Root', 'aal2'); select public.set_team_status(tests.team('Dev'), 'confirmed', 'extra space'); reset role;
select tests.login('Dev'); select ok(public.my_home() ->> 'ticket' is not null, 'an admin can let a waiting team in'); reset role;

-- After closing
update public.event_settings set registration_closes_at = now();
select tests.login('Asha'); select throws_like(format('select public.join_team(%L)', tests.code('Bala')), 'Registration is not open%', 'closed exactly at the deadline'); select throws_like($$select public.create_team('Late')$$, 'Registration is not open%', 'no late teams'); reset role;
select tests.login('Chitra'); select throws_like($$select public.leave_team()$$, 'Teams are locked%', 'members are locked'); reset role;
select tests.login('Root', 'aal2'); select public.give_extra_time(tests.team('Bala'), now() + interval '1 hour', 'approved swap'); reset role;
select tests.login('Asha'); select is(public.join_team(tests.code('Bala')) ->> 'ok', 'true', 'extra time opens that one team'); reset role;
select is((select count(*)::int from public.audit_log where action like '%deadline_exceptions' and actor = tests.id('Root')), 1, 'extra time is logged');

-- Guessing codes
select tests.login('New');
select public.join_team('GUESS' || i) from generate_series(1, 10) i;
select matches(public.join_team(tests.code('Bala')) ->> 'message', '^Too many', 'ten wrong codes stop further guesses');
reset role;

-- Deleting an account
delete from auth.users where id = tests.id('Bala');
select is((select count(*)::int from public.teams where name = 'Alpha' and leader_id is not null and leader_id <> tests.id('Dev')), 1, 'a deleted leader is replaced');
delete from auth.users where email like '%@example.test';
select is((select count(*)::int from public.profiles) + (select count(*)::int from public.team_members) + (select count(*)::int from public.tickets) + (select count(*)::int from public.email_queue), 0, 'deleting accounts removes personal data');
select * from finish();
rollback;

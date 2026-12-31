begin;
\ir helpers.psql
select no_plan();
select tests.person('Asha'), tests.person('Bala'), tests.person('Vik', 'volunteer'), tests.person('Root', 'admin');
update public.event_settings set registration_opens_at = now() - interval '1 day';
select tests.login('Asha'); select tests.register('Alpha'); reset role;
create temp table k as select token from public.tickets; grant select on k to authenticated;
create temp table m as select id, position from public.team_members; grant select on m to authenticated;

-- Check-in
select tests.login('Asha'); select throws_like($$select public.check_in((select token from k))$$, 'Only volunteers%', 'a team cannot check itself in'); reset role;
select tests.login('Vik');
select throws_like($$select public.check_in('nonsense')$$, 'This ticket is not valid%', 'a made-up ticket is refused');
select is(public.check_in((select token from k)) ->> 'team', 'Alpha', 'a scan shows the team');
select is((select count(*)::int from jsonb_array_elements(public.check_in((select token from k)) -> 'members') x where x ->> 'checked_in_at' is not null), 0, 'and checks nobody in by itself');
select ok(public.check_in((select token from k))::text !~ 'example.test|00000 00000|CSE', 'a volunteer sees no contact details');
select is((select count(*)::int from jsonb_array_elements(public.check_in((select token from k), (select array_agg(id) from m where position < 3)) -> 'members') x where x ->> 'checked_in_at' is not null), 2, 'only the ticked people are checked in');
select throws_like($$select public.check_in(left((select token from k), 7))$$, 'This ticket is not valid%', 'seven characters are not enough');
select is(public.check_in((select upper(left(token, 4) || ' ' || substr(token, 5, 4)) from k)) ->> 'team', 'Alpha', 'the short code works, however it is typed');
reset role; update public.team_members set checked_in_at = now() - interval '16 minutes' where position = 1; select tests.login('Vik');
select throws_like($$select public.undo_check_in((select id from m where position = 1))$$, 'Ask an admin%', 'after 15 minutes a volunteer cannot undo');
select throws_like($$select public.find_people('')$$, 'Only an admin%', 'volunteers cannot look people up');
reset role;
select tests.login('Root', 'aal2');
select lives_ok($$select public.undo_check_in((select id from m where position = 1))$$, 'an admin can undo');

-- Adding and editing teams
create temp table added as select public.admin_save_team(null, 'Walk-ins', 'BRIG26-A0H-PS03', tests.idea(), tests.crew('Walk', 3), 'Wani@Example.test', '9000000000') as id; grant select on added to authenticated;
select is((select status::text from public.teams where id = (select id from added)), 'confirmed', 'an admin adds a team, ready to go');
select is((select count(*)::int from public.team_members where team_id = (select id from added)), 3, 'even one of another size');
select throws_like($$select public.admin_save_team(null, 'Copy', 'BRIG26-A0H-PS03', tests.idea(), tests.crew('Walk'), 'copy@example.test')$$, 'Roll number%already%', 'nobody ends up in two teams');
select throws_like($$select public.admin_save_team(null, 'alpha ', 'BRIG26-A0H-PS03', tests.idea(), tests.crew('New'), 'copy@example.test')$$, 'That team name is taken%', 'names stay unique');
select throws_like($$select public.admin_save_team(null, 'Copy', 'BRIG26-A0H-PS03', tests.idea(), tests.crew('New'), 'nonsense')$$, 'Check the contact email%', 'a contact email is needed');
select public.admin_save_team(tests.team('Asha'), 'Alpha Two', 'BRIG26-A0H-PS04', tests.idea(), jsonb_set(tests.crew('Alpha'), '{1,roll_number}', '"cb.test.swap"'), 'asha@example.test', '9000000000');
select is((select name || ' ' || problem_code from public.teams where id = tests.team('Asha')), 'Alpha Two BRIG26-A0H-PS04', 'an admin edits a team, and its owner keeps it');
select is((select checked_in_at from public.team_members where team_id = tests.team('Asha') and position = 2), null, 'a swapped-in person is not checked in yet');
reset role;
select ok(exists (select 1 from public.audit_log where action = 'edit team' and details #>> '{before,name}' = 'Alpha'), 'the log keeps what it was before');

-- The contact person signs up later and gets the team
insert into auth.users (id, email) values (gen_random_uuid(), 'wani@example.test');
select tests.login('Wani'); select public.save_profile('Wani Test', '9000000000', true); select is(public.my_home() -> 'team', 'null'::jsonb, 'not before the email is confirmed'); reset role;
update auth.users set email_confirmed_at = now() where email = 'wani@example.test';
select tests.login('Wani'); select public.save_profile('Wani Test', '9000000000', true); select is(public.my_home() #>> '{team,name}', 'Walk-ins', 'the contact person gets the team'); reset role;
select tests.login('Bala'); select throws_like($$select public.admin_save_team(null, 'X', 'BRIG26-A0H-PS03', '', '[]', '')$$, 'Only an admin%', 'participants cannot use the admin tool'); reset role;

-- Roles and status
select tests.login('Root', 'aal2');
select throws_like($$select public.set_role(tests.id('Asha'), 'evaluator', true)$$, 'This person has a team%', 'a competitor cannot become an evaluator');
select is(public.find_people('asha@') #>> '{0,team}', 'Alpha Two', 'an admin finds people by email');
select is(jsonb_array_length(public.find_people('%')), 0, 'search signs are plain text');
select throws_like($$select public.set_team_status(tests.team('Asha'), 'cancelled', '')$$, 'Give a short reason%', 'cancelling needs a reason');
create temp table a as select tests.team('Asha') as id; grant select on a to authenticated;
select public.set_team_status((select id from a), 'cancelled', 'duplicate team');
reset role;
select tests.login('Vik'); select throws_like($$select public.check_in((select token from k))$$, 'This ticket is not valid%', 'a cancelled team''s ticket stops working'); reset role;
select tests.login('Asha'); select is(public.my_home() ->> 'cancelled', 'Alpha Two', 'the owner is told'); reset role;
select tests.login('Bala'); select public.save_team('Beta', 'BRIG26-A0H-PS01', tests.idea(), tests.crew('Alpha')); reset role;
select tests.login('Root', 'aal2'); select throws_like($$select public.set_team_status((select id from a), 'confirmed', 'sorry')$$, 'Roll number%', 'a team cannot come back once its people moved on'); reset role;
select is((select details ->> 'reason' from public.audit_log where action = 'set team status'), 'duplicate team', 'the reason is logged');
select * from finish();
rollback;

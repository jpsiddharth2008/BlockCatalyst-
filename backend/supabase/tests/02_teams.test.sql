begin;
\ir helpers.psql
select no_plan();
select tests.person('Asha'), tests.person('Bala'), tests.person('Chitra'), tests.person('Eva', 'evaluator'), tests.person('Root', 'admin');
insert into auth.users (id, email, email_confirmed_at) values (gen_random_uuid(), 'new@example.test', now());

-- Dates
select tests.login('Asha'); select throws_like($$select tests.register('Alpha')$$, 'Registration is not open%', 'closed until a date is set'); reset role;
update public.event_settings set registration_opens_at = now() + interval '1 second';
select tests.login('Asha'); select throws_like($$select tests.register('Alpha')$$, 'Registration is not open%', 'closed one second before opening'); reset role;
update public.event_settings set registration_opens_at = now() - interval '1 day', registration_closes_at = now() + interval '1 second';

-- Details
select tests.login('New');
select throws_like($$select tests.register('Alpha')$$, 'Fill in your details%', 'details come before a team');
select throws_like($$select public.save_profile('New Person', '9000000000', false)$$, '%privacy note%', 'consent is required');
select lives_ok($$select public.save_profile('New Person', '9000000000', true)$$, 'details save');
select is(public.my_home() #>> '{profile,full_name}', 'New Person', 'details come back');
reset role;
select tests.login('Eva'); select throws_like($$select tests.register('Judges')$$, 'Evaluators cannot%', 'evaluators cannot compete'); reset role;

-- Registering
select tests.login('Asha');
select throws_like(format('select public.save_team(%L, %L, tests.idea(), tests.crew(%L, %s))', 'Alpha', 'BRIG26-A0H-PS01', 'x', n), 'A team has exactly 4%', n || ' members is refused') from unnest(array[1, 3, 5]) n;
select throws_like($$select public.save_team('Alpha', null, tests.idea(), tests.crew('Alpha'))$$, 'Choose a problem%', 'a problem is required');
select throws_like($$select public.save_team('Alpha', 'NOPE', tests.idea(), tests.crew('Alpha'))$$, 'Choose a problem%', 'and must exist');
select throws_like($$select public.save_team('Alpha', 'BRIG26-A0H-PS01', 'Too short', tests.crew('Alpha'))$$, 'Write the idea abstract%', 'an abstract is required');
select throws_like(format('select public.save_team(%L, %L, tests.idea(), jsonb_set(tests.crew(%L), %L, %L))', 'Alpha', 'BRIG26-A0H-PS01', 'Alpha', '{2,' || f || '}', '""'), 'Member 3:%', 'every member needs a ' || f) from unnest(array['name', 'roll_number', 'department', 'year']) f;
select throws_like($$select public.save_team('Alpha', 'BRIG26-A0H-PS01', tests.idea(), jsonb_set(tests.crew('Alpha'), '{1,roll_number}', '" CB.TEST. ALPHA1 "'))$$, 'Roll number CB.TEST.ALPHA1 is already%', 'the same person twice is refused, however it is typed');
select is((select count(*)::int from public.teams), 0, 'nothing is left behind by a refused form');
select is(tests.register('Alpha'), 'confirmed', 'one second before closing still works');
select ok(public.my_home() ->> 'ticket' is not null, 'the ticket appears');
select is(public.my_home() #>> '{team,members,3,roll_number}', 'CB.TEST.ALPHA4', 'roll numbers are tidied');
reset role;
select is((select kind || ' ' || email from public.email_queue), 'team_confirmed asha@example.test', 'one email is queued');
select tests.login('Bala');
select throws_like($$select tests.register(' alpha ')$$, 'That team name is taken%', 'team names are unique');
select throws_like($$select public.save_team('Beta', 'BRIG26-A0H-PS01', tests.idea(), tests.crew('Alpha'))$$, 'Roll number%already%', 'nobody can be in two teams');
select is(public.my_home() -> 'team', 'null'::jsonb, 'others do not see the team');
reset role;

-- Changing
select tests.login('Asha');
select is(public.save_team('Alpha One', 'BRIG26-A0H-PS02', tests.idea(), tests.crew('Fresh')), 'confirmed', 'details can change while registration is open');
select is(public.my_home() #>> '{team,name}', 'Alpha One', 'it is still the same single team');
reset role;
select is((select count(*)::int from public.teams), 1, 'no second team is made');
select tests.login('Bala'); select lives_ok($$select public.save_team('Alpha', 'BRIG26-A0H-PS01', tests.idea(), tests.crew('Alpha'))$$, 'people and names that were let go can be used'); reset role;

-- A limit, for later
update public.event_settings set max_teams = 2;
select tests.login('Chitra'); select is(tests.register('Delta'), 'waitlisted', 'over the limit, a team waits'); select is(public.my_home() ->> 'ticket', null, 'without a ticket'); reset role;
create temp table d as select tests.team('Chitra') as id; grant select on d to authenticated;
select tests.login('Root', 'aal2'); select public.set_team_status((select id from d), 'confirmed', 'extra space'); reset role;
select tests.login('Chitra'); select ok(public.my_home() ->> 'ticket' is not null, 'an admin can let it in');
select public.withdraw_team(); select is(public.my_home() ->> 'cancelled', 'Delta', 'a team can withdraw'); reset role;

-- After closing
update public.event_settings set registration_closes_at = now(), max_teams = null;
select tests.login('Chitra'); select throws_like($$select tests.register('Late')$$, 'Registration is not open%', 'closed exactly at the deadline'); reset role;
select tests.login('Asha');
select throws_like($$select tests.register('Late')$$, 'Registration is closed%', 'and teams are locked');
select throws_like($$select public.withdraw_team()$$, 'Registration is closed%', 'withdrawing too');
reset role;
create temp table t as select tests.team('Asha') as id; grant select on t to authenticated;
select tests.login('Root', 'aal2'); select public.give_extra_time((select id from t), now() + interval '1 hour', 'approved swap'); reset role;
select tests.login('Asha'); select lives_ok($$select tests.register('Alpha One')$$, 'extra time opens that one team'); reset role;
select tests.login('Bala'); select throws_like($$select tests.register('Alpha')$$, 'Registration is closed%', 'and no other'); reset role;
select is((select count(*)::int from public.audit_log where action like '%deadline_exceptions' and actor = tests.id('Root')), 1, 'extra time is logged');

delete from auth.users where id = tests.id('Asha');
select is((select count(*)::int from public.teams where id = (select id from t) and leader_id is null), 1, 'a team outlives its contact person''s account');
select * from finish();
rollback;

begin;
\ir helpers.psql
select no_plan();
select tests.person('Asha'), tests.person('Bala'), tests.person('Root', 'admin');
update public.event_settings set registration_opens_at = now() - interval '1 day';

-- Names
select tests.login('Asha');
select throws_like($$select public.save_profile('12345', '9000000000', true)$$, 'use letters for the name%', 'a number is not a name');
select lives_ok($$select public.save_profile('R. Siva', '9000000000', true)$$, 'initials are fine');
select lives_ok($$select public.save_profile('அருண்', '9000000000', true)$$, 'and so is any script');
select throws_like($$select public.save_team('Alpha', 'BRIG26-A0H-PS01', tests.idea(), jsonb_set(tests.crew('Alpha'), '{1,name}', '"099"'))$$, 'Member 2: use letters for the name%', 'members need real names too');
select throws_like($$select public.save_team('Alpha', 'BRIG26-A0H-PS01', tests.idea(), jsonb_set(tests.crew('Alpha'), '{2,department}', '"??"'))$$, 'Member 3: use letters for the department%', 'and a real department');
select is(tests.register('Alpha'), 'confirmed', 'a good team still registers');

-- Correcting the phone
select lives_ok($$select public.save_profile('Asha Test', '9111111111', true)$$, 'details can be corrected later');
reset role;
select is((select contact_phone from public.teams), '9111111111', 'the team shows the new phone');

-- Undoing a withdrawal
select tests.login('Asha');
select throws_like($$select public.restore_team()$$, 'This team cannot%', 'nothing to bring back yet');
select public.withdraw_team();
select is(public.my_home() ->> 'can_restore', 'true', 'a withdrawn team can come back');
select is(public.restore_team(), 'confirmed', 'and does');
select ok(public.my_home() ->> 'ticket' is not null, 'with a ticket');
select is(jsonb_array_length(public.my_home() #> '{team,members}'), 4, 'and all its members');
select public.withdraw_team(); reset role;
select tests.login('Bala');
select throws_like($$select public.restore_team()$$, 'This team cannot%', 'nobody else can bring it back');
select is(public.save_team('Beta', 'BRIG26-A0H-PS01', tests.idea(), tests.crew('Alpha')), 'confirmed', 'its people can join another team'); reset role;
select tests.login('Asha'); select throws_like($$select public.restore_team()$$, 'Roll number%already%', 'then it cannot come back'); reset role;
select tests.login('Bala'); select public.withdraw_team(); select tests.register('Alpha'); reset role;
select tests.login('Asha'); select throws_like($$select public.restore_team()$$, 'Another team has taken%', 'nor once the name is taken'); reset role;
create temp table b as select tests.team('Bala') as id; grant select on b to authenticated;
select tests.login('Root', 'aal2'); select public.set_team_status((select id from b), 'cancelled', 'broke a rule'); reset role;
select tests.login('Bala'); select is(public.my_home() ->> 'can_restore', 'false', 'a team an admin cancelled stays cancelled');
select throws_like($$select public.restore_team()$$, 'This team cannot%', 'even when asked'); reset role;
update public.event_settings set registration_closes_at = now();
select tests.login('Asha'); select throws_like($$select public.restore_team()$$, 'This team cannot%', 'not after registration closes'); reset role;
select tests.visitor(); select throws_ok($$select public.restore_team()$$, '42501', null, 'visitors cannot call it'); reset role;
select * from finish();
rollback;

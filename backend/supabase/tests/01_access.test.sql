begin;
\ir helpers.psql
select no_plan();
select tests.person('Asha'), tests.person('Bala', 'College B'), tests.person('Eva', 'College E', 'evaluator'), tests.person('Vik', 'College V', 'volunteer'), tests.person('Root', 'College R', 'admin');
update public.event_settings set registration_opens_at = now() - interval '1 day', team_min = 1, team_max = 3, allow_mixed_colleges = true;
insert into public.rounds (name) values ('Round 1');
insert into public.criteria (round_id, name, max_score) select id, 'Idea', 10 from public.rounds;
insert into public.announcements (title, body, audience, published_at) values ('Pub', 'x', 'public', now()), ('Part', 'x', 'participants', now()), ('Eval', 'x', 'evaluators', now()), ('Draft', 'x', 'public', null);
select tests.login('Asha'); select public.create_team('Alpha'); select public.choose_problem('BRIG26-A0H-PS01'); select public.confirm_team(); reset role;
select tests.login('Bala'); select public.create_team('Beta'); reset role;
insert into public.submissions (team_id, round_id, title, summary) select tests.team('Asha'), id, 'Work', 'A long enough summary' from public.rounds;
insert into public.assignments (round_id, team_id, evaluator_id) select id, tests.team('Asha'), tests.id('Eva') from public.rounds;
insert into public.reviews (assignment_id, private_note) select id, 'secret' from public.assignments;
insert into public.scores select a.id, c.id, 5 from public.assignments a, public.criteria c;
insert into public.results (round_id, team_id, score, place) select id, tests.team('Asha'), 50, 1 from public.rounds;
insert into public.checkins (user_id) values (tests.id('Asha'));
insert into public.deadline_exceptions (team_id, until, reason) values (tests.team('Asha'), now(), 'test');

select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0, 'every table has row level security');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')), 0, 'visitors can call no function');
select is((select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.prosecdef
  and has_function_privilege('authenticated', p.oid, 'execute') and not exists (select 1 from pg_proc q join pg_namespace m on m.oid = q.pronamespace where m.nspname = 'public' and q.proname = p.proname)),
  'can_read_file,can_write_file,has_role,is_admin,my_team_id', 'no inner function is open by accident');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.prosecdef and not coalesce(p.proconfig::text like '%search_path%', false)), 0, 'trusted functions fix their search path');

-- What each person can read, table by table. -1 = refused.
create temp table seen (who text, tbl text, n int);
grant all on seen to anon, authenticated;
create temp table all_tables as select tablename::text as t from pg_tables where schemaname = 'public';
grant select on all_tables to anon, authenticated;
select tests.visitor(); insert into seen select 'visitor', t, tests.rows(format('select 1 from public.%I', t)) from all_tables; reset role;
select tests.login('Bala'); insert into seen select 'other', t, tests.rows(format('select 1 from public.%I', t)) from all_tables; reset role;
select tests.login('Asha'); insert into seen select 'member', t, tests.rows(format('select 1 from public.%I', t)) from all_tables; reset role;
select tests.login('Eva'); insert into seen select 'evaluator', t, tests.rows(format('select 1 from public.%I', t)) from all_tables; reset role;
select tests.login('Vik'); insert into seen select 'volunteer', t, tests.rows(format('select 1 from public.%I', t)) from all_tables; reset role;
select tests.login('Root'); insert into seen select 'admin no code', t, tests.rows(format('select 1 from public.%I', t)) from all_tables; reset role;
select tests.login('Root', 'aal2'); insert into seen select 'admin', t, tests.rows(format('select 1 from public.%I', t)) from all_tables; reset role;

select results_eq($$select tbl from seen where who = 'visitor' and n >= 0 order by 1$$,
  $$values ('announcements'), ('colleges'), ('criteria'), ('event_settings'), ('problems'), ('rounds'), ('site_content'), ('tracks')$$, 'visitors reach only the event details');
select is((select n from seen where who = 'visitor' and tbl = 'announcements'), 1, 'visitors see only published public announcements');
create temp table open_tables as select unnest(array['announcements','colleges','criteria','event_settings','problems','rounds','site_content','tracks']) as t;
select results_eq($$select tbl || ' ' || n from seen where who = 'other' and n > 0 and tbl not in (select t from open_tables) order by 1$$,
  $$values ('profiles 1'), ('team_members 1'), ('teams 1')$$, 'a participant sees only their own rows');
select results_eq($$select tbl || ' ' || n from seen where who = 'member' and n > 0 and tbl not in (select t from open_tables) order by 1$$,
  $$values ('checkins 1'), ('deadline_exceptions 1'), ('profiles 1'), ('submissions 1'), ('team_members 1'), ('teams 1'), ('tickets 1')$$, 'a member sees own team work but no scores or results');
select results_eq($$select tbl || ' ' || n from seen where who = 'evaluator' and n > 0 and tbl not in (select t from open_tables) order by 1$$,
  $$values ('assignments 1'), ('profiles 1'), ('reviews 1'), ('scores 1'), ('user_roles 1')$$, 'an evaluator sees no teams, names or tickets');
select results_eq($$select tbl || ' ' || n from seen where who = 'volunteer' and n > 0 and tbl not in (select t from open_tables) order by 1$$,
  $$values ('profiles 1'), ('user_roles 1')$$, 'a volunteer sees no lists of people');
select results_eq($$select tbl || ' ' || n from seen where who = 'admin no code' and n > 0 and tbl not in (select t from open_tables) order by 1$$,
  $$values ('profiles 1'), ('user_roles 1')$$, 'an admin without the authenticator code sees nothing extra');
select is((select count(*)::int from seen where who = 'admin' and n < 1), 0, 'an admin with the code reads every table');
select is((select n from seen where who = 'evaluator' and tbl = 'announcements'), 3, 'evaluators also get evaluator announcements');

-- Changing tables directly: nobody but an admin, and only event details.
create temp table changed (who text, tbl text, n int);
grant all on changed to anon, authenticated;
create temp table a_column as select table_name::text as t, min(column_name::text) as c from information_schema.columns where table_schema = 'public' and is_identity = 'NO' group by 1;
grant select on a_column to anon, authenticated;
select tests.visitor(); insert into changed select 'visitor', t, greatest(tests.rows(format('update public.%I set %I = %I', t, c, c)), tests.rows(format('delete from public.%I', t))) from a_column; reset role;
select tests.login('Asha'); insert into changed select 'member', t, greatest(tests.rows(format('update public.%I set %I = %I', t, c, c)), tests.rows(format('delete from public.%I', t))) from a_column; reset role;
select tests.login('Eva'); insert into changed select 'evaluator', t, greatest(tests.rows(format('update public.%I set %I = %I', t, c, c)), tests.rows(format('delete from public.%I', t))) from a_column; reset role;
select tests.login('Vik'); insert into changed select 'volunteer', t, greatest(tests.rows(format('update public.%I set %I = %I', t, c, c)), tests.rows(format('delete from public.%I', t))) from a_column; reset role;
select tests.login('Root'); insert into changed select 'admin no code', t, greatest(tests.rows(format('update public.%I set %I = %I', t, c, c)), tests.rows(format('delete from public.%I', t))) from a_column; reset role;
select is((select count(*)::int from changed where n > 0), 0, 'nobody without admin rights changes any table directly');
select is((select count(*)::int from all_tables where has_table_privilege('anon', 'public.' || t, 'insert, update, delete, truncate')), 0, 'visitors cannot add, change or empty any table');
select is((select count(*)::int from all_tables where has_table_privilege('authenticated', 'public.' || t, 'truncate')), 0, 'nobody can empty a table from the web');
select tests.login('Asha');
select throws_ok($$insert into public.user_roles (user_id, role) values (tests.id('Asha'), 'admin')$$, '42501', null, 'nobody can make themselves an admin');
select throws_ok($$insert into public.tracks (id, name, color) values (9, 'x', '#000000')$$, '42501', null, 'participants cannot add tracks');
select throws_ok($$select * from private.team_invites$$, '42501', null, 'invite codes cannot be listed');
select throws_like($$select public.set_role(tests.id('Asha'), 'admin', true)$$, 'Only an admin%', 'set_role refuses participants');
select throws_like($$select public.find_people('')$$, 'Only an admin%', 'find_people refuses participants');
select throws_like($$select public.publish_results(1)$$, 'Only an admin%', 'publish_results refuses participants');
select throws_like($$select public.check_in('x')$$, 'Only volunteers%', 'check_in refuses participants');
reset role;
select tests.login('Root'); select throws_like($$select public.set_role(tests.id('Asha'), 'admin', true)$$, 'Only an admin%', 'an admin needs the authenticator code'); reset role;
select tests.login('Root', 'aal2');
select lives_ok($$update public.event_settings set venue = 'Hall'$$, 'admins edit the event');
select lives_ok($$insert into public.tracks (id, name, color) values (7, 'New track', '#123456')$$, 'admins add tracks');
select throws_ok($$update public.rounds set results_published_at = now()$$, '42501', null, 'publishing cannot skip its checks');
select throws_ok($$update public.scores set score = 10$$, '42501', null, 'not even an admin edits scores directly');
select throws_ok($$delete from public.audit_log$$, '42501', null, 'the log cannot be erased from the web');
select ok((select count(*) >= 2 from public.audit_log where actor = tests.id('Root')), 'admin changes are logged with who did them');
select throws_like($$select public.set_role(tests.id('Root'), 'admin', false)$$, 'There must be at least one%', 'the last admin stays');
select public.set_role(tests.id('Eva'), 'evaluator', false);
reset role;
select tests.login('Eva'); select is(public.my_assignments(), '[]'::jsonb, 'a removed evaluator loses access at once'); reset role;
select * from finish();
rollback;

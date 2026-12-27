#!/usr/bin/env bash
# Two people doing the same thing at the same moment. Needs real parallel connections, so it is not a pgTAP file.
# Local database only. Adds fake people ending in @same.test, then removes them and restores the settings.
set -u
export MSYS_NO_PATHCONV=1
q() { docker exec -i -e PGPASSWORD=postgres supabase_db_blockcatalyst psql -h 127.0.0.1 -U postgres -d postgres -X -q -A -t 2>&1; }
as() { cat <<SQL
begin; select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = '$1@same.test'), 'role', 'authenticated')::text, true) \g /dev/null
set local role authenticated; $2; select pg_sleep(1) \g /dev/null
commit;
SQL
}
clean() { q <<<"delete from auth.users where email like '%@same.test'; delete from public.teams where name like 'Same %'; drop table if exists private.kept; "; }
restore() { q <<<"update public.event_settings s set (registration_opens_at, registration_closes_at, team_min, team_max, allow_mixed_colleges, max_teams) = (select registration_opens_at, registration_closes_at, team_min, team_max, allow_mixed_colleges, max_teams from private.kept);"; clean; }
bad=0; check() { if [ "$2" = "$3" ]; then echo "ok  $1"; else echo "NOT OK  $1: expected $3, got $2"; bad=1; fi; }

q <<<"create table private.kept as select * from public.event_settings;
update public.event_settings set registration_opens_at = now() - interval '1 day', registration_closes_at = null, team_min = 1, team_max = 2, allow_mixed_colleges = true, max_teams = null;
with u as (insert into auth.users (id, email) select gen_random_uuid(), n || '@same.test' from unnest(array['a','b','c','d']) n returning id)
insert into public.profiles (user_id, full_name, phone, college_other, course, study_year) select id, 'Same Test', '9000000000', 'College X', 'CSE', 1 from u;"
trap restore EXIT
as a "select public.create_team('Same A')" | q >/dev/null
code=$(q <<<"select code from private.team_invites i join public.teams t on t.id = i.team_id where t.name = 'Same A'")

(as b "select public.join_team('$code')" | q >/dev/null) & (as c "select public.join_team('$code')" | q >/dev/null) & wait
check "two people, one spot left: only one gets in" "$(q <<<"select count(*) from public.team_members m join public.teams t on t.id = m.team_id where t.name = 'Same A'")" 2

(as d "select public.create_team('Same D1')" | q >/dev/null) & (as d "select public.create_team('Same D2')" | q >/dev/null) & wait
check "one person, two teams at once: only one is made" "$(q <<<"select count(*) from public.teams where name like 'Same D%'")" 1

q <<<"update public.event_settings set max_teams = 1 + (select count(*) from public.teams where status = 'confirmed'); update public.teams set problem_code = 'BRIG26-A0H-PS01' where name like 'Same %';"
(as a "select public.confirm_team()" | q >/dev/null) & (as d "select public.confirm_team()" | q >/dev/null) & wait
check "one place left, two teams confirm: one confirmed, one waits" "$(q <<<"select string_agg(status::text, ',' order by status) from public.teams where name like 'Same %'")" "confirmed,waitlisted"
exit $bad

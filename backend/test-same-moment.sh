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
team() { echo "select public.save_team('$1', 'BRIG26-A0H-PS01', repeat('A made-up idea. ', 5), (select jsonb_agg(jsonb_build_object('name', 'Same Test', 'roll_number', 'SAME.$2' || i, 'department', 'CSE', 'year', 1)) from generate_series(1, 4) i))"; }
clean() { q <<<"delete from public.teams where name like 'Same %'; delete from auth.users where email like '%@same.test'; drop table if exists private.kept;"; }
restore() { q <<<"update public.event_settings s set (registration_opens_at, registration_closes_at, team_size, max_teams) = (select registration_opens_at, registration_closes_at, team_size, max_teams from private.kept);"; clean; }
bad=0; check() { if [ "$2" = "$3" ]; then echo "ok  $1"; else echo "NOT OK  $1: expected $3, got $2"; bad=1; fi; }

q <<<"create table private.kept as select * from public.event_settings;
update public.event_settings set registration_opens_at = now() - interval '1 day', registration_closes_at = null, team_size = 4, max_teams = null;
with u as (insert into auth.users (id, email, email_confirmed_at) select gen_random_uuid(), n || '@same.test', now() from unnest(array['a','b','c','d','e']) n returning id)
insert into public.profiles (user_id, full_name, phone) select id, 'Same Test', '9000000000' from u;"
trap restore EXIT

(as a "$(team 'Same A' X)" | q >/dev/null) & (as b "$(team 'Same B' X)" | q >/dev/null) & wait
check "two teams with the same people: only one gets in" "$(q <<<"select count(*) from public.teams where name in ('Same A', 'Same B')")" 1

(as c "$(team 'Same C1' C)" | q >/dev/null) & (as c "$(team 'Same C2' D)" | q >/dev/null) & wait
check "one person registers twice at once: only one team is made" "$(q <<<"select count(*) from public.teams where name like 'Same C%'")" 1

q <<<"update public.event_settings set max_teams = 1 + (select count(*) from public.teams where status = 'confirmed');"
(as d "$(team 'Same D' E)" | q >/dev/null) & (as e "$(team 'Same E' F)" | q >/dev/null) & wait
check "one place left, two teams register: one confirmed, one waits" "$(q <<<"select string_agg(status::text, ',' order by status) from public.teams where name in ('Same D', 'Same E')")" "confirmed,waitlisted"
exit $bad

#!/usr/bin/env bash
# Runs every test file in supabase/tests inside the local database. Each one undoes what it did.
set -u
cd "$(dirname "$0")"; export MSYS_NO_PATHCONV=1
db=supabase_db_blockcatalyst; bad=0
if [ "$(docker exec "$db" psql -U postgres -At -c 'select count(*) from auth.users')" != 0 ]; then
  echo "The tests need an empty test database. Run: npm run reset"; exit 1
fi
docker exec "$db" rm -rf /tmp/bc-tests; docker cp supabase/tests "$db":/tmp/bc-tests >/dev/null
for f in supabase/tests/*.test.sql; do
  out=$(docker exec -e PGPASSWORD=postgres "$db" psql -h 127.0.0.1 -U postgres -d postgres -X -q -A -t -v ON_ERROR_STOP=1 -f "/tmp/bc-tests/$(basename "$f")" 2>&1); code=$?
  ok=$(grep -c '^ok ' <<<"$out"); fail=$(grep -c '^not ok ' <<<"$out")
  echo "$(basename "$f"): $ok passed, $fail failed$([ $code -ne 0 ] && echo ', STOPPED EARLY')"
  if [ "$fail" -ne 0 ] || [ $code -ne 0 ]; then bad=1; grep -vE '^(ok |$)' <<<"$out" | tail -40; fi
done
exit $bad

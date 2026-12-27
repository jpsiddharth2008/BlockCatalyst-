// Makes someone who has signed up an admin, in the test backend on this computer.
// Usage: node make-admin.js name@example.test
const { spawnSync } = require('child_process');
const email = process.argv[2];
if (!email) { console.log('Usage: node make-admin.js name@example.test'); process.exit(1); }
const sql = `with u as (select id from auth.users where lower(email) = lower(:'email')), a as (insert into public.user_roles (user_id, role) select id, 'admin' from u on conflict do nothing)
select case when exists (select 1 from u) then 'Done. Log in and set up the authenticator code.' else 'Nobody has signed up with that email.' end;`;
const r = spawnSync('docker', ['exec', '-i', 'supabase_db_blockcatalyst', 'psql', '-U', 'postgres', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-v', 'email=' + email], { input: sql, encoding: 'utf8' });
console.log((r.stdout || '').trim() || r.stderr || 'Docker is not running.');
process.exit(r.status ?? 1);

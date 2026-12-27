# BlockCatalyst backend

Accounts, teams, submissions, evaluation and results, on Supabase. Everything here runs on your own computer with made-up data. Nothing is online yet.

## Try it
You need Docker Desktop running, Node.js, and Python for the website.

    cd backend
    npm install
    npm run start        first time: downloads a few GB

In a second terminal:

    cd site-train
    python -m http.server 5184

Open http://localhost:5184/register.html. Use exactly that address: on any other, the site stays a preview and sends nothing.
Emails are never sent. Read them, and click their links, at http://127.0.0.1:54324. Any made-up address ending in `@example.test` works.

| Command | What it does |
|---|---|
| `npm run start` / `npm run stop` | Start or stop the test backend. Stopping keeps the data |
| `npm run reset` | Empty the test database and rebuild it from the files here |
| `bash test-rules.sh` | Check every rule (Git Bash). Needs an empty database |
| `bash test-same-moment.sh` | Check two people doing the same thing at once |
| `bash test-mail-link.sh asha@example.test` | Print the link from someone's newest email |

## What is where
| File in `supabase/` | Holds |
|---|---|
| `migrations/..100_tables.sql` | What is stored |
| `migrations/..200_access.sql` | Who can read and change it |
| `migrations/..300_teams.sql` | Details, teams, invite codes, tickets |
| `migrations/..400_evaluation.sql` | Submissions, PDFs, evaluators, scores, results |
| `migrations/..500_event_day.sql` | Check-in, roles, admin tools |
| `migrations/..600_tracks.sql` | The 6 tracks and 20 problems |
| `seed.sql` | Made-up settings for your computer only: registration open, teams of 2 to 4 |

Once the real project is online, never edit an old migration. Add a new numbered file instead.

## Rules of the house
- Pages never decide who may do what. The database does.
- Functions in `private` do the work and check the rules. The web can only call their short versions in `public`.
- A new table needs row level security, a policy, and a line in `tests/01_access.test.sql`.
- The secret key never goes in the website, in Git or in chat. The publishable key is fine.

## The first admin
Nobody can become an admin from the website. After they sign up, run this once in the Supabase SQL editor:

    insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = 'their email';

After that, admins give roles with `set_role`. Admins must also log in with an authenticator app; its setup page comes with the admin pages.

## Not built yet
- Sending the emails in `email_queue` (team confirmed, results out). It needs the email service to be chosen.
- Admin, evaluator, volunteer and submission pages.
- Google sign-in and CAPTCHA. Both need keys from the real project.
- The full list of colleges. Only Amrita is in; anyone else types their college name.

## Before going live
1. Ask the college whether student data may be stored outside its servers, and in which country. The plan is Supabase in Mumbai.
2. Set the event dates, team size and mixed-college rule in `event_settings`. Registration stays closed until they are filled in.
3. Connect the email service, raise its hourly limit, and turn on CAPTCHA.
4. Have the college check the privacy note in `register.html`, and fill in the contact and deletion date.
5. Move to a plan with daily backups, export the data before each deadline, and copy the PDFs separately: database backups leave them out.

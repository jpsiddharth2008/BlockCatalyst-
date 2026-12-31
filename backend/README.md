# BlockCatalyst backend

Accounts, teams, submissions, evaluation and results, on Supabase. Everything here runs on your own computer with made-up data. Nothing is online yet.

## Try it
You need Docker Desktop running, Node.js, and Python for the website.

    cd backend
    npm install
    npm run start        first time: downloads a few GB

In a second terminal:

    cd site-train-v2
    python -m http.server 5185

Open http://localhost:5185/register.html. Use exactly that address: on any other, the site stays a preview and sends nothing.
For the earlier version, do the same in `site-train` with port 5184.
Emails are never sent. Read them, and click their links, at http://127.0.0.1:54324. Any made-up address ending in `@example.test` works.

| Command | What it does |
|---|---|
| `npm run start` / `npm run stop` | Start or stop the test backend. Stopping keeps the data |
| `npm run reset` | Empty the test database and rebuild it from the files here |
| `bash test-rules.sh` | Check every rule (Git Bash). It undoes its own changes |
| `bash test-same-moment.sh` | Check two people doing the same thing at once |
| `node make-admin.js name@example.test` | Make someone who signed up an admin |
| `bash test-mail-link.sh asha@example.test` | Print the link from someone's newest email |

## What is where
| File in `supabase/` | Holds |
|---|---|
| `migrations/..100_tables.sql` | What is stored |
| `migrations/..200_access.sql` | Who can read and change it |
| `migrations/..300_teams.sql` | Contact details, teams of 4, tickets |
| `migrations/..400_evaluation.sql` | Submissions, PDFs, evaluators, scores, results |
| `migrations/..500_event_day.sql` | Check-in, roles, admin tools |
| `migrations/..600_tracks.sql` | The 6 tracks and 20 problems |
| `migrations/..700_role_pages.sql` | What the admin, evaluator and project pages read |
| `migrations/20261228000100_corrections.sql` | Names need letters, undo a withdrawal, one phone number everywhere |
| `migrations/20261231000100_desk.sql` | Find a team without its ticket, undo a check-in, tell a judge that a review was reopened |
| `seed.sql` | For your computer only: opens registration |

Once the real project is online, never edit an old migration. Add a new numbered file instead.

## Rules of the house
- Pages never decide who may do what. The database does.
- Functions in `private` do the work and check the rules. The web can only call their short versions in `public`.
- A new table needs row level security, a policy, and a line in `tests/01_access.test.sql`.
- The secret key never goes in the website, in Git or in chat. The publishable key is fine.

## The first admin
Nobody can become an admin from the website. After they sign up, run this once in the Supabase SQL editor:

    insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = 'their email';

On your own computer, `make-admin.js` does the same. The next time they log in, the site shows a code to scan with an authenticator app. After that, admins give roles on the People page.

## How teams work
- One contact person signs up and registers all 4 members. The members need no accounts.
- A roll number can be in only one team.
- Admins can add and edit teams. If an admin adds one, it goes to whoever signs up with its contact email.
- One ticket covers the team. Volunteers scan it, or type the 8 characters under the code, then tick each member who has arrived. Browsers allow the camera only on the https site, or at `localhost`.
- Evaluators see a team number, not names. Everyone is from Amrita, so evaluators step aside themselves when they know a team.

## Not built yet
- Sending the emails in `email_queue` (team confirmed, results out). It needs the email service to be chosen.
- Google sign-in and CAPTCHA. Both need keys from the real project.

## Before going live
1. Ask the college whether student data may be stored outside its servers, and in which country. The plan is Supabase in Mumbai.
2. Set the registration dates on the admin Event details page. Registration stays closed until then. Add the round and its criteria on the Evaluation page.
3. Connect the email service, raise its hourly limit, and turn on CAPTCHA.
4. Have the college check the privacy note in `register.html`, and fill in the contact and deletion date.
5. Move to a plan with daily backups, export the data before each deadline, and copy the PDFs separately: database backups leave them out.

# Put BlockCatalyst online

This puts a **demo** online: made-up people only, no real student data yet. It takes four parts, in this order. Menu names were checked in the official guides on 31 December 2026; the links are at the end.

| What | Where it lives |
|---|---|
| The pages people see | Vercel, from the folder `site-train-v2` |
| Logins, teams, scores | Supabase |
| The code | GitHub: branch `dev` for trying changes, branch `production` for the site people see |

The GitHub project is public, so everything in it can be read by anyone. **Never put these in a file here, in a chat or in a screenshot:** the database password, the secret key (`sb_secret_...` or `service_role`), or any login.

## Part A. Supabase
1. Go to https://supabase.com/dashboard and sign in. Create a **New project** on the **Free** plan.
   - Region: **South Asia (Mumbai)**. It cannot be changed later.
   - Database password: let it make one, and keep it in your password manager.
   - Leave the Data API on. You do not need to connect GitHub here.
2. When the project is ready, note the **project ref**: the 20 letters in the address bar after `/project/`.
3. Open PowerShell and send the tables and rules to it:

       cd D:\UID\blockcatalyst-website\backend
       npm install
       npx supabase login
       npx supabase link --project-ref YOUR-PROJECT-REF
       npx supabase db push --remote --dry-run
       npx supabase db push --remote

   `login` opens the browser. If you are asked for the database password, paste it there. The dry run should list 9 files and changes nothing. The last command asks before it starts: answer `y`.
   **`--remote` matters.** Without it, the command works on your own computer instead of the online project.
   If PowerShell says that running scripts is disabled, type `npm.cmd` and `npx.cmd` instead of `npm` and `npx`.
4. Check it: open **SQL Editor**, run the line below, and expect 6 and 20.

       select (select count(*) from public.tracks) as tracks, (select count(*) from public.problems) as problems;

5. Open registration for the demo. In the SQL Editor, run:

       update public.event_settings set registration_opens_at = '2000-01-01 00:00+05:30', registration_closes_at = null;

   The year 2000 means "no real date yet", so the site says "Test site" and shows no made-up date. If the editor warns that this changes every row, that is fine: there is only one. For the real event, set the true dates on the admin Event details page.
6. In **Authentication**, open the **Email** sign-in provider. Set the minimum password length to **8**, as the site expects, and leave email confirmation on.

Do **not** run these on the online project: `supabase db reset --linked` or `--remote` (erases everything), `supabase db push --include-seed`, `supabase config push` (replaces the online settings with the ones for your computer).

## Part B. Vercel
1. Go to https://vercel.com and sign in **with the GitHub account that owns this project**. Choose the free **Hobby** plan.
2. Choose **New Project**. When GitHub asks what Vercel may see, choose **Only select repositories** and pick `BlockCatalyst-`. Then choose **Import**.
3. Set these before pressing Deploy:

   | Setting | Value |
   |---|---|
   | Framework Preset | Other |
   | Root Directory | `site-train-v2` |
   | Build Command | empty |
   | Output Directory | empty |

   **Never choose `site-train`, and never leave Root Directory empty.** The old version must not go online.
   If `site-train-v2` is not in the list, it is because Vercel is looking at the branch `main`, which does not have that folder. In that case turn on **Override** for Build Command and type `exit 1`, so that this first try stops on purpose. Step 5 puts the right folder in.
4. Press **Deploy**. This first try uses `main`, so **expect it to fail**. Nothing is wrong; go to the project's **Settings**.
5. **Settings > Build and Deployment > Root Directory**: it must say `site-train-v2`. Save. If you typed `exit 1` as the Build Command, turn that Override on with an empty box.
6. **Settings > Environments > Production > Branch Tracking**: change `main` to `production`. Save.
7. **Settings > Domains**: note the site's address, such as `https://something.vercel.app`. This is the one to share.

## Part C. Connect the two
1. In Supabase, open **Connect** at the top of the project, or **Settings > API Keys**. Copy the **Project URL** and the **publishable** key (`sb_publishable_...`). These two are meant to be public.
2. Get the `dev` branch:

       cd D:\UID\blockcatalyst-website
       git switch dev
       git pull

3. Open `site-train-v2\config.js` and paste both between the quotes of `ONLINE`, near the top. Save.
4. Send it to GitHub:

       python stamp.py
       git add site-train-v2
       git commit -m "Connect the online login service"
       git push

   If a window asks you to sign in to GitHub, choose the browser and use the account that owns the project.
5. On GitHub, open a **pull request** with base `production` and compare `dev`, then **Merge**. Vercel puts it online in about a minute; watch it under **Deployments**.
6. In Supabase, open **Authentication > URL Configuration**:
   - **Site URL**: your address from Part B step 7.
   - **Redirect URLs**: add your address followed by `/**`, for example `https://something.vercel.app/**`.
   - Add the fixed address of `dev` too, also with `/**`. It looks like `https://PROJECT-git-dev-YOURNAME.vercel.app`; copy it from the `dev` deployment in Vercel.

## Part D. First check
Use a private browser window, on the address you will share.
1. The home page opens, with all logos and the train.
2. **Register** says "Test site: registration is open here for trying it out". If it says registration is not open, look at Part A step 5 and Part C step 3.
3. A wrong email and password on the login page gives "That email and password do not match". This proves that the site reaches Supabase. "We could not reach the server" means the Project URL is wrong or the project is paused.
4. `/site-train/index.html`, `/backend/README.md` and `/demo/START-HERE.html` after your address must all say **404**.
5. Once the demo accounts exist, log in as a student, judge, volunteer and admin, each on its own login page, and try the check-in camera on a phone.

**Demo accounts** are added after this by a separate script. Their passwords are never kept in this project. An admin also needs an authenticator app on a phone: the site shows a code to scan at the first login. Supabase has this switched on by default.

## Daily work
1. `git switch dev`, then `git pull`.
2. Change something, look at it on your computer, run `python stamp.py`.
3. `git add` the files you changed, `git commit -m "What you changed"`, `git push`.
4. Open the `dev` preview address in Vercel and look at it there.
5. When it is good, open a pull request from `dev` into `production` and merge it. That updates the real site.

If a bad change gets through: on the project's overview in Vercel, choose **Instant Rollback** to return to the version before it. After that, new changes do not go live by themselves until you choose **Manage** in the same place and confirm the newest good version.
If the database needs a change, add a new numbered file in `backend/supabase/migrations`, test it, then repeat Part A step 3. Never edit an old one.
`dev` and the real site share one Supabase project, so what you type in a preview is saved for real.

## Good to know
- **Emails.** Supabase's own email service sends only to members of your Supabase team, and only 2 an hour. So visitors cannot finish signing up or reset a password yet. That is why the demo uses ready-made accounts. An email service must be connected before the real event.
- **Sleeping.** A free Supabase project pauses after about 7 days with little use. Open the dashboard and choose **Resume project**. Check it the day before you show the site to anyone.
- **Previews ask for a Vercel login.** Only you can open the `dev` address. Send people the `production` address, which is open to all.
- **Search engines** are asked to stay away by `noindex` in `site-train-v2/vercel.json`. Remove that line when the real site opens.
- **Who makes the commits.** On Hobby, commits must come from the GitHub account that owns the Vercel project. Vercel says collaboration is free for public projects, but Hobby does not support it for private ones. So if you make this project private, teammates' commits will not deploy. Some users report blocks from "Co-authored-by" lines in commits; Vercel's guides do not mention it. If a deployment is blocked for that reason, make a new commit yourself without such a line.
- **Before real students use it,** do the lists "Before going live" in `backend/README.md` and "Before publishing" in `CLAUDE.md`.

## Guides used
- Supabase: [regions](https://supabase.com/docs/guides/platform/regions), [sending migrations](https://supabase.com/docs/guides/deployment/database-migrations), [db push](https://supabase.com/docs/reference/cli/supabase-db-push), [API keys](https://supabase.com/docs/guides/api/api-keys), [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [passwords](https://supabase.com/docs/guides/auth/password-security), [email limits](https://supabase.com/docs/guides/auth/auth-smtp), [authenticator codes](https://supabase.com/docs/guides/auth/auth-mfa/totp), [pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [prices](https://supabase.com/pricing)
- Vercel: [Git and branches](https://vercel.com/docs/git), [GitHub access](https://vercel.com/docs/git/vercel-for-github), [build settings](https://vercel.com/docs/builds/configure-a-build), [vercel.json](https://vercel.com/docs/project-configuration/vercel-json), [addresses](https://vercel.com/docs/deployments/generated-urls), [preview protection](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication), [Hobby plan](https://vercel.com/docs/plans/hobby), [who can deploy](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)

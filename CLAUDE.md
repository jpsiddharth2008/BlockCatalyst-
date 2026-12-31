# BlockCatalyst hackathon website

Organised by the Blockchain Research Interest Group (RIG). Hosted by Amrita Vishwa Vidyapeetham.
Use the `themed-event-site` skill.

## Status (26 Dec 2026)
`site-train-v2/` is the main site and the one that will be used for the hackathon (the user chose it on 30 Dec 2026). `site-train/` is the earlier version, kept untouched as a backup: do not change or delete it. Notes below that say `site-train/` describe the shared design and now apply to `site-train-v2/`, except where "Main version" says otherwise. The hexagon design is kept as a separate design in `D:\UID\blockcatalyst-rig\`; the user wants the two in different folders, so never put it in here. The user had the earlier sites (`site/` to `site-v6/`) and `designs/` removed. Not deployed yet.
From those earlier rounds, the team found heavily animated versions too busy: keep motion calm, and do not brand every section as RIG (RIG is a host; there are other sponsors).

## Train site (25 Dec 2026)
`site-train/` is the direction the user chose and approved: journey page, rail yard for tracks, ticket-shaped register and login. BlockCatalyst must stay one word on one line, with no boxed label above it. Six tracks and 20 problem statements are in its `config.js`; two tracks are still to come. Accounts work on this computer only, through `backend/` (see its README); nothing is online. Register is five steps (email, you, team, idea, check) in the same ticket design; a team is registered only from the last one.
The user keeps the sunset look. Three dusk heroes were tried and rejected (25 Dec 2026); do not go back to a dusk version unless asked. `site-train/` is the only train version kept: on 26 Dec 2026 the user had the others removed (dusk heroes, `designs/train/`, `chain-express/`).
26 Dec 2026, the user's design for the sunset hero: 7 blocks coupled from the start, normal scrolling down moves the train left, blocks never shrink, the engine leaves the screen, then the train comes round and stops at a station before the telegram. Touching a block opens a cargo card with key landing-page details (`home.js`, `config.js`). Unknown details stay "To be announced". There is no replay button and no hint telling visitors to touch the flask (the user wants it discovered); touching it starts the reaction (flask boils over, links light up one by one, blocks jolt). `BlockCatalyst-website.zip` is a shareable copy of `site-train/` from 26 Dec 2026. Fonts are stored in `assets/fonts/`.

## Decided by the user (27 Dec 2026)
- 12 Feb 2027 4 pm to 13 Feb 2027 4 pm, 24 hours, in person, AB3 first floor.
- UG and PG students of Amrita, Coimbatore only. Teams of 4. Problem statement and idea abstract are required.
- Wording: "Thematic Hackathon in Collaboration with IIC", as plain text under the title.
- All six logos (Amrita far left, B-RIG, TIFAC, IIC, CybeReach, WiCyS) at the top and bottom of the home page. Top: slim navy menu bar, then see-through logos straight on the sky with generous space around them, no box, then BlockCatalyst. A "presents" line was tried and rejected as awkward; do not bring it back unless asked. The whole train must fit on a 1280x800 screen. The hexagon logo also goes on the register and B-RIG pages.
- Use the logo files the user supplied; do not ask to download others. The college has approved the logos.
- Footer: white strip of logos (Amrita, B-RIG, TIFAC, IIC, CybeReach, WiCyS), links, copyright. About links to Amrita, CybeReach, WiCyS and B-RIG.
- `site-train/menu.js` is the one main menu for every public page, and `forms.js` the one place for form messages and button texts; change them there only. The site says "judge"; the database keeps the word evaluator.
- 29 Dec 2026: the site has two sides. Public pages for everyone, and a personal "My team" page (`team.html`) students land on after login. Login is remembered on every page. Home stays open to logged-in people, with a changed menu and button. The ticket page holds only the ticket.
- 29 Dec 2026: the user asked for a separate login page for each role: `login.html` (students), `judge-login.html`, `volunteer-login.html`, `admin-login.html`. An account on the wrong page is not logged in and gets a link to its own page.
- 30 Dec 2026: pointing at a carriage with a mouse opens its card until the mouse leaves; a click, tap or key keeps it open. `demo/carriages.html` is a draft where each card is an opened wagon with its facts shown as things inside. The user has not chosen between them yet; `make.py` makes the draft from the real home page plus `carriages.css` and `carriages.js`.
- Admin, evaluator, check-in and project pages are built and connected to the test backend.
- `demo/` holds sample copies of the admin, judge, check-in, My team, ticket and results pages with made-up data and no login, for showing people. Never upload it with the site; the real pages keep their login. After changing anything in `site-train/`, run `python stamp.py`: it updates the `?v=` codes on style and script links (browsers otherwise mix old saved files with new pages) and remakes the demo pages.
- Branches (user's decision, 31 Dec 2026): `main` is production and goes live by itself, `dev` is development. Work on `dev`; it reaches `main` by a pull request.
- Going online (31 Dec 2026): `DEPLOY.md` has the steps. Vercel serves `site-train-v2/` from the `main` branch and shows `dev` as a preview; the hosted Supabase values go in `ONLINE` in `site-train-v2/config.js`.

## Main version (30 Dec 2026)
`site-train-v2/` is a full copy of `site-train/` made easier to use after an independent review, and the user then chose it as the main site. Main: http://localhost:5185, earlier: http://localhost:5184. Same backend and logins. `demo/` sample pages come from the main one; only the `carriages.html` draft uses the earlier one.
What differs, all approved by the user: one pass of the train, which stops with "Your block" at the station (no second lap); on phones (700 px and under) the train is swiped sideways and the page is not held; the menu stays on screen, with Register as a red button (or the person's own main page once logged in) and folds by itself when its links do not fit (`fit()` in `menu.js`); `CONFIG.registration()` in `config.js` is the one place that says whether registration is not open, open or closed, from the dates admins set; Register shows what to have ready until it opens; contact comes from Event details through `facts.js`; team members fold on phones; judges, volunteers and admins sign up at `register.html?staff=judge` (or volunteer, admin) without team questions.

31 Dec 2026, from an independent review of the staff pages (the user said "Fix them all"):
- Check-in: one box takes a ticket code, team name or number, member name or roll number (`find_team`, `check_in_team`). Volunteers can undo their own check-ins for 15 minutes, admins any.
- Judging: every tap is saved as a draft by itself (`quietly()` in `score.js`), so there is no "Save draft" button. "Next team to score" follows a submitted score. A reopened review says so until it is submitted again.
- Admin: Results shows each reason (Tied, Judges N apart, N reviews missing). Overview buttons jump to the right part (`look.part`). Leaving with unsaved changes asks first.
- Forms with `method="post"` belong to `office.js`. If one is sent before that file has loaded, `menu.js` holds it until `MENU.ready()`; without this the browser put the password in the address bar. `site-train/` still has that fault, so it must not go online as it is.

## Not decided yet (use placeholders, never invent)
Test settings must never show on the site as if they were real (27 Dec 2026: made-up registration dates did, and the user objected).
Registration dates, prizes, rounds and scoring criteria, rules, contact, date the data is deleted, the description of each problem (admins add it on Event details; the text comes from the organisers). The B-RIG page text is written from the college website and needs the club's check.

## Before publishing
- Tell the college that check-in volunteers can search confirmed teams by name and see names and roll numbers.
- Have the college check the privacy note, and the club check the B-RIG page text.

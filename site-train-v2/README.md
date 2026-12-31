# BlockCatalyst train site

Plain HTML, CSS and JavaScript. No build step.

## Edit
`config.js` holds the date, venue, team size, timeline, prizes, sponsors, tracks and problem statements.
To add track 7 or 8, give its entry a `name` and fill `problems`; its train appears by itself.
The four timeline stage names are suggestions, not confirmed.

### The 7 blocks on the train
- Labels: the `blocks` list in `config.js`, front to back.
- Details: the fields at the top of `config.js` (`format`, `eligibility`, `entryFee`, `judging`, `contact` and so on). `null` shows "To be announced".
- The last block's date comes from the timeline entry marked `closes: true`. Prizes come from `prizes`.
- Which detail sits in which block, and the colours: `BLOCKS` in `home.js`.
- Laptops: scrolling moves the train once past, and it stops at the station. Phones: the train is swiped. Reduced motion: the blocks stand still. All three are in `measure()` in `home.js`.
- The short codes are worked out from the text, so editing one block changes its code and every code after it. They illustrate a chain and secure nothing.

### Registration dates
`registrationOpens` and `registrationCloses` in `config.js`, or Event details on the admin page. `CONFIG.registration()` turns them into one sentence for the home page, the FAQ, About and the Register page, which shows its form only while registration is open.

## Preview
    python -m http.server 8000
Then open http://localhost:8000 from this folder.

## Pages
- `index.html` the journey: hero with the 7-block train, telegram, rail yard, timeline, prizes, venue, sponsors, FAQ
- `register.html`, `login.html`, `reset.html`, `ticket.html` the ticket office

- `login.html` is for students; `judge-login.html`, `volunteer-login.html` and `admin-login.html` for the others. They are the same page with other words and another `data-for`, so change all four together. The last three link to `register.html?staff=...`, a short sign-up without a team
- `about.html`, `b-rig.html` who is behind it
- `team.html` a student's own page after logging in: next step, journey, ticket, problem, team, notices. Which next step shows is decided in `whereNow` in `team.js`
- `submit.html` a team's project and results
- `admin.html`, `score.html`, `checkin.html` for admins, evaluators and check-in volunteers

`live.js` replaces the details in `config.js` with what admins saved. If the server can't be reached, `config.js` is used.
Admin, evaluator, check-in and project pages share `staff.js` and `staff.css`. Put text that people typed inside the `h` template there, which makes it safe.
The `-clear.png` logos have no background and are for the top of the home page; the footer uses the originals.
The footer is repeated in `index.html`, `about.html` and `b-rig.html`: change all three.

## Accounts
`menu.js` shows the visitor menu, or the person's own pages once they are logged in. It reads two notes in the browser: `bc-login` (the login) and `bc-who` (which pages they have). They only decide what is shown; the database checks every request.
A button marked `data-mine` leads visitors to registration and logged-in people to their own page. `data-visitor` hides something from logged-in people.
`account.js` is the only file that talks to the login service, and `office.js` runs the register, login, reset and ticket pages.
- At `http://localhost:5185` the pages use the test backend. See `../backend/README.md`.
- Everywhere else they use the project address and **publishable** key in `ONLINE`, at the top of `config.js`. Never the secret key. While those are empty, the site is a preview: the pages work but send nothing.
- `vercel.json` holds the settings for Vercel. It also asks search engines to stay away (`noindex`); take that line out when the real site opens. See `../DEPLOY.md`.

## Before going live
- Confirm the problem statement codes and that they can be public.
- The privacy note in `register.html`: have the college check it, and fill in the contact and deletion date.

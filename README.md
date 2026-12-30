# BlockCatalyst

The website for the BlockCatalyst blockchain hackathon, organised by the Blockchain Research Interest Group (RIG) and hosted by Amrita Vishwa Vidyapeetham.

| Folder | What it holds |
|---|---|
| `site-train/` | The website. Plain HTML, CSS and JavaScript, no build step |
| `site-train-v2/` | The new version of the website, easier to use, with the same look. Change it here; `site-train/` stays as it is until the team picks one |
| `backend/` | Accounts, teams, submissions and evaluation, on Supabase. Runs on your own computer for now |
| `demo/` | Sample admin, judge, check-in and results pages with made-up data. Double-click `START-HERE.html` to open. Not part of the live site |
| `references/` | Design notes |
| `CLAUDE.md` | Design decisions already made. Read it before changing the look |

## Run it
    cd site-train
    python -m http.server 8000
Then open http://localhost:8000. Dates, prizes, tracks and other details are in `site-train/config.js` until the backend is online, then on the admin pages; see `site-train/README.md`.

After changing any file in `site-train/` or `site-train-v2/`, run `python stamp.py` before saving your work. Without it, visitors can get your new page with their browser's old styles.

## Work on it together
1. Get the latest: `git pull`
2. Make a branch: `git switch -c your-change`
3. Save your work: `git add .` then `git commit -m "What you changed"`
4. Upload it: `git push -u origin your-change`
5. Open a pull request on GitHub and ask a teammate to look at it.

## Rules
- Never commit passwords, secret keys or student data. `config.js` is public once the site is online.
- Don't invent dates, prizes, sponsors or venues. Leave them as `null` and the site says "To be announced".

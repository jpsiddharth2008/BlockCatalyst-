// The admin pages. One view per menu item; each reads fresh data, draws itself, and its buttons call DO below.
// Nothing here decides what is allowed: the database refuses anyone who is not an admin with an authenticator code.
const NAMES = { overview: 'Overview', teams: 'Teams', people: 'People', event: 'Event details', evaluation: 'Evaluation', results: 'Results', announcements: 'Announcements' };
const STATUS = { confirmed: ['Confirmed', 'good'], waitlisted: ['Waiting list', 'wait'], cancelled: ['Cancelled', 'stop'] };
const tag = s => h`<span class="tag ${STATUS[s][1]}">${STATUS[s][0]}</span>`;
const look = { q: '', status: '', who: '', show: 'all', round: null };   // searches and choices, kept while moving around
let seen = {};                                                           // the data the current view was drawn from

/* date boxes work in this device's time; the database stores the exact moment */
const toBox = iso => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const fromBox = v => v ? new Date(v).toISOString() : null;
const dateBox = (label, name, iso) => h`<label>${label}<input type="datetime-local" name="${name}" value="${toBox(iso)}"></label>`;
const box = (label, name, value, more = '') => h`<label>${label}<input name="${name}" value="${value ?? ''}" ${new Html(more)}></label>`;
const pick = (label, name, options, value) => h`<label>${label}<select name="${name}">${options.map(([v, t]) => h`<option value="${v}"${String(v) === String(value ?? '') ? new Html(' selected') : ''}>${t}</option>`)}</select></label>`;
const problemList = (value, empty) => h`${empty ? h`<option value="">Choose one</option>` : ''}${seen.tracks.map(t => h`<optgroup label="${t.id}. ${t.name}">${seen.problems.filter(p => p.track_id === t.id && (p.is_active || p.code === value)).map(p => h`<option value="${p.code}"${p.code === value ? new Html(' selected') : ''}>${p.code.split('-').pop()}: ${p.title}</option>`)}</optgroup>`)}`;

const VIEW = {
  /* ---------- overview ---------- */
  async overview() {
    const d = await ACCOUNT.call('admin_overview'), s = d.stages, early = s.submissions === 'next';
    const words = { done: 'Finished', now: 'Open now', next: 'Not started' };
    const stages = [['Registration', s.registration], ['Submissions', s.submissions], ['Evaluation', s.evaluation], ['Results', s.results, s.results === 'done' && 'Published']];
    const counts = early ? [['Teams confirmed', d.confirmed], ['People in those teams', d.people], ['Teams waiting', d.waitlisted], ['People checked in', d.checked_in, d.people]]
      : [['Teams confirmed', d.confirmed], ['People checked in', d.checked_in, d.people], ['Projects submitted', d.submitted, d.confirmed], ['Reviews finished', d.reviews_done, d.reviews]];
    const signal = ({ code, n }) => ({
      no_opening_date: ['stop', 'Registration has no opening date', 'Nobody can register until you set one.', 'Set a date', 'event'],
      waitlisted: ['', `${count(n, 'team')} on the waiting list`, 'Confirm them if there is space.', 'See teams', 'teams', () => { look.status = 'waitlisted'; }],
      no_closing_date: ['stop', 'Registration has no closing date', 'It stays open until you set one.', 'Set a date', 'event'],
      no_round: ['', 'There is no judging round yet', 'Teams need one to submit their work.', 'Add a round', 'evaluation'],
      no_criteria: ['', 'The scoring criteria are missing', 'Add them before evaluation starts.', 'Add criteria', 'evaluation', null, 'criteria'],
      teams_short: ['stop', `${count(n, 'team needs', 'teams need')} another judge`, `Each team should have ${d.evaluators_per_team}.`, 'Assign', 'evaluation', null, 'pairs'],
      evaluators_not_started: ['', `${count(n, 'judge has', 'judges have')} not started`, 'They have teams waiting to be scored.', 'See who', 'evaluation', null, 'judges'],
      scores_apart: ['', `${count(n, 'team has', 'teams have')} scores far apart`, `Their judges differ by more than ${plain(d.disagreement_points)} points.`, 'Compare', 'results', () => { look.apart = true; }, 'ranked'],
      reviews_done: ['', 'Every review is in', 'You can calculate the results.', 'Go to results', 'results'],
      no_team: ['', `${count(n, 'person', 'people')} signed up without a team`, 'They started, but did not finish registering.', 'See who', 'people', () => { look.show = 'no_team'; }]
    })[code];
    seen.signals = d.signals.map(signal).filter(Boolean);
    const most = Math.max(1, ...d.tracks.map(t => t.confirmed));
    return h`<h1 tabindex="-1">Overview</h1>
      <ol class="stages" aria-label="Where the event is">${stages.map(([name, now, word]) => h`<li class="${now === 'next' ? '' : now}"><b>${name}</b> <span>${word || words[now]}</span></li>`)}</ol>
      <dl class="counts">${counts.map(([t, n, of]) => h`<div><dt>${t}</dt><dd>${n}${of != null ? h` <small>of ${of}</small>` : ''}</dd></div>`)}</dl>
      <div class="two"><div>
        <section class="sheet"><h2>Needs attention</h2>${seen.signals.length ? h`<ul class="signals">${seen.signals.map(([c, t, more, go], i) => h`<li class="${c}"><span class="lamp" aria-hidden="true"></span><div><b>${t}</b><span class="quiet">${more}</span></div><button class="plain" type="button" data-signal="${i}">${go}</button></li>`)}</ul>` : h`<p>All clear.</p>`}</section>
        <section class="sheet gap"><h2>Recent changes</h2>${d.log.length ? h`<ul class="log">${d.log.map(l => h`<li><span>${l.who} ${didWhat(l)}</span><time class="quiet">${when(l.at)}</time></li>`)}</ul>` : h`<p>Nothing has been changed yet.</p>`}</section></div>
        <section class="sheet"><h2>Teams by track</h2><table class="tracks"><thead><tr><th scope="col">Track</th><th scope="col" class="n">Confirmed</th>${early ? '' : h`<th scope="col" class="n">Submitted</th>`}</tr></thead><tbody>
          ${d.tracks.map(t => h`<tr><th scope="row"><span class="chip" style="background:${t.color}"></span>${t.name}<span class="bar" style="width:${t.confirmed / most * 100}%"></span></th><td class="n">${t.confirmed}</td>${early ? '' : h`<td class="n">${t.submitted}</td>`}</tr>`)}</tbody></table></section>
      </div>`;
  },

  /* ---------- teams ---------- */
  async teams() {
    const [teams, tracks, problems, rounds, [set]] = await Promise.all([ACCOUNT.call('admin_teams'), ACCOUNT.list('tracks'), ACCOUNT.list('problems', 'sort'), ACCOUNT.list('rounds', 'sort'), ACCOUNT.list('event_settings')]);
    Object.assign(seen, { teams, tracks, problems, rounds, size: set.team_size });
    return h`<h1 tabindex="-1">Teams</h1>
      <div class="tools"><label>Search by team, person, roll number or email<input id="q" type="search" value="${look.q}"></label>
        ${pick('Status', 'status', [['', 'All'], ...Object.entries(STATUS).map(([k, [t]]) => [k, t])], look.status)}</div>
      <div class="end lists"><b>Lists</b><button class="plain" type="button" data-list="teams">Download teams</button><button class="plain" type="button" data-list="members">Download members</button><button class="plain" type="button" data-list="print">Print the check-in list</button></div>
      <details class="sheet" id="add"><summary><b>Add a team</b></summary>${teamForm()}</details>
      <p class="gap"><b id="tally"></b></p><div class="rows" id="list"></div>`;
  },

  /* ---------- people ---------- */
  async people() {
    return h`<h1 tabindex="-1">People</h1>
      <p>Everyone with an account. To bring in a judge, a check-in volunteer or another admin, ask them to sign up first, then give them the role here.</p>
      <div class="tools"><label>Search by name, email or team<input id="who" type="search" value="${look.who}"></label>
        ${pick('Show', 'show', [['all', 'Everyone'], ['staff', 'People with a role'], ['no_team', 'Signed up without a team']], look.show)}</div>
      <p><b id="tally"></b></p><div class="rows people" id="list"></div>`;
  },

  /* ---------- event details ---------- */
  async event() {
    const [[s], [{ content: c }], tracks, problems] = await Promise.all([ACCOUNT.list('event_settings'), ACCOUNT.list('site_content'), ACCOUNT.list('tracks'), ACCOUNT.list('problems', 'sort')]);
    Object.assign(seen, { tracks, problems });
    const text = [['format', 'Format', CONFIG.format], ['duration', 'Length', CONFIG.duration], ['eligibility', 'Who can join', CONFIG.eligibility], ['entryFee', 'Entry fee'], ['submit', 'What to submit'], ['judging', 'What judges look for'], ['judges', 'Judges'],
      ['certificates', 'Certificates'], ['foodAndStay', 'Food and stay'], ['mentors', 'Mentors'], ['contact', 'Contact for questions'], ['winners', 'Winners announced on'], ['prize1', '1st prize'], ['prize2', '2nd prize'], ['prize3', '3rd prize']];
    return h`<h1 tabindex="-1">Event details</h1>
      <form class="sheet gap" id="f-event" data-do="saveEvent"><h2>Dates, place and teams</h2><p class="quiet">Times are in this device’s time zone.</p>
        <div class="fields">${dateBox('Hackathon starts', 'starts_at', s.starts_at)}${dateBox('Hackathon ends', 'ends_at', s.ends_at)}${box('Venue', 'venue', s.venue, 'maxlength="120"')}
          ${dateBox('Registration opens', 'registration_opens_at', s.registration_opens_at)}${dateBox('Registration closes', 'registration_closes_at', s.registration_closes_at)}
          ${box('Members in a team', 'team_size', s.team_size, 'type="number" min="1" max="10" required')}${box('Most teams allowed. Empty means no limit', 'max_teams', s.max_teams, 'type="number" min="1"')}</div>
        <p class="end"><button class="ticket-btn">Save</button></p></form>
      <form class="sheet gap" id="f-text" data-do="saveText"><h2>Details on the train</h2><p class="quiet">These show on the home page. Anything left empty says “To be announced”.</p>
        <div class="fields">${text.map(([k, t, now]) => box(t, k, c[k] ?? now, 'maxlength="200"'))}${box('Link to the rules', 'rulesUrl', c.rulesUrl, 'type="url" pattern="https://.*" placeholder="https://"')}</div>
        <p class="end"><button class="ticket-btn">Save</button></p></form>
      <section class="sheet gap"><h2>Tracks and problem statements</h2>
        ${tracks.map(t => h`<details id="t${t.id}"><summary class="tick"><span class="chip" style="background:${t.color}"></span><b>${t.id}. ${t.name}${t.is_active ? '' : ' (hidden)'}</b></summary>
          <form data-do="saveTrack" id="f-t${t.id}" data-id="${t.id}"><div class="fields">${box('Track name', 'name', t.name, 'required maxlength="120"')}<label>Colour<input type="color" name="color" value="${t.color}"></label>
            <label class="tick"><input type="checkbox" name="is_active"${t.is_active ? new Html(' checked') : ''}> Show on the site</label><button class="plain">Save track</button></div></form>
          ${problems.filter(p => p.track_id === t.id).map(p => h`<form class="fields" data-do="saveProblem" id="f-${p.code}" data-code="${p.code}">${box(p.code, 'title', p.title, 'required maxlength="200"')}<label class="all">Description, 2 or 3 lines: the problem, and what a good answer looks like<textarea name="description" maxlength="1000">${p.description}</textarea></label><label class="tick"><input type="checkbox" name="is_active"${p.is_active ? new Html(' checked') : ''}> Show on the site</label><button class="plain">Save</button></form>`)}
          <form class="fields" data-do="addProblem" id="f-new${t.id}" data-track="${t.id}">${box('New problem code', 'code', '', 'required maxlength="30" placeholder="BRIG26-A0H-PS21"')}${box('Title', 'title', '', 'required maxlength="200"')}<button class="plain">Add problem</button></form></details>`)}
        <form class="fields" data-do="addTrack" id="f-track">${box('New track name', 'name', '', 'required maxlength="120"')}<label>Colour<input type="color" name="color" value="#8fc3cf"></label><button class="plain">Add track</button></form></section>`;
  },

  /* ---------- evaluation ---------- */
  async evaluation() {
    const [round, [s]] = [await chooseRound(), await ACCOUNT.list('event_settings')];
    const add = h`<form class="sheet gap" id="f-round" data-do="addRound"><h2>Add a round</h2><div class="fields">${box('Name', 'name', '', 'required maxlength="60" placeholder="Final round"')}<button class="plain">Add round</button></div></form>`;
    if (!round) return h`<h1 tabindex="-1">Evaluation</h1><p>A round is one set of submissions and scores. Most hackathons need one.</p>${add}`;
    const [criteria, b] = await Promise.all([ACCOUNT.list('criteria', 'sort', { round_id: round.id }), ACCOUNT.call('evaluation_board', { p_round: round.id })]);
    seen.board = b;
    const total = criteria.reduce((n, c) => n + Number(c.weight), 0), closed = round.submissions_close_at && new Date(round.submissions_close_at) <= new Date();
    return h`<h1 tabindex="-1">Evaluation</h1>${roundPicker()}
      <form class="sheet gap" id="f-dates" data-do="saveRound"><h2>${round.name}</h2>
        <div class="fields">${box('Name', 'name', round.name, 'required maxlength="60"')}${dateBox('Submissions open', 'submissions_open_at', round.submissions_open_at)}${dateBox('Submissions close', 'submissions_close_at', round.submissions_close_at)}
          <label class="all">Guide for teams. Ask them to leave names out of their report, video and code<textarea name="guide" maxlength="2000">${round.guide}</textarea></label></div>
        <p class="end"><button class="ticket-btn">Save</button></p></form>
      <section class="sheet gap" id="criteria"><h2 tabindex="-1">Scoring criteria</h2>
        ${b.scoring_started ? h`<p>Scoring has started, so these are locked.</p><table class="tidy"><tbody>${criteria.map(c => h`<tr><td><b>${c.name}</b><br>${c.description}</td><td>0 to ${plain(c.max_score)}</td><td>${Math.round(c.weight / total * 100)}% of the score</td></tr>`)}</tbody></table>`
          : h`<p class="quiet">Weight is how much a part counts compared with the others.</p>${criteria.map(c => h`<form class="fields" id="f-c${c.id}" data-do="saveCriterion" data-id="${c.id}">${criterionBoxes(c)}<p class="end"><button class="plain">Save</button><button class="plain" type="button" data-do="removeCriterion" data-id="${c.id}" data-sure="Tap again to remove">Remove</button><span class="quiet">${Math.round(c.weight / total * 100)}%</span></p></form>`)}
          <form class="fields" id="f-newc" data-do="addCriterion">${criterionBoxes({ max_score: 10, weight: 1 })}<p class="end"><button class="plain">Add</button></p></form>`}</section>
      <section class="sheet gap" id="judges"><h2 tabindex="-1">Judges</h2>
        <form class="fields" id="f-rules" data-do="saveRules">${box('Judges for each team', 'evaluators_per_team', s.evaluators_per_team, 'type="number" min="1" max="10" required')}${box('Flag a team when scores differ by more than', 'disagreement_points', plain(s.disagreement_points), 'type="number" min="1" max="100" required')}<button class="plain">Save</button></form>
        ${b.evaluators.length ? h`<table class="tidy"><thead><tr><th scope="col">Judge</th><th scope="col">Submitted</th></tr></thead><tbody>${b.evaluators.map(e => h`<tr><td>${e.name}</td><td>${e.done} of ${e.teams}${e.teams && !e.done ? h` <span class="tag wait">None submitted</span>` : ''}</td></tr>`)}</tbody></table>` : h`<p class="gap">There are no judges yet. Give people the role on the <a href="#people">People</a> page.</p>`}</section>
      <section class="sheet gap" id="pairs"><div class="heading"><h2 tabindex="-1">Who scores which team</h2>${closed ? h`<button class="ticket-btn" type="button" data-do="assignAll">Assign automatically</button>` : ''}</div>
        ${closed ? '' : h`<p>You can assign judges once submissions close.</p>`}
        ${b.teams.length ? h`<div class="scroll"><table class="tidy"><thead><tr><th scope="col">Team</th><th scope="col">Judges</th></tr></thead><tbody>${b.teams.map(t => h`<tr><td><b>Team ${t.number}</b><br>${t.name}</td><td>
          ${t.reviews.map(r => h`<p class="tick">${r.evaluator}: ${r.conflict_reason ? `stepped aside (${r.conflict_reason})` : r.submitted_at ? `submitted, ${plain(r.total)} of 100` : r.started ? 'draft' : 'not started'}
            ${r.submitted_at ? h`<button class="plain" type="button" data-do="reopen" data-id="${r.assignment_id}" data-sure="Tap again to reopen">Reopen</button>` : r.conflict_reason ? '' : h`<button class="plain" type="button" data-do="unassign" data-id="${r.assignment_id}" data-sure="Tap again to remove">Remove</button>`}</p>`)}
          ${closed ? h`<form class="tick" id="f-a${t.number}" data-do="assignOne" data-id="${t.id}"><select name="evaluator" required aria-label="Judge for team ${t.number}"><option value="">Add a judge</option>${b.evaluators.map(e => h`<option value="${e.user_id}">${e.name}</option>`)}</select><button class="plain">Add</button></form>` : ''}</td></tr>`)}</tbody></table></div>` : h`<p>No team has submitted yet.</p>`}
        ${b.not_submitted.length ? h`<details class="gap" id="late"><summary><b>${count(b.not_submitted.length, 'team has', 'teams have')} not submitted</b></summary><p>${b.not_submitted.map(t => `${t.name} (Team ${t.number})`).join(', ')}</p></details>` : ''}</section>
      ${add}`;
  },

  /* ---------- results ---------- */
  async results() {
    const round = await chooseRound();
    if (!round) return h`<h1 tabindex="-1">Results</h1><p>There is no round yet. Add one on the <a href="#evaluation">Evaluation</a> page.</p>`;
    const [b, [set]] = await Promise.all([ACCOUNT.call('evaluation_board', { p_round: round.id }), ACCOUNT.list('event_settings')]), out = Boolean(round.results_published_at);
    const ranked = [...b.teams].sort((x, y) => (x.place ?? 1e9) - (y.place ?? 1e9) || x.number - y.number), last = b.teams.map(t => t.calculated_at).filter(Boolean).sort()[0];
    Object.assign(seen, { ranked, round });
    const tied = t => t.place && b.teams.some(o => o !== t && o.place === t.place), left = b.teams.flatMap(t => t.reviews).filter(r => !r.conflict_reason && !r.submitted_at).length;
    const apart = t => t.reviews.filter(r => r.total != null).length > 1 && t.spread > set.disagreement_points;
    const short = t => { const own = t.reviews.filter(r => !r.conflict_reason), n = Math.max(own.length, set.evaluators_per_team) - own.filter(r => r.submitted_at).length; return n > 0 && `${count(n, 'review')} missing`; };
    const why = t => [tied(t) && ['stop', 'Tied'], apart(t) && ['stop', `Judges ${plain(t.spread)} apart`], short(t) && ['wait', short(t)]].filter(Boolean);
    const wide = look.apart; look.apart = false;
    return h`<h1 tabindex="-1">Results</h1>${roundPicker()}
      <section class="sheet gap"><h2>${out ? 'Published' : last ? 'Check, then publish' : 'Not calculated yet'}</h2>
        <p>${out ? `Teams have been able to see their own result since ${when(round.results_published_at)}.` : last ? `Calculated ${when(last)}. Teams see nothing until you publish.` : 'This averages the submitted scores of each team.'}${left && !out ? ` ${count(left, 'review is', 'reviews are')} not finished.` : ''}</p>
        <div class="end">${out ? h`<button class="plain" type="button" data-do="unpublish" data-sure="Tap again to take back">Take the results back</button>`
          : h`<button class="${last ? 'plain' : 'ticket-btn'}" type="button" data-do="calculate" data-sure="${last ? 'Places set by hand will be replaced. Go on?' : ''}">${last ? 'Calculate again' : 'Calculate results'}</button>
            ${last ? h`<button class="ticket-btn" type="button" data-do="publish" data-sure="Tap again to publish">Publish results</button>${left ? h`<label class="tick"><input type="checkbox" id="anyway"> Publish without the missing reviews</label>` : ''}` : ''}`}</div></section>
      ${last ? h`<div class="end lists"><button class="plain" type="button" data-list="results">Download results</button></div>` : ''}
      ${ranked.length ? h`<div class="rows gap" id="ranked"><h2 class="hush" tabindex="-1">Teams in order</h2>${ranked.map(t => h`<details id="r${t.number}"${wide && apart(t) ? new Html(' open') : ''}><summary><b>${t.place ?? '–'}</b><span><b>${t.name}</b><br>Team ${t.number}</span><span>${t.score == null ? 'No score yet' : `${plain(t.score)} of 100`}${t.award ? `, ${t.award}` : ''}</span><span class="why">${why(t).map(([c, x]) => h`<span class="tag ${c}">${x}</span>`)}</span></summary>
        <div class="inside">${apart(t) ? h`<p><b>Its judges are ${plain(t.spread)} points apart.</b> You can ask one to look again: reopen their score on the <a href="#evaluation">Evaluation</a> page.</p>` : ''}
          ${t.reviews.filter(r => !r.conflict_reason).map(r => h`<h3>${r.evaluator}: ${r.total == null ? 'not finished' : `${plain(r.total)} of 100`}</h3>${r.comment ? h`<p class="wording">For the team: ${r.comment}</p>` : ''}${r.note ? h`<p class="wording">Private note: ${r.note}</p>` : ''}`)}
          ${last && !out ? h`<form class="fields" id="f-p${t.number}" data-do="setPlace" data-id="${t.id}">${box('Place', 'place', t.place, 'type="number" min="1"')}${box('Award, if any', 'award', t.award, 'maxlength="80"')}<button class="plain">Save place</button></form>` : ''}</div></details>`)}</div>` : h`<p class="gap">No team has submitted yet.</p>`}`;
  },

  /* ---------- announcements ---------- */
  async announcements() {
    const list = (await ACCOUNT.list('announcements')).reverse();
    const boxes = (a = {}) => h`<div class="fields">${box('Title', 'title', a.title, 'required minlength="2" maxlength="120"')}${pick('For', 'audience', [['participants', 'Teams'], ['evaluators', 'Judges']], a.audience)}<label class="all">Message<textarea name="body" required maxlength="4000">${a.body}</textarea></label></div>`;
    return h`<h1 tabindex="-1">Announcements</h1><p>Teams see these on their ticket page, and judges above their list of teams. They are not emailed.</p>
      <form class="sheet gap" id="f-say" data-do="addNews"><h2>Write one</h2>${boxes()}<p class="end"><button class="ticket-btn" name="how" value="publish">Publish</button><button class="plain" name="how" value="draft">Save as draft</button></p></form>
      ${list.length ? h`<div class="rows people gap">${list.map(a => h`<details id="n${a.id}"><summary><b>${a.title}</b><span>${a.audience === 'evaluators' ? 'Judges' : 'Teams'}</span><span class="tag ${a.published_at ? 'good' : 'wait'}">${a.published_at ? 'Published' : 'Draft'}</span></summary>
        <div class="inside"><form id="f-n${a.id}" data-do="saveNews" data-id="${a.id}">${boxes(a)}<p class="end"><button class="plain" name="how" value="keep">Save</button><button class="plain" name="how" value="${a.published_at ? 'draft' : 'publish'}">${a.published_at ? 'Unpublish' : 'Publish'}</button><button class="plain" type="button" data-do="removeNews" data-id="${a.id}" data-sure="Tap again to delete">Delete</button></p></form></div></details>`)}</div>` : ''}`;
  }
};

/* ---------- pieces of the views ---------- */
const criterionBoxes = c => h`${box('Name', 'name', c.name, 'required maxlength="80"')}${box('What to look for', 'description', c.description, 'maxlength="200"')}${box('Highest score', 'max_score', plain(c.max_score), 'type="number" min="1" max="100" required')}${box('Weight', 'weight', plain(c.weight), 'type="number" min="0.1" step="0.1" required')}`;

function teamForm(t) {
  const people = t?.members || [], rows = Math.max(people.length, seen.size);
  return h`<form id="f-team${t ? t.number : ''}" data-do="saveTeam" data-id="${t ? t.id : ''}">
    <div class="fields">${box('Team name', 'name', t?.name, 'required minlength="2" maxlength="40"')}${box('Contact email', 'email', t?.contact_email, 'type="email" required')}${box('Contact phone', 'phone', t?.contact_phone, 'type="tel" pattern="\\+?[0-9 \\-]{8,18}" title="Digits only"')}
      <label class="all">Problem statement<select name="problem" required>${problemList(t?.problem_code, !t)}</select></label>
      <label class="all">Idea abstract, 50 characters or more<textarea name="abstract" required minlength="50" maxlength="3000" rows="5">${t?.abstract}</textarea></label></div>
    ${Array.from({ length: rows }, (_, i) => { const m = people[i] || {}; return h`<div class="mate">${box(`Member ${i + 1}`, `name${i}`, m.name, 'maxlength="100"')}${box('Roll number', `roll${i}`, m.roll_number, 'maxlength="30"')}${box('Department', `dept${i}`, m.department, 'maxlength="100"')}${pick('Year', `year${i}`, [['', '–'], ...[1, 2, 3, 4, 5, 6].map(y => [y, y])], m.year)}</div>`; })}
    <p class="quiet gap">${t ? 'A new contact email hands the team to that person.' : 'The contact person signs up with this email to see the ticket and submit work.'} Leave a row empty if the team is smaller.</p>
    <p class="end"><button class="ticket-btn">${t ? 'Save team' : 'Add team'}</button></p></form>`;
}

function teamRow(t) {
  return h`<details id="team${t.number}" data-team="${t.number}"><summary><b>${t.number}</b><b>${t.name}</b><span>${t.problem}</span>${tag(t.status)}</summary></details>`;
}
/* the inside of a row is drawn when it is opened, so a long list stays quick */
function teamInside(t) {
  return h`<div class="inside"><p>${t.contact_email}${t.contact_phone ? `, ${t.contact_phone}` : ''}. ${t.has_account ? 'Has an account.' : 'No account linked to it yet.'} Registered ${when(t.created_at)}.</p>
    <div class="scroll"><table class="tidy"><tbody>${t.members.map(m => h`<tr><td><b>${m.name}</b></td><td>${m.roll_number}</td><td>${m.department}, year ${m.year}</td><td>${m.checked_in_at ? h`Checked in ${when(m.checked_in_at)} <button class="plain" type="button" data-do="undoCheckIn" data-id="${m.id}" data-sure="Tap again to undo">Undo</button>` : 'Not checked in'}</td></tr>`)}</tbody></table></div>
    <h3>Idea</h3><p class="wording">${t.abstract}</p>
    ${t.work.map(w => h`<h3>${w.round}: ${w.title}</h3><p class="wording">${w.summary}</p><p class="end">${w.file_path ? h`<button class="plain" type="button" data-file="${w.file_path}">Open the PDF</button>` : ''}${w.repo_url ? h`<a class="plain" href="${w.repo_url}" target="_blank" rel="noopener noreferrer">Code</a>` : ''}${w.video_url ? h`<a class="plain" href="${w.video_url}" target="_blank" rel="noopener noreferrer">Video</a>` : ''}</p>`)}
    ${t.extra.map(x => h`<p>Extra time for ${x.round || 'changing the team'} until ${when(x.until)}: ${x.reason}</p>`)}
    <details id="edit${t.number}"><summary class="act">Edit this team</summary>${teamForm(t)}</details>
    <details id="status${t.number}"><summary class="act">Change its status</summary><form class="fields" id="f-st${t.number}" data-do="setStatus" data-id="${t.id}">${pick('New status', 'status', Object.entries(STATUS).filter(([k]) => k !== t.status).map(([k, [x]]) => [k, x]))}${box('Reason, for the record', 'reason', '', 'required minlength="3" maxlength="200"')}<button class="plain">Change status</button></form></details>
    <details id="time${t.number}"><summary class="act">Give extra time</summary><form class="fields" id="f-x${t.number}" data-do="extraTime" data-id="${t.id}">${pick('For', 'round', [['', 'Changing the team'], ...seen.rounds.map(r => [r.id, `Submitting: ${r.name}`])])}${dateBox('Until', 'until')}${box('Reason, for the record', 'reason', '', 'required minlength="3" maxlength="200"')}<button class="plain">Give extra time</button></form></details></div>`;
}
function listTeams() {
  const q = look.q.trim().toLowerCase();
  const found = seen.teams.filter(t => (!look.status || t.status === look.status) && (!q || [t.number, t.name, t.contact_email, t.problem_code, ...t.members.flatMap(m => [m.name, m.roll_number])].join(' ').toLowerCase().includes(q)));
  $('tally').textContent = count(found.length, 'team');
  const held = [...$('list').children].filter(row => unsaved(row).length);   // a half-edited team stays, whatever is searched
  $('list').innerHTML = h`${found.map(teamRow)}`;
  held.reverse().forEach(row => { const now = $(row.id); if (now) now.replaceWith(row); else $('list').prepend(row); });
}

const ROLES = [['admin', 'an admin'], ['evaluator', 'a judge'], ['volunteer', 'a volunteer']], TITLE = { admin: 'Admin', evaluator: 'Judge', volunteer: 'Volunteer' };
async function listPeople() {
  const asked = look.who + look.show, people = await ACCOUNT.call('find_people', { p_search: look.who, p_show: look.show });
  if (asked !== look.who + look.show || !$('tally')) return;   // the search has moved on
  $('tally').textContent = people.length === 100 ? 'The first 100 people. Search to narrow it down.' : count(people.length, 'person', 'people');
  $('list').innerHTML = h`${people.map((p, i) => h`<details id="p${p.user_id}"><summary><b>${p.full_name || 'No name yet'}</b><span>${p.email}</span><span>${p.roles.map(r => h`<span class="tag good">${TITLE[r]}</span> `)}</span></summary>
    <div class="inside"><p>${p.confirmed ? '' : 'Has not confirmed their email. '}${p.phone ? `Phone ${p.phone}. ` : ''}${p.team ? `Contact person for ${p.team} (Team ${p.team_number}).` : 'No team.'}</p>
      <p class="end">${ROLES.map(([r, a]) => h`<button class="plain" type="button" data-do="setRole" data-id="${p.user_id}" data-role="${r}" data-on="${p.roles.includes(r) ? '' : '1'}" data-sure="Tap again to ${p.roles.includes(r) ? 'remove' : 'confirm'}">${p.roles.includes(r) ? `Remove as ${TITLE[r].toLowerCase()}` : `Make ${a}`}</button>`)}</p></div></details>`)}`;
}

async function chooseRound() {
  seen.rounds = await ACCOUNT.list('rounds', 'sort');
  const r = seen.rounds.find(x => x.id === look.round) || seen.rounds.find(x => !x.results_published_at) || seen.rounds.at(-1);
  look.round = r?.id ?? null; return r;
}
const roundPicker = () => seen.rounds.length > 1 ? h`<div class="tools">${pick('Round', 'round', seen.rounds.map(r => [r.id, r.name]), look.round)}</div>` : '';

/* the record of changes, in words */
function didWhat({ action, details: d, team, person }) {
  const t = team ? `Team ${team}` : 'a team', x = d.after || d.before || {};
  const role = r => r === 'volunteer' ? 'a volunteer' : r === 'admin' ? 'an admin' : 'a judge';
  return ({
    'add team': `added ${t}`, 'edit team': `edited ${t}`, 'withdraw team': `withdrew ${t}`, 'set team status': `changed ${t} to ${(STATUS[d.to] || [''])[0].toLowerCase()}`,
    'insert deadline_exceptions': `gave ${t} extra time`, 'undo check-in': `undid a check-in in ${t}`,
    'insert user_roles': `made ${person || 'someone'} ${role(x.role)}`, 'delete user_roles': `removed ${person || 'someone'} as ${role(x.role)}`,
    'update event_settings': 'changed the event settings', 'update site_content': 'changed the details on the train',
    'assign evaluators': 'assigned judges', 'assign evaluator': `gave ${t} a judge`, 'unassign evaluator': `took a judge off ${t}`, 'reopen review': 'reopened a review',
    'calculate results': 'calculated the results', 'set place': `set a place for ${t}`, 'publish results': 'published the results', 'take back results': 'took the results back'
  })[action] || (() => {
    const [verb, table = ''] = action.split(' '), thing = { tracks: 'a track', problems: 'a problem statement', rounds: 'a round', criteria: 'a scoring criterion', announcements: 'an announcement' }[table];
    return thing ? `${{ insert: 'added', update: 'changed', delete: 'removed' }[verb]} ${thing}` : action;
  })();
}

/* ---------- what the buttons and forms do. Each returns the message to show. ---------- */
const number = v => v === '' || v == null ? null : Number(v);
const words = v => v?.trim() || null;
const dark = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .299 + g * .587 + b * .114 > 140; };   // needs dark lettering
const criterion = d => ({ name: d.name.trim(), description: words(d.description), max_score: Number(d.max_score), weight: Number(d.weight) });
const DO = {
  async saveTeam(d, el) {
    const members = Object.keys(d).filter(k => /^name\d+$/.test(k)).map(k => k.slice(4)).map(i => ({ name: d['name' + i].trim(), roll_number: d['roll' + i].trim(), department: d['dept' + i].trim(), year: d['year' + i] })).filter(m => m.name || m.roll_number || m.department || m.year);
    await ACCOUNT.call('admin_save_team', { p_team: el.dataset.id || null, p_name: d.name, p_problem: d.problem, p_abstract: d.abstract, p_members: members, p_email: d.email, p_phone: d.phone });
    return el.dataset.id ? 'Team saved.' : 'Team added.';
  },
  async setStatus(d, el) { await ACCOUNT.call('set_team_status', { p_team: el.dataset.id, p_status: d.status, p_reason: d.reason }); return 'Status changed.'; },
  async extraTime(d, el) { await ACCOUNT.call('give_extra_time', { p_team: el.dataset.id, p_until: fromBox(d.until), p_reason: d.reason, p_round: number(d.round) }); return 'Extra time given.'; },
  async undoCheckIn(d, el) { await ACCOUNT.call('undo_check_in', { p_member: el.dataset.id }); return 'Check-in undone.'; },
  async setRole(d, el) { await ACCOUNT.call('set_role', { p_user: el.dataset.id, p_role: el.dataset.role, p_on: Boolean(el.dataset.on) }); return el.dataset.on ? 'Role given.' : 'Role removed.'; },

  async saveEvent(d) {
    const v = { venue: words(d.venue), team_size: Number(d.team_size), max_teams: number(d.max_teams) };
    ['starts_at', 'ends_at', 'registration_opens_at', 'registration_closes_at'].forEach(k => { v[k] = fromBox(d[k]); });
    if (v.starts_at && v.ends_at && v.starts_at >= v.ends_at) throw new Error('The hackathon has to end after it starts.');
    if (v.registration_opens_at && v.registration_closes_at && v.registration_opens_at >= v.registration_closes_at) throw new Error('Registration has to close after it opens.');
    await ACCOUNT.save('event_settings', v, { id: true }); return 'Saved.';
  },
  async saveText(d) { await ACCOUNT.save('site_content', { content: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()])) }, { id: true }); return 'Saved. The home page shows it now.'; },
  async saveTrack(d, el) { await ACCOUNT.save('tracks', { name: d.name.trim(), color: d.color, dark: dark(d.color), is_active: 'is_active' in d }, { id: Number(el.dataset.id) }); return 'Track saved.'; },
  async addTrack(d) { await ACCOUNT.save('tracks', { id: Math.max(0, ...seen.tracks.map(t => t.id)) + 1, name: d.name.trim(), color: d.color, dark: dark(d.color) }); return 'Track added.'; },
  async saveProblem(d, el) { await ACCOUNT.save('problems', { title: d.title.trim(), description: words(d.description), is_active: 'is_active' in d }, { code: el.dataset.code }); return 'Problem saved.'; },
  async addProblem(d, el) { const id = Number(el.dataset.track); await ACCOUNT.save('problems', { code: d.code.trim(), title: d.title.trim(), track_id: id, sort: seen.problems.filter(p => p.track_id === id).length + 1 }); return 'Problem added.'; },

  async addRound(d) { look.round = (await ACCOUNT.save('rounds', { name: d.name.trim(), sort: seen.rounds.length + 1 })).id; return 'Round added.'; },
  async saveRound(d) {
    const open = fromBox(d.submissions_open_at), close = fromBox(d.submissions_close_at);
    if (open && close && open >= close) throw new Error('Submissions have to close after they open.');
    await ACCOUNT.save('rounds', { name: d.name.trim(), guide: words(d.guide), submissions_open_at: open, submissions_close_at: close }, { id: look.round }); return 'Saved.';
  },
  async addCriterion(d) { await ACCOUNT.save('criteria', { ...criterion(d), round_id: look.round, sort: document.querySelectorAll('[data-do=saveCriterion]').length + 1 }); return 'Added.'; },
  async saveCriterion(d, el) { await ACCOUNT.save('criteria', criterion(d), { id: Number(el.dataset.id) }); return 'Saved.'; },
  async removeCriterion(d, el) { await ACCOUNT.remove('criteria', { id: Number(el.dataset.id) }); return 'Removed.'; },
  async saveRules(d) { await ACCOUNT.save('event_settings', { evaluators_per_team: Number(d.evaluators_per_team), disagreement_points: Number(d.disagreement_points) }, { id: true }); return 'Saved.'; },
  async assignAll() {
    const r = await ACCOUNT.call('assign_evaluators', { p_round: look.round });
    if (r.teams_short.length) { await show(); throw new Error(`There are not enough judges for Team ${r.teams_short.sort((a, b) => a - b).join(', ')}.`); }
    return r.added ? `${count(r.added, 'review')} assigned.` : 'Every team already has enough judges.';
  },
  async assignOne(d, el) { await ACCOUNT.call('assign_one', { p_round: look.round, p_team: el.dataset.id, p_evaluator: d.evaluator }); return 'Judge added.'; },
  async unassign(d, el) { await ACCOUNT.call('unassign', { p_assignment: el.dataset.id }); return 'Judge removed.'; },
  async reopen(d, el) { await ACCOUNT.call('reopen_review', { p_assignment: el.dataset.id }); return 'Reopened. The judge can change it now.'; },

  async calculate() { await ACCOUNT.call('calculate_results', { p_round: look.round }); return 'Results calculated.'; },
  async setPlace(d, el) { await ACCOUNT.call('set_place', { p_round: look.round, p_team: el.dataset.id, p_place: number(d.place), p_award: d.award }); return 'Place saved.'; },
  async publish() { await ACCOUNT.call('publish_results', { p_round: look.round, p_anyway: Boolean($('anyway')?.checked) }); return 'Published. Teams can see their results.'; },
  async unpublish() { await ACCOUNT.call('unpublish_results', { p_round: look.round }); return 'Taken back. Teams no longer see them.'; },

  async addNews(d) { await ACCOUNT.save('announcements', { title: d.title.trim(), body: d.body.trim(), audience: d.audience, published_at: d.how === 'publish' ? new Date().toISOString() : null }); return d.how === 'publish' ? 'Published.' : 'Draft saved.'; },
  async saveNews(d, el) {
    await ACCOUNT.save('announcements', { title: d.title.trim(), body: d.body.trim(), audience: d.audience, ...(d.how === 'publish' ? { published_at: new Date().toISOString() } : d.how === 'draft' ? { published_at: null } : {}) }, { id: Number(el.dataset.id) }); return 'Saved.';
  },
  async removeNews(d, el) { await ACCOUNT.remove('announcements', { id: Number(el.dataset.id) }); return 'Deleted.'; }
};

/* ---------- lists to take away ---------- */
/* Excel runs a cell that starts with = + - or @, and people type these cells, so those get a ' in front. Phone numbers stay as they are. */
const cell = v => { const t = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) && !/^\+?[0-9 -]+$/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
const LISTS = {
  teams: () => [['Team number', 'Team', 'Status', 'Problem code', 'Problem', 'Contact email', 'Contact phone', 'Members', 'Checked in', 'Registered'],
    ...seen.teams.map(t => [t.number, t.name, STATUS[t.status][0], t.problem_code, t.problem, t.contact_email, t.contact_phone, t.members.length, t.members.filter(m => m.checked_in_at).length, when(t.created_at)])],
  members: () => [['Team number', 'Team', 'Status', 'Name', 'Roll number', 'Department', 'Year', 'Checked in'],
    ...seen.teams.flatMap(t => t.members.map(m => [t.number, t.name, STATUS[t.status][0], m.name, m.roll_number, m.department, m.year, m.checked_in_at ? when(m.checked_in_at) : '']))],
  results: () => [['Place', 'Team number', 'Team', 'Score of 100', 'Award', 'Reviews finished'], ...seen.ranked.map(t => [t.place, t.number, t.name, t.score == null ? '' : plain(t.score), t.award, t.reviews.filter(r => r.total != null).length])]
};
function download(name) {
  const text = '\ufeff' + LISTS[name]().map(row => row.map(cell).join(',')).join('\r\n');   // the first character tells Excel to read every script
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: `blockcatalyst-${name}-${new Date().toLocaleDateString('en-CA')}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); say('Downloaded. Open it with Excel. It holds personal details, so keep it safe.', true);
}
function printList() {
  const paper = $('paper') || document.body.appendChild(Object.assign(document.createElement('section'), { id: 'paper' }));
  paper.innerHTML = h`<h1>BlockCatalyst check-in list</h1><p>Printed ${when(new Date())}. Confirmed teams only.</p>
    <table><thead><tr><th>Team</th><th>Name</th><th>Roll number</th><th>Department, year</th><th>Here</th></tr></thead>
    ${seen.teams.filter(t => t.status === 'confirmed').sort((a, b) => a.number - b.number).map(t => h`<tbody>${t.members.map((m, i) => h`<tr>${i ? '' : h`<th rowspan="${t.members.length}">${t.number}. ${t.name}</th>`}<td>${m.name}</td><td>${m.roll_number}</td><td>${m.department}, ${m.year}</td><td>${m.checked_in_at ? '✓' : ''}</td></tr>`)}</tbody>`)}</table>`;
  print();
}

/* ---------- drawing and events ---------- */
/* boxes someone changed and has not saved */
const unsaved = box => [...box.querySelectorAll('form[id] [data-typed]')].filter(el => el.type === 'checkbox' ? el.checked !== el.defaultChecked : el.tagName === 'SELECT' ? el.selectedIndex !== Math.max(0, [...el.options].findIndex(o => o.defaultSelected)) : el.value !== el.defaultValue);
const leave = () => !unsaved($('work')).length || confirm('You have changes on this page that are not saved. Leave without saving them?');
const place = () => NAMES[location.hash.slice(1)] ? location.hash.slice(1) : 'overview';
async function show(sent) {
  // redrawing after a save must not close rows or lose what was typed in other forms
  const work = $('work'), same = work.dataset.view === place();
  const open = same ? [...work.querySelectorAll('details[open][id]')].map(d => d.id).filter(id => !(sent && id === 'add')) : [];
  const typed = same ? [...work.querySelectorAll('form[id] [data-typed]')].filter(el => el.form !== sent).map(el => [el.form.id, el.name, el.type === 'checkbox' ? el.checked : el.value]) : [];
  const name = place(), html = await VIEW[name]();
  if (name !== place()) return;
  work.innerHTML = html; work.dataset.view = name;
  if (name === 'teams') listTeams();
  if (name === 'people') await listPeople();
  open.forEach(id => { const d = $(id); if (d) { d.open = true; inside(d); } });
  typed.forEach(([form, field, value]) => { const el = $(form)?.elements[field]; if (el) { el.type === 'checkbox' ? el.checked = value : el.value = value; el.dataset.typed = ''; } });
  document.title = `${NAMES[name]} · BlockCatalyst admin`; $('here').textContent = NAMES[name];
  document.querySelectorAll('.line a').forEach(a => a.hash === '#' + name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const part = look.part && $(look.part); look.part = null;   // the overview's buttons lead straight to the right part
  if (!same) { scrollTo(0, 0); (part || work).querySelector(part ? 'h2' : 'h1').focus({ preventScroll: true }); part?.scrollIntoView({ behavior: 'instant' }); }
}
function inside(d) {
  if (d.dataset.team && !d.querySelector('.inside')) d.insertAdjacentHTML('beforeend', teamInside(seen.teams.find(t => t.number === Number(d.dataset.team))));
}
const run = (name, details, el) => act(async () => { const done = await DO[name](details, el); await show(el.matches('form') ? el : null); say(done, true); });

const work = $('work');
work.addEventListener('submit', e => {
  const f = e.target.closest('form[data-do]'); if (!f) return;
  e.preventDefault(); run(f.dataset.do, Object.fromEntries(new FormData(f, e.submitter)), f);
});
work.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.file) return openFile(b.dataset.file);
  if (b.dataset.list) return b.dataset.list === 'print' ? printList() : download(b.dataset.list);
  if (b.dataset.signal) { const [, , , , to, first, part] = seen.signals[b.dataset.signal]; first?.(); look.part = part; location.hash = to; return; }
  if (b.dataset.do && (!b.dataset.sure || sure(b, b.dataset.sure))) run(b.dataset.do, {}, b);
});
work.addEventListener('toggle', e => { if (e.target.open) inside(e.target); }, true);
let waiting;
work.addEventListener('input', e => {
  const el = e.target;
  if (el.form) { el.dataset.typed = ''; return; }
  if (el.id === 'q') { look.q = el.value; listTeams(); }
  else if (el.name === 'status') { look.status = el.value; listTeams(); }
  else if (el.id === 'who' || el.name === 'show') { look[el.id || 'show'] = el.value; clearTimeout(waiting); waiting = setTimeout(() => listPeople().catch(x => say(x.message)), 250); }
  else if (el.name === 'round') { if (!leave()) { el.value = look.round; return; } look.round = Number(el.value); work.dataset.view = ''; act(show); }
});
addEventListener('hashchange', () => {
  if (work.dataset.view && work.dataset.view !== place() && !leave()) { history.replaceState(null, '', '#' + work.dataset.view); return; }
  if (narrow.matches) menu.open = false; working = false; act(() => show());
});
addEventListener('beforeunload', e => { if (unsaved(work).length) e.preventDefault(); });
const narrow = matchMedia('(max-width:820px)'), menu = document.querySelector('.line details');
const fit = () => { menu.open = !narrow.matches; };
narrow.addEventListener('change', fit); fit();
act(async () => { if (await enter('admin')) { await show(); } $('loading').hidden = true; });

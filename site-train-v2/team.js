// My team: the first page a student sees after logging in. Where the team stands, the one next step, and everything about it.
const TBA = 'To be announced';
const DAY = 864e5;
const news = list => list.filter(n => n.audience !== 'evaluators');

/* works out where the team is on the way. The order below decides which single next step is shown. */
function whereNow(me, work, results, now = Date.now()) {
  const team = me.team, start = +new Date(CONFIG.start), end = +new Date(CONFIG.end);
  const here = team.members.filter(m => m.checked_in_at).length, all = here === team.members.length;
  const open = work.filter(r => r.open), todo = open.find(r => !r.work), sent = work.some(r => r.work), soon = work.find(r => r.opens_at && new Date(r.opens_at) > now);
  const result = results.at(-1), over = now > end, today = now > start - DAY / 2 && !over;   // from early morning on the first day
  const stops = [
    ['Registered', team.status === 'confirmed', team.status === 'confirmed' ? 'Done' : 'Waiting list'],
    ['Project', sent && !todo, todo ? 'Open now' : sent ? 'Sent' : soon ? `Opens ${when(soon.opens_at)}` : work.some(r => r.closes_at) ? 'Closed' : TBA],
    ['Check-in', all, here ? `${here} of ${team.members.length} here` : CONFIG.days() ? new Date(start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) : TBA],
    ['Hackathon', over, over ? 'Finished' : now > start ? 'Under way' : CONFIG.duration || TBA],
    ['Results', Boolean(result), result ? 'Out now' : TBA]
  ];
  const to = (href, words) => [href, words], next = (at, title, text, link) => ({ stops, at, title, text, link });
  if (team.status === 'waitlisted') return next(0, 'You are on the waiting list', 'Every place is taken for now. There is nothing to do: this page changes if a place opens.');
  if (today && !all) return next(2, here ? 'Bring everyone to the check-in desk' : 'Check in at the desk', `Show your ticket at ${CONFIG.venue || 'the check-in desk'}. ${here ? `${here} of ${team.members.length} are checked in.` : 'One code covers your whole team.'}`, to('ticket.html', 'Show our ticket'));
  if (todo) return next(1, `Submit your project for ${todo.name}`, `Open until ${when(todo.closes_at)}. You can change it until then.`, to('submit.html', 'Open project'));
  if (result) return next(4, 'Your results are out', result.place ? `You finished in place ${result.place} in ${result.round}.` : `See your score and what the judges said about ${result.round}.`, to('submit.html', 'See our results'));
  if (open.length) return next(1, 'Your project is sent', `You can still change it until ${when(open[0].closes_at)}.`, to('submit.html', 'Open project'));
  if (over) return next(4, 'The hackathon is finished', 'Your results will show here once they are out.');
  if (all) return next(3, 'You are checked in', 'Build your idea. Your project page opens when it is time to submit.', to('submit.html', 'Open project'));
  const first = stops.findIndex(s => !s[1]);
  if (team.can_change) return next(first, 'Check your details', 'You can change your team, problem and idea until registration closes.', to('register.html?edit', 'Change the details'));
  return next(first, 'Nothing to do right now', 'Keep an eye on the notice board below.');
}

const countdown = (now = Date.now()) => {
  const start = +new Date(CONFIG.start), days = Math.floor((start - now) / DAY);
  return now > +new Date(CONFIG.end) ? 'The hackathon has finished' : now > start ? 'The hackathon is under way' : days < 1 ? 'Departs in less than a day' : `${count(days, 'day')} to departure`;
};

function view(me, work, results, notices) {
  const { team, ticket } = me, w = whereNow(me, work, results), [track, problem] = CONFIG.tracks.flatMap(t => t.problems.map(p => [t, p])).find(([, p]) => p[0] === team.problem_code) || [];
  let code = '';
  if (ticket) { const q = qrcode(0, 'M'); q.addData(ticket); q.make(); code = new Html(q.createSvgTag({ scalable: true, margin: 4 }).replace('<svg', '<svg role="img" aria-label="Your check-in code"')); }
  return h`<div class="hello"><div><h1>Hello, ${(me.profile?.full_name || 'team').split(' ')[0]}</h1><p>${team.name} (Team ${team.number}) <span class="tag ${team.status === 'confirmed' ? 'good' : 'wait'}">${team.status === 'confirmed' ? 'Confirmed' : 'Waiting list'}</span></p></div><p class="days">${countdown()}</p></div>
    <section class="sheet next"><p class="of">Your next step</p><h2>${w.title}</h2><p>${w.text}</p>${w.link ? h`<p class="end"><a class="ticket-btn" href="${w.link[0]}">${w.link[1]}</a></p>` : ''}</section>
    <ol class="stages" aria-label="Your journey">${w.stops.map(([name, done, note], i) => h`<li class="${i === w.at ? 'now' : done ? 'done' : ''}"${i === w.at ? new Html(' aria-current="step"') : ''}><b>${name}</b><span>${note}</span></li>`)}</ol>
    <div class="trio">
      <section class="sheet"><h2>Our ticket</h2>${code ? h`<div class="qr">${code}</div><p>Or say this code: <b class="spoken">${`${ticket.slice(0, 4)} ${ticket.slice(4, 8)}`.toUpperCase()}</b></p>` : h`<p class="gap">You get your ticket once your team has a place.</p>`}
        <p class="gap">${CONFIG.days() || TBA}<br>${CONFIG.hours() || ''}<br>${CONFIG.venue || TBA}</p>${code ? h`<p class="end"><a class="plain" href="ticket.html">Show the ticket</a></p>` : ''}</section>
      <section class="sheet"><h2>Our problem</h2><p class="of">${track ? h`<i class="chip" style="background:${track.color}"></i>${track.name}` : ''}</p><p><b>${team.problem_code.split('-').pop()}: ${problem ? problem[1] : ''}</b></p>${problem?.[2] ? h`<p class="wording">${problem[2]}</p>` : ''}
        <h3>Our idea</h3><p class="wording">${team.abstract}</p></section>
      <section class="sheet"><h2>Our team</h2><ul class="members">${team.members.map(m => h`<li><b>${m.name}</b><small>${m.roll_number}, ${m.department}, year ${m.year}${m.checked_in_at ? h`<br><strong>Checked in</strong>` : ''}</small></li>`)}</ul>${team.can_change ? h`<p class="end"><a class="plain" href="register.html?edit">Change the details</a></p>` : ''}</section>
    </div>
    <section class="board"><h2>Notice board</h2>${notices.length ? h`<ul class="notices">${notices.map(n => h`<li><b>${n.title}</b><small>${new Date(n.published_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</small><p class="wording">${n.body}</p></li>`)}</ul>` : h`<p>No notices yet. News for teams shows here.</p>`}</section>`;
}

let shownTeam;
async function load(first) {
  const me = first || await ACCOUNT.home();
  if (!me.team) return go('register.html');
  const [work, results, list] = await Promise.all([ACCOUNT.myWork(), ACCOUNT.myResults(), ACCOUNT.notices()]);
  const html = String(view(me, work, results, news(list)));
  if (html !== shownTeam) { shownTeam = html; $('view').innerHTML = html; }   // nothing moves if nothing changed
  $('leaving').hidden = !me.team.can_change;
  $('ask-title').textContent = `Withdraw ${me.team.name}?`;
  $('ask-undo').textContent = me.team.can_undo ? 'You can bring the team back while registration is open, if its name and members are still free.' : 'Registration has closed, so this cannot be undone.';
  return me;
}
/* said once, right after registering or changing something */
function arrive(team) {
  const how = location.search.slice(1); if (!how) return;
  const wait = team.status === 'waitlisted', queue = 'Every place is taken for now. This page will show your ticket if one opens.';
  const [title, text] = { new: wait ? ['Your team is on the waiting list', queue] : ['Your team is registered', 'This is your team’s own page. Your check-in code and news for teams are here.'],
    saved: ['Your changes are saved', ''], back: wait ? ['Your team is on the waiting list', queue] : ['Your team is back', 'Your ticket has a new code, so use the one on this page.'] }[how] || [];
  history.replaceState(null, '', location.pathname);
  if (!title) return;
  $('arrived-title').textContent = title; $('arrived-text').textContent = text; $('arrived').hidden = false; $('arrived').focus({ preventScroll: true });
}

$('leave').onclick = () => { $('ask-problem').textContent = ''; $('ask').showModal(); $('stay').focus(); };
$('stay').onclick = () => $('ask').close();
$('withdraw').onclick = () => act(async () => { try { await ACCOUNT.withdraw(); go('register.html'); } catch (e) { $('ask-problem').textContent = e.message; } });
act(async () => {
  const me = await enter('team'); if (!me) return;
  $('inside').hidden = true; await load(me); $('loading').hidden = true; $('inside').hidden = false; arrive(me.team);
  // an organiser may have changed something while this page was in the background
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('ask').open) act(() => load()); });
});

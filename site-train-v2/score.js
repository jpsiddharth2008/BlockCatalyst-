// The judge's page: their teams along the top, the work on the left, the score card on the right.
let jobs = [], rounds = [], criteria = {}, job = null, marks = {}, changed = false, saving = null, timer;
const state = j => j.conflict_reason ? 'aside' : j.submitted_at ? 'scored' : j.reopened ? 'again' : j.comment_for_team || j.private_note || Object.keys(j.scores).length ? 'draft' : 'todo';
const LABEL = { scored: 'Submitted', draft: 'Draft', todo: 'To score', again: 'Reopened', aside: 'Stepped aside' };
const here = () => jobs.filter(j => j.round_id === Number($('round').value));

const waiting = () => here().filter(j => ['again', 'draft', 'todo'].includes(state(j)));
const onward = () => { const n = waiting().filter(j => j !== job).length; return n ? h`<div class="end"><button type="button" class="ticket-btn" data-next>Next team to score</button><span class="quiet">${n} left</span></div>` : waiting().length ? '' : h`<p><b>You have scored all your teams. Thank you.</b></p>`; };

function strip() {
  const list = here(), mine = list.filter(j => state(j) !== 'aside');
  $('progress').textContent = `My teams: ${mine.filter(j => state(j) === 'scored').length} of ${mine.length} submitted`;
  $('coaches').innerHTML = h`${list.map(j => h`<li class="${state(j)}"><button type="button" data-id="${j.assignment_id}"${j === job ? new Html(' aria-current="true"') : ''}><b>Team ${j.team_number}</b><span>${state(j) === 'scored' ? '✓ ' : ''}${LABEL[state(j)]}</span></button></li>`)}`;
  const box = $('coaches'), now = box.querySelector('[aria-current]')?.parentElement;
  if (now) box.scrollLeft = now.offsetLeft - box.offsetLeft - (box.clientWidth - now.offsetWidth) / 2;   // keep the chosen team in view
}
function total() {
  const list = criteria[job.round_id], sum = list.reduce((n, c) => n + Number(c.weight), 0), given = list.filter(c => marks[c.id] != null);
  $('total').innerHTML = given.length === list.length ? h`${plain(list.reduce((n, c) => n + marks[c.id] / c.max_score * c.weight, 0) / sum * 100)} <small>of 100</small>` : h`<small>${given.length} of ${list.length} scored</small>`;
}
function draw() {
  const list = criteria[job.round_id], sum = list.reduce((n, c) => n + Number(c.weight), 0), s = state(job), locked = s === 'scored' || s === 'aside' || !job.open || !list.length;
  const problem = CONFIG.tracks.flatMap(t => t.problems).find(([c]) => c === job.problem_code);
  marks = Object.fromEntries(Object.entries(job.scores).map(([k, v]) => [k, Number(v)])); changed = false; clearTimeout(timer);
  $('entry').innerHTML = h`<h1 tabindex="-1">Team ${job.team_number}</h1><p class="of">${job.problem_code}${problem ? `: ${problem[1]}` : ''}</p>
    ${s === 'aside' ? h`<p>You stepped aside from this team.</p>${onward()}` : h`<h2>${job.title || 'Nothing submitted'}</h2><p class="wording">${job.summary}</p>
    <ul class="files">${job.file_path ? h`<li><button type="button" id="pdf">Report (PDF) <span>Open</span></button></li>` : ''}${job.repo_url ? h`<li><a href="${job.repo_url}" target="_blank" rel="noopener noreferrer">Code <span>Open</span></a></li>` : ''}${job.video_url ? h`<li><a href="${job.video_url}" target="_blank" rel="noopener noreferrer">Demo video <span>Open</span></a></li>` : ''}</ul>
    <details class="aside"><summary>Their first idea</summary><p class="wording">${job.abstract}</p></details>
    ${s === 'scored' ? '' : h`<details class="aside"><summary>I know this team</summary><p>Step aside and an admin will give the team to someone else.</p>
      <form id="step"><input id="why" aria-label="Short reason" placeholder="Short reason" minlength="3" maxlength="200" required><button class="plain">Step aside</button></form></details>`}`}`;
  $('card').hidden = s === 'aside';
  $('card').innerHTML = h`<div class="top"><h2>Score card</h2><p class="total" id="total" aria-live="polite"></p></div>
    ${s === 'again' ? h`<p class="once-more"><b>An admin reopened this score.</b> Change what you need, then submit it again.</p>` : ''}
    ${!list.length ? h`<p>The scoring criteria are not ready yet.</p>` : !job.open && s !== 'scored' ? h`<p>Scoring is not open for this team right now.</p>` : ''}
    ${list.map(c => h`<fieldset data-c="${c.id}"><legend>${c.name}<span>${Math.round(c.weight / sum * 100)}% of score</span></legend>${c.description ? h`<p class="quiet">${c.description}</p>` : ''}
      ${c.max_score <= 10 && c.max_score % 1 === 0 ? h`<div class="holes" style="--n:${+c.max_score + 1}">${Array.from({ length: +c.max_score + 1 }, (_, v) => h`<label><input type="radio" name="c${c.id}" value="${v}"${marks[c.id] === v ? new Html(' checked') : ''}>${v}</label>`)}</div>`
        : h`<input type="number" min="0" max="${plain(c.max_score)}" step="any" value="${marks[c.id] ?? ''}" aria-label="${c.name}, 0 to ${plain(c.max_score)}" placeholder="0 to ${plain(c.max_score)}">`}</fieldset>`)}
    <label class="note">Comment for the team <span class="quiet">(shown with the results, without your name)</span><textarea id="comment" maxlength="3000">${job.comment_for_team}</textarea></label>
    <label class="note">Private note <span class="quiet">(only admins see this)</span><textarea id="private" maxlength="3000">${job.private_note}</textarea></label>
    ${s === 'scored' ? h`<p class="stamp">Submitted</p><p>This is locked. Ask an admin if it needs a change.</p>${onward()}` : locked ? '' : h`<div class="end"><button class="ticket-btn" id="submit">Submit score</button><p class="quiet" id="saved" role="status">${s === 'draft' ? 'Saved as a draft. Submit when you are finished.' : 'Saved as you go. Submit when you are finished.'}</p></div>`}`;
  $('card').querySelectorAll('input,textarea').forEach(x => { x.disabled = locked; });
  $('score').hidden = false; total(); strip();
}
async function load() {
  const keep = job?.assignment_id;
  jobs = await ACCOUNT.call('my_assignments');
  job = jobs.find(j => j.assignment_id === keep) || null;
}
/* everything filled in is kept as a draft a moment later, so a closed phone or a lost connection costs nothing */
const tell = (text, bad) => { const p = $('saved'); if (p) { p.textContent = text; p.classList.toggle('error', Boolean(bad)); } };
async function push() {
  const at = job, d = { p_assignment: at.assignment_id, p_scores: { ...marks }, p_comment: $('comment').value, p_note: $('private').value, p_final: false };
  changed = false;
  try { await ACCOUNT.call('submit_review', d); } catch (e) { if (at === job) changed = true; throw e; }
  Object.assign(at, { scores: d.p_scores, comment_for_team: d.p_comment, private_note: d.p_note });
}
const later = ms => { clearTimeout(timer); timer = setTimeout(quietly, ms); };
async function quietly() {
  clearTimeout(timer); await saving;
  if (!changed) return;
  if (working) return later(700);
  const was = state(job); tell('Saving…');
  saving = push().then(() => { if (!changed) tell('Saved as a draft. Submit when you are finished.'); if (state(job) !== was) strip(); }, e => { tell(`Not saved yet. ${e.message}`, true); later(5000); }).finally(() => { saving = null; });
  await saving;
}
const settle = async () => { clearTimeout(timer); await saving; if (changed) await push(); };
async function save(final) {
  clearTimeout(timer); await saving;
  await ACCOUNT.call('submit_review', { p_assignment: job.assignment_id, p_scores: marks, p_comment: $('comment').value, p_note: $('private').value, p_final: final });
  changed = false; await load(); draw();
}
const first = () => waiting()[0] || here()[0];

$('coaches').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  act(async () => {
    await settle();   // moving on keeps what was filled in
    job = jobs.find(j => j.assignment_id === b.dataset.id); draw(); $('entry').querySelector('h1').focus({ preventScroll: true });
  });
});
$('score').addEventListener('click', e => {
  if (!e.target.closest('[data-next]')) return;
  const list = here(), at = list.indexOf(job), to = [...list.slice(at + 1), ...list.slice(0, at)].find(j => waiting().includes(j));
  say(''); job = to; draw(); $('progress').scrollIntoView({ behavior: 'instant' }); $('entry').querySelector('h1').focus({ preventScroll: true });
});
$('round').onchange = () => act(async () => { await settle(); job = first(); draw(); });
$('entry').addEventListener('click', e => { if (e.target.closest('#pdf')) openFile(job.file_path); });
$('entry').addEventListener('submit', e => { e.preventDefault(); if (sure(e.target.querySelector('button'), 'Tap again to step aside')) act(async () => { clearTimeout(timer); changed = false; await saving; await ACCOUNT.call('declare_conflict', { p_assignment: job.assignment_id, p_reason: $('why').value }); await load(); draw(); say('You stepped aside. An admin will find someone else.', true); }); });
$('card').addEventListener('input', e => {
  const f = e.target.closest('fieldset'); changed = true;
  if (f) { if (e.target.value === '') delete marks[f.dataset.c]; else marks[f.dataset.c] = Number(e.target.value); f.classList.remove('missing'); total(); }
  $('submit')?.calm?.(); later(f ? 400 : 1200);
});
$('card').addEventListener('submit', e => {
  e.preventDefault();
  const gaps = [...$('card').querySelectorAll('fieldset')].filter(f => { const gap = marks[f.dataset.c] == null; f.classList.toggle('missing', gap); return gap; });
  if (gaps.length) { say(`Choose a score for the ${gaps.length === 1 ? 'part' : gaps.length + ' parts'} marked in red.`); gaps[0].querySelector('input').focus(); return; }
  if (sure($('submit'), 'Lock and submit?')) act(async () => { await save(true); say('Submitted.', true); $('card').querySelector('[data-next]')?.focus({ preventScroll: true }); $('card').querySelector('.stamp').scrollIntoView({ block: 'center', behavior: 'instant' }); });
});
addEventListener('beforeunload', e => { if (changed || saving) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) quietly(); });

act(async () => {
  if (!await enter('evaluator')) return;
  const [, all, list, news] = await Promise.all([load(), ACCOUNT.list('rounds', 'sort'), ACCOUNT.list('criteria', 'sort'), ACCOUNT.notices()]);
  rounds = all.filter(r => jobs.some(j => j.round_id === r.id)); rounds.forEach(r => { criteria[r.id] = list.filter(c => c.round_id === r.id); });
  $('notices').innerHTML = h`${news.filter(n => n.audience === 'evaluators').map(n => h`<section class="sheet notice"><h2>${n.title}</h2><p class="wording">${n.body}</p></section>`)}`;
  $('loading').hidden = true;
  if (!jobs.length) { $('progress').textContent = 'My teams'; $('none').hidden = false; $('none').textContent = 'You have no teams yet. They appear here once submissions close and an admin assigns them.'; return; }
  $('round').innerHTML = h`${rounds.map(r => h`<option value="${r.id}">${r.name}</option>`)}`;
  $('round').value = (rounds.find(r => jobs.some(j => j.round_id === r.id && j.open)) || rounds.at(-1)).id; $('rounds').hidden = rounds.length < 2;
  job = first(); draw();
});

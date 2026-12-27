const $ = id => document.getElementById(id);
const live = CONFIG.tracks.map((t, i) => ({ ...t, no: i + 1 })).filter(t => t.name);
const short = code => code.split('-').pop();
const KEY = 'bc-preview-ticket';
const page = $('register') ? 'register' : $('login') ? 'login' : 'ticket';

if (!ACCOUNT.connected) {
  $('notice').hidden = false;
  $('notice').textContent = {
    register: 'Registration is not open yet. You can try the ticket out: nothing is sent.',
    login: 'Accounts are not open yet, so logging in will not work today.',
    ticket: 'Preview. This page will show your real ticket once registration opens.'
  }[page];
}

/* the stub mirrors the form */
function drawStub(d) {
  if (!$('stub')) return;
  const t = live.find(t => String(t.no) === String(d.track));
  $('s-name').textContent = d.name || 'Your name';
  $('s-team').textContent = d.team || 'Your team';
  $('s-track').textContent = t ? `${t.no}. ${t.name}` : 'Not chosen yet';
  $('s-block').textContent = d.problem ? short(d.problem) : 'PS --';
  $('stub').style.setProperty('--c', t ? t.color : '#1f6f6a');
  $('stub').style.setProperty('--on', t && t.dark ? '#16233f' : '#fdf3dc');
}

/* password show and hide */
document.querySelectorAll('.peek').forEach(b => b.onclick = () => {
  const input = b.previousElementSibling, show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  b.textContent = show ? 'Hide' : 'Show';
  b.setAttribute('aria-pressed', show);
});

/* plain messages next to the field that needs attention */
const problemWith = el => {
  if (el.validity.valueMissing || (el.required && !el.value.trim())) return el.tagName === 'SELECT' ? 'Choose a track.' : 'Fill this in.';
  if (el.validity.typeMismatch) return 'Enter an email like name@college.edu.';
  if (el.validity.tooShort || (el.minLength > 0 && el.value.length < el.minLength)) return `Use ${el.minLength} characters or more.`;
  return '';
};
function mark(el) {
  const msg = problemWith(el), field = el.closest('.field');
  let note = field.querySelector('.error');
  if (!msg) { note?.remove(); el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); return true; }
  if (!note) { note = document.createElement('span'); note.className = 'error'; note.id = el.id + '-error'; field.append(note); }
  note.textContent = msg;
  el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', note.id);
  return false;
}
function check(form) {
  const bad = [...form.querySelectorAll('input,select')].filter(el => !mark(el));
  bad[0]?.focus();
  return !bad.length;
}
document.querySelectorAll('form').forEach(f => f.addEventListener('input', e => { if (e.target.matches('[aria-invalid]')) mark(e.target); }));

if (page === 'register') {
  const form = $('register'), track = $('track'), problem = $('problem');
  live.forEach(t => track.add(new Option(`${t.no}. ${t.name}`, t.no)));
  const fill = () => {
    problem.length = 1;
    live.find(t => String(t.no) === track.value)?.problems.forEach(([code, title]) => problem.add(new Option(`${short(code)}: ${title}`, code)));
    problem.disabled = !track.value;
  };
  const wanted = new URLSearchParams(location.search).get('problem');
  const from = live.find(t => t.problems.some(([code]) => code === wanted));
  if (from) track.value = from.no;
  fill();
  if (from) problem.value = wanted;
  else try {   // coming back from "Change my ticket"
    const old = JSON.parse(sessionStorage.getItem(KEY));
    if (old) { $('name').value = old.name; $('team').value = old.team; track.value = old.track; fill(); problem.value = old.problem || ''; }
  } catch {}

  const read = () => Object.fromEntries(new FormData(form));
  track.addEventListener('change', fill);
  const refresh = () => { document.querySelector('.ticket').classList.remove('punched'); $('result').textContent = ''; drawStub(read()); };
  form.addEventListener('input', refresh); form.addEventListener('change', refresh);
  drawStub(read());

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!check(form)) return;
    const d = read(), r = await ACCOUNT.register(d);
    if (r.connected) { location.href = 'ticket.html'; return; }
    // preview only: keeps the visible ticket text in this tab, never the email or password
    try { sessionStorage.setItem(KEY, JSON.stringify({ name: d.name, team: d.team, track: d.track, problem: d.problem })); } catch {}
    document.querySelector('.ticket').classList.add('punched');
    $('result').innerHTML = 'Preview only. You are not registered and nothing was sent. <a href="ticket.html">See the ticket page</a>';
  });
}

if (page === 'login') $('login').addEventListener('submit', async e => {
  e.preventDefault();
  if (!check(e.target)) return;
  const r = await ACCOUNT.login($('email').value, $('password').value);
  if (r.connected) location.href = 'ticket.html';
  else $('result').textContent = 'Accounts are not open yet. Nothing was sent.';
});

if (page === 'ticket') {
  let d = {};
  try { d = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch {}
  const t = live.find(t => String(t.no) === String(d.track)), p = t?.problems.find(([code]) => code === d.problem);
  $('m-name').textContent = d.name || 'Your name';
  $('m-team').textContent = d.team || 'Your team';
  $('m-track').textContent = t ? `${t.no}. ${t.name}` : 'Not chosen yet';
  $('m-problem').textContent = p ? `${p[0]}: ${p[1]}` : 'Not chosen yet';
  $('m-date').textContent = CONFIG.start ? new Date(CONFIG.start).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' }) : 'To be announced';
  $('m-venue').textContent = CONFIG.venue || 'To be announced';
  if (d.name) { $('m-go').textContent = 'Change my ticket'; document.querySelector('.ticket').classList.add('punched'); }
  drawStub(d);
}

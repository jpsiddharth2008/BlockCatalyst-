// The ticket office: register, log in, reset password and my ticket. account.js talks to the login service.
const $ = id => document.getElementById(id);
const live = CONFIG.tracks.map((t, i) => ({ ...t, no: i + 1 })).filter(t => t.name);
const short = code => code.split('-').pop();
const trackOf = code => live.find(t => t.problems.some(([c]) => c === code));
const KEY = 'bc-preview-ticket';
const page = document.body.dataset.page;
const TBA = 'To be announced';

if (!ACCOUNT.connected) {
  $('notice').hidden = false;
  $('notice').textContent = {
    register: 'Registration is not open yet. You can try the ticket out: nothing is sent.',
    login: 'Accounts are not open yet, so logging in will not work today.',
    reset: 'Accounts are not open yet, so there is no password to reset.',
    ticket: 'Preview. This page will show your real ticket once registration opens.'
  }[page];
}

/* the stub mirrors the form */
function drawStub(d) {
  if (!$('stub')) return;
  const t = trackOf(d.problem);
  $('s-name').textContent = d.name || 'Your name';
  $('s-team').textContent = d.team || 'Your team';
  $('s-track').textContent = t ? `${t.no}. ${t.name}` : 'Not chosen yet';
  $('s-block').textContent = d.problem ? short(d.problem) : 'PS --';
  $('stub').style.setProperty('--c', t ? t.color : '#1f6f6a');
  $('stub').style.setProperty('--on', t && t.dark ? '#16233f' : '#fdf3dc');
}

/* one list of problems, grouped by track */
function fillProblems(select) {
  live.forEach(t => {
    const group = document.createElement('optgroup');
    group.label = `${t.no}. ${t.name}`;
    t.problems.forEach(([code, title]) => group.append(new Option(`${short(code)}: ${title}`, code)));
    select.append(group);
  });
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
  if (el.type === 'checkbox') return el.required && !el.checked ? 'Tick this to carry on.' : '';
  if (el.validity.valueMissing || (el.required && !el.value.trim())) return el.tagName === 'SELECT' ? 'Choose one.' : 'Fill this in.';
  if (el.validity.typeMismatch) return 'Enter an email like name@college.edu.';
  if (el.validity.patternMismatch) return el.dataset.hint;
  if (el.validity.tooShort || (el.minLength > 0 && el.value.trim().length < el.minLength)) return `Use ${el.minLength} characters or more.`;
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
  const bad = [...form.querySelectorAll('.field input,.field select,.field textarea')].filter(el => !el.closest('[hidden]') && !mark(el));
  bad[0]?.focus();
  return !bad.length;
}
document.querySelectorAll('form').forEach(f => f.addEventListener('input', e => { if (e.target.matches('[aria-invalid]')) mark(e.target); }));

/* one action at a time, with its message under the form */
const say = (text, good) => { $('result').textContent = text; $('result').classList.toggle('bad', Boolean(text) && !good); };
let working = false;
async function act(task) {
  if (working) return;
  working = true; say(''); document.body.setAttribute('aria-busy', 'true');
  try { await task(); } catch (e) { say(e.message); }
  finally { working = false; document.body.removeAttribute('aria-busy'); }
}
const onSubmit = (form, task) => form.addEventListener('submit', e => { e.preventDefault(); if (check(form)) act(task); });

/* withdrawing needs a second tap */
function twice(button, question, task) {
  const label = button.textContent; let timer;
  const calm = () => { clearTimeout(timer); button.textContent = label; button.classList.remove('sure'); };
  button.onclick = () => {
    if (button.classList.contains('sure')) { calm(); act(task); return; }
    button.classList.add('sure'); button.textContent = question; timer = setTimeout(calm, 4000);
  };
}

const saved = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
const go = url => location.replace(url);
if ($('logout')) $('logout').onclick = () => act(async () => { await ACCOUNT.logOut(); go('login.html'); });
function showLogout() { $('logout').hidden = false; if ($('swap')) $('swap').hidden = true; }
if ($('google') && ACCOUNT.google) { $('google').hidden = false; $('google').onclick = () => act(() => ACCOUNT.withGoogle(page === 'register' ? 'register.html' + location.search : 'ticket.html')); }

if (page === 'register') {
  const STEPS = ['account', 'you', 'crew', 'idea'], problem = $('problem');
  const query = new URLSearchParams(location.search), asked = query.get('problem'), wanted = trackOf(asked) ? asked : '', editing = query.has('edit');
  const next = 'register.html' + (wanted ? '?problem=' + encodeURIComponent(wanted) : '');   // where the email link returns to
  let email = '', staff = false, size = parseInt(CONFIG.teamSize, 10) || 4;

  const show = (step, focus) => {
    [...STEPS, 'sent'].forEach(id => $(id).hidden = id !== step);
    const now = step === 'sent' ? 0 : STEPS.indexOf(step);
    [...$('stops').children].forEach((li, i) => { li.className = i < now ? 'done' : ''; i === now ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current'); });
    if (focus) { document.querySelector('.ticket').scrollIntoView(); (step === 'sent' ? $('sent').querySelector('.step') : $(step).querySelector('input,select')).focus({ preventScroll: true }); }
  };

  /* one set of boxes for each member */
  function drawPeople() {
    $('people').innerHTML = Array.from({ length: size }, (_, i) => `<fieldset class="person"><legend>Member ${i + 1}</legend><div class="grid">
      <p class="field"><label for="m${i}-name">Full name</label><input id="m${i}-name" autocomplete="off" minlength="2" maxlength="100" required></p>
      <p class="field"><label for="m${i}-roll">Roll number</label><input id="m${i}-roll" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30" pattern="[A-Za-z0-9.\\/ \\-]{4,30}" data-hint="Use letters, digits and dots only." required></p>
      <p class="field"><label for="m${i}-dept">Department</label><input id="m${i}-dept" autocomplete="off" minlength="2" maxlength="100" required></p>
      <p class="field"><label for="m${i}-year">Year</label><select id="m${i}-year" required><option value="">Choose a year</option>${[1, 2, 3, 4, 5, 6].map(y => `<option>${y}</option>`).join('')}</select></p></div></fieldset>`).join('');
  }
  const members = () => Array.from({ length: size }, (_, i) => ({ name: $(`m${i}-name`).value.trim(), roll_number: $(`m${i}-roll`).value.trim(), department: $(`m${i}-dept`).value.trim(), year: $(`m${i}-year`).value }));
  const read = () => ({ name: $('name').value.trim(), team: $('team').value.trim(), problem: problem.value, abstract: $('abstract').value.trim(), members: members() });
  const fill = d => {
    $('name').value = d.name || $('name').value; $('team').value = d.team || ''; problem.value = d.problem || ''; $('abstract').value = d.abstract || '';
    (d.members || []).slice(0, size).forEach((m, i) => { $(`m${i}-name`).value = m.name; $(`m${i}-roll`).value = m.roll_number; $(`m${i}-dept`).value = m.department; $(`m${i}-year`).value = m.year; });
  };
  const refresh = () => {
    document.querySelector('.ticket').classList.remove('punched'); drawStub(read());
    $('count').textContent = `${$('abstract').value.trim().length} of 3,000 characters, at least 50`;
  };
  // kept in this tab only, so a reload does not lose the form. Cleared once the team is registered.
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(read())); } catch {} };

  drawPeople(); fillProblems(problem);
  if (CONFIG.contact) $('privacy-contact').textContent = CONFIG.contact;
  ['you', 'crew', 'idea'].forEach(id => $(id).addEventListener('input', () => { refresh(); if (!editing) keep(); }));
  $('back').onclick = () => { say(''); show('crew', true); };

  onSubmit($('account'), async () => {
    if (!ACCOUNT.connected) return show('you', true);
    email = $('email').value.trim();
    await ACCOUNT.signUp(email, $('password').value, next);
    $('password').value = ''; $('sent-to').textContent = email; show('sent', true);
    if (ACCOUNT.test) { $('notice').hidden = false; $('notice').innerHTML = 'Test backend: no real email is sent. <a href="http://127.0.0.1:54324" target="_blank" rel="noopener">Open the test inbox</a>'; }
  });
  $('resend').onclick = () => act(async () => { await ACCOUNT.resend(email, next); say('Sent again.', true); });

  onSubmit($('you'), async () => {
    if (ACCOUNT.connected) {
      await ACCOUNT.saveProfile({ name: $('name').value, phone: $('phone').value, consent: $('consent').checked });
      if (staff || (await ACCOUNT.home()).team) return go(await ACCOUNT.landing());   // an organiser may have added this team already
    }
    if (!$('m0-name').value) $('m0-name').value = $('name').value.trim();
    show('crew', true); refresh();
  });

  onSubmit($('crew'), async () => {
    const rolls = members().map(m => m.roll_number.toUpperCase().replace(/\s/g, '')), twin = rolls.findIndex((r, i) => rolls.indexOf(r) !== i);
    if (twin > 0) { $(`m${twin}-roll`).focus(); throw new Error(`Members ${rolls.indexOf(rolls[twin]) + 1} and ${twin + 1} have the same roll number.`); }
    show('idea', true);
  });

  onSubmit($('idea'), async () => {
    if (ACCOUNT.connected) { await ACCOUNT.saveTeam(read()); try { sessionStorage.removeItem(KEY); } catch {} return go('ticket.html'); }
    keep();
    document.querySelector('.ticket').classList.add('punched');
    $('result').classList.remove('bad');
    $('result').innerHTML = 'Preview only. You are not registered and nothing was sent. <a href="ticket.html">See the ticket page</a>';
  });

  const start = d => { fill(d); if (wanted) problem.value = wanted; refresh(); };
  if (!ACCOUNT.connected) { start(saved()); show('account'); }
  else act(async () => {
    if (!await ACCOUNT.signedIn()) { start(saved()); show('account'); if (ACCOUNT.linkProblem) say(ACCOUNT.linkProblem + ' Fill in your email and password again.'); return; }
    showLogout();
    const me = await ACCOUNT.home();
    if (me.team_size !== size) { size = me.team_size; drawPeople(); }
    if (me.team) {
      if (!editing || !me.team.can_change) return go('ticket.html');
      $('title').textContent = 'Change your team'; $('finish').textContent = 'Save changes';
      if (me.team.members.length > size) say(`A team has ${size} members now, so only the first ${size} are shown.`);
      fill({ name: me.profile?.full_name, team: me.team.name, problem: me.team.problem_code, abstract: me.team.abstract, members: me.team.members });
      show('crew'); refresh(); return;
    }
    staff = me.roles.includes('admin') || me.roles.includes('evaluator');   // they need their details here, but no team
    if (staff && me.profile) return go(await ACCOUNT.landing());
    start(saved());
    if (me.profile) { $('name').value = me.profile.full_name; if (!$('m0-name').value) $('m0-name').value = me.profile.full_name; }
    if (!staff && !me.registration_open) { $('notice').hidden = false; $('notice').textContent = 'Registration is not open right now, so a team cannot be registered.'; }
    else if (me.cancelled) { $('notice').hidden = false; $('notice').textContent = `Your team ${me.cancelled} was cancelled. You can register again.`; }
    show(me.profile ? 'crew' : 'you'); refresh();
  });
  refresh();
}

if (page === 'login') {
  onSubmit($('login'), async () => {
    if (!ACCOUNT.connected) return say('Accounts are not open yet. Nothing was sent.');
    await ACCOUNT.logIn($('email').value.trim(), $('password').value);
    go(await ACCOUNT.landing());
  });
  if (ACCOUNT.connected) act(async () => { if (await ACCOUNT.signedIn()) go(await ACCOUNT.landing()); });
}

if (page === 'reset') {
  onSubmit($('ask'), async () => {
    if (!ACCOUNT.connected) return say('Accounts are not open yet. Nothing was sent.');
    await ACCOUNT.sendReset($('email').value.trim());
    say('If that email has an account, a link is on its way.', true);
  });
  onSubmit($('change'), async () => { await ACCOUNT.setPassword($('password').value); go(await ACCOUNT.landing()); });
  if (ACCOUNT.connected) act(async () => {
    if (ACCOUNT.linkProblem) return say(ACCOUNT.linkProblem);
    if (ACCOUNT.fromReset && await ACCOUNT.signedIn()) { $('reset-title').textContent = 'Set a new password'; $('ask').hidden = true; $('change').hidden = false; $('password').focus(); }
  });
}

if (page === 'ticket') {
  const STATUS = { confirmed: 'Confirmed', waitlisted: 'On the waiting list' };
  const facts = d => {
    const t = trackOf(d.problem), p = t?.problems.find(([code]) => code === d.problem);
    $('m-name').textContent = d.name || 'Your name';
    $('m-team').textContent = d.team || 'Your team';
    $('m-track').textContent = t ? `${t.no}. ${t.name}` : 'Not chosen yet';
    $('m-problem').textContent = p ? `${p[0]}: ${p[1]}` : 'Not chosen yet';
    $('m-date').textContent = CONFIG.days() ? `${CONFIG.days()}, ${CONFIG.hours()}` : TBA;
    $('m-venue').textContent = CONFIG.venue || TBA;
    drawStub(d);
  };

  function draw(me) {
    const team = me.team;
    facts({ name: me.profile?.full_name, team: `${team.name} (Team ${team.number})`, problem: team.problem_code });
    $('m-status-label').hidden = $('m-status').hidden = false;
    $('m-status').textContent = STATUS[team.status];
    $('m-go').parentElement.hidden = true; $('crew').hidden = false;
    $('needs').textContent = team.status === 'waitlisted' ? 'Every place is taken for now. We will email you if one opens.' : 'Show this code at the check-in desk. One code covers your whole team.';
    $('members').replaceChildren(...team.members.map(m => {
      const li = document.createElement('li'), who = document.createElement('span'), what = document.createElement('small');
      who.textContent = m.name; what.textContent = `${m.roll_number}, ${m.department}, year ${m.year}${m.checked_in_at ? ', checked in' : ''}`;
      li.append(who, what); return li;
    }));
    $('m-abstract').textContent = team.abstract;
    $('changes').hidden = !team.can_change;
    $('qr').hidden = !me.ticket; $('barcode').hidden = Boolean(me.ticket);
    if (me.ticket) {
      const code = qrcode(0, 'M'); code.addData(me.ticket); code.make();
      $('qr').innerHTML = code.createSvgTag({ scalable: true, margin: 4 });
      $('qr').firstElementChild.setAttribute('role', 'img'); $('qr').firstElementChild.setAttribute('aria-label', 'Your check-in code');
      $('short').textContent = (me.ticket.slice(0, 4) + ' ' + me.ticket.slice(4, 8)).toUpperCase();
    }
    $('project').hidden = team.status !== 'confirmed';
    $('checkin').hidden = !me.roles.includes('volunteer');
    $('mark').hidden = true;
    document.querySelector('.ticket').classList.toggle('punched', team.status === 'confirmed');
  }
  const load = async () => {
    const me = await ACCOUNT.home();
    if (!me.team) return go('register.html');
    draw(me);
  };
  const notices = async () => {
    const list = (await ACCOUNT.notices()).filter(n => n.audience !== 'evaluators');
    $('notices').hidden = !list.length;
    $('notice-list').replaceChildren(...list.map(n => {
      const li = document.createElement('li'), title = document.createElement('b'), when = document.createElement('small'), body = document.createElement('p');
      title.textContent = n.title; when.textContent = new Date(n.published_at).toLocaleDateString(undefined, { dateStyle: 'medium' }); body.textContent = n.body;
      li.append(title, when, body); return li;
    }));
  };

  if (!ACCOUNT.connected) {
    const d = saved();
    facts(d);
    if (d.name) { $('m-go').textContent = 'Change my ticket'; document.querySelector('.ticket').classList.add('punched'); }
  } else {
    facts({}); $('m-go').parentElement.hidden = true;
    twice($('leave'), 'Tap again to withdraw', async () => { await ACCOUNT.withdraw(); go('register.html'); });
    act(async () => { if (!await ACCOUNT.signedIn()) return go('login.html'); showLogout(); await load(); await notices(); });
    // an organiser may have changed something while this page was in the background
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('crew').hidden) act(load); });
  }
}

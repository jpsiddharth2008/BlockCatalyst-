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
  if (el.validity.patternMismatch) return 'Use digits only, like 98765 43210.';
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
  const bad = [...form.querySelectorAll('.field input,.field select')].filter(el => !el.closest('[hidden]') && !mark(el));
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

/* leaving or removing someone needs a second tap */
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
  const STEPS = ['account', 'you', 'crew'], problem = $('problem');
  const asked = new URLSearchParams(location.search).get('problem');
  const wanted = trackOf(asked) ? asked : '';
  const next = 'register.html' + (wanted ? '?problem=' + encodeURIComponent(wanted) : '');   // where the email link returns to
  const crew = $('crew'), joining = () => crew.elements.how.value === 'join';
  let colleges = [], email = '';

  const show = (step, focus) => {
    [...STEPS, 'sent'].forEach(id => $(id).hidden = id !== step);
    const now = step === 'sent' ? 0 : STEPS.indexOf(step);
    [...$('stops').children].forEach((li, i) => { li.className = i < now ? 'done' : ''; i === now ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current'); });
    if (focus) (step === 'sent' ? $('sent').querySelector('.step') : $(step).querySelector('input:not([type=radio])')).focus();
  };
  const read = () => ({ name: $('name').value.trim(), team: joining() ? 'Joining a team' : $('team').value.trim(), problem: joining() ? '' : problem.value });
  const refresh = () => { document.querySelector('.ticket').classList.remove('punched'); drawStub(read()); };

  fillProblems(problem); problem.value = wanted;
  if (CONFIG.contact) $('privacy-contact').textContent = CONFIG.contact;
  crew.addEventListener('change', e => {
    if (e.target.name === 'how') { $('start-team').hidden = joining(); $('join-team').hidden = !joining(); say(''); }
  });
  $('you').addEventListener('input', refresh); crew.addEventListener('input', refresh); crew.addEventListener('change', refresh);

  onSubmit($('account'), async () => {
    if (!ACCOUNT.connected) return show('you', true);
    email = $('email').value.trim();
    await ACCOUNT.signUp(email, $('password').value, next);
    $('password').value = ''; $('sent-to').textContent = email; show('sent', true);
  });
  $('resend').onclick = () => act(async () => { await ACCOUNT.resend(email, next); say('Sent again.', true); });

  onSubmit($('you'), async () => {
    if (ACCOUNT.connected) {
      const typed = $('college').value.trim(), match = colleges.find(c => c.name.toLowerCase() === typed.toLowerCase());
      await ACCOUNT.saveProfile({ name: $('name').value, phone: $('phone').value, course: $('course').value, year: $('year').value,
        collegeId: match ? match.id : null, collegeOther: match ? null : typed, consent: $('consent').checked });
    }
    show('crew', true);
  });

  onSubmit(crew, async () => {
    if (ACCOUNT.connected) {
      if (joining()) await ACCOUNT.joinTeam($('code').value);
      else {
        await ACCOUNT.createTeam($('team').value);
        // The team exists now. If only the problem fails to save, it can be chosen on the ticket page.
        if (problem.value) await ACCOUNT.chooseProblem(problem.value).catch(() => {});
      }
      return go('ticket.html');
    }
    // preview only: keeps the visible ticket text in this tab, never the email, phone or password
    try { sessionStorage.setItem(KEY, JSON.stringify(read())); } catch {}
    document.querySelector('.ticket').classList.add('punched');
    $('result').classList.remove('bad');
    $('result').innerHTML = 'Preview only. You are not registered and nothing was sent. <a href="ticket.html">See the ticket page</a>';
  });

  if (!ACCOUNT.connected) {
    const old = saved();   // coming back from "Change my ticket"
    $('name').value = old.name || '';
    if (old.team && old.team !== 'Joining a team') $('team').value = old.team;
    if (!wanted) problem.value = old.problem || '';
    show('account');
  } else act(async () => {
    if (!await ACCOUNT.signedIn()) { show('account'); if (ACCOUNT.linkProblem) say(ACCOUNT.linkProblem + ' Fill in your email and password again.'); return; }
    showLogout();
    const me = await ACCOUNT.home();
    if (me.team) return go('ticket.html');
    if (me.profile) { $('name').value = me.profile.full_name; show('crew'); }
    else {
      show('you');
      colleges = await ACCOUNT.colleges();
      $('colleges').append(...colleges.map(c => new Option(c.name)));
    }
    refresh();
  });
  drawStub(read());
}

if (page === 'login') {
  onSubmit($('login'), async () => {
    if (!ACCOUNT.connected) return say('Accounts are not open yet. Nothing was sent.');
    await ACCOUNT.logIn($('email').value.trim(), $('password').value);
    go('ticket.html');
  });
  if (ACCOUNT.connected) act(async () => { if (await ACCOUNT.signedIn()) go('ticket.html'); });
}

if (page === 'reset') {
  onSubmit($('ask'), async () => {
    if (!ACCOUNT.connected) return say('Accounts are not open yet. Nothing was sent.');
    await ACCOUNT.sendReset($('email').value.trim());
    say('If that email has an account, a link is on its way.', true);
  });
  onSubmit($('change'), async () => { await ACCOUNT.setPassword($('password').value); go('ticket.html'); });
  if (ACCOUNT.connected) act(async () => {
    if (ACCOUNT.linkProblem) return say(ACCOUNT.linkProblem);
    if (ACCOUNT.fromReset && await ACCOUNT.signedIn()) { $('reset-title').textContent = 'Set a new password'; $('ask').hidden = true; $('change').hidden = false; $('password').focus(); }
  });
}

if (page === 'ticket') {
  const STATUS = { forming: 'Not confirmed yet', confirmed: 'Confirmed', waitlisted: 'On the waiting list', cancelled: 'Cancelled' };
  const facts = d => {
    const t = trackOf(d.problem), p = t?.problems.find(([code]) => code === d.problem);
    $('m-name').textContent = d.name || 'Your name';
    $('m-team').textContent = d.team || 'Your team';
    $('m-track').textContent = t ? `${t.no}. ${t.name}` : 'Not chosen yet';
    $('m-problem').textContent = p ? `${p[0]}: ${p[1]}` : 'Not chosen yet';
    $('m-date').textContent = CONFIG.start ? new Date(CONFIG.start).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' }) : TBA;
    $('m-venue').textContent = CONFIG.venue || TBA;
    drawStub(d);
  };

  /* what still stands between this team and its tickets */
  const missing = (me, team) => {
    if (me.team_min == null || me.team_max == null) return 'Team size is to be announced. You can confirm once it is.';
    const people = team.members.length, list = [];
    if (people < me.team_min) list.push(`${me.team_min - people} more ${me.team_min - people === 1 ? 'person' : 'people'}`);
    if (!team.problem_code) list.push('a problem statement');
    return list.length ? `Before you confirm, your team needs ${list.join(' and ')}.` : '';
  };

  function draw(me) {
    const team = me.team, lead = team.is_leader, open = team.can_change && team.status !== 'cancelled';
    facts({ name: me.profile?.full_name, team: team.name, problem: team.problem_code });
    $('m-status-label').hidden = $('m-status').hidden = false;
    $('m-status').textContent = STATUS[team.status] + (me.checked_in_at ? ', checked in' : '');
    $('m-go').parentElement.hidden = true; $('crew').hidden = false;

    $('members').replaceChildren(...team.members.map(m => {
      const li = document.createElement('li'), who = document.createElement('span');
      who.textContent = m.name + (m.is_me ? ' (you)' : '') + (m.is_leader ? ', leader' : '');
      li.append(who);
      if (lead && !m.is_me && open) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'plain'; b.textContent = 'Remove'; b.setAttribute('aria-label', 'Remove ' + m.name);
        twice(b, 'Tap again to remove', change(() => ACCOUNT.removeMember(m.user_id))); li.append(b);
      }
      return li;
    }));
    $('invite').hidden = !open || !team.invite_code || (me.team_max != null && team.members.length >= me.team_max);
    $('code').textContent = team.invite_code || ''; $('new-code').hidden = !lead;
    $('pick').hidden = !(lead && me.registration_open && team.status !== 'cancelled');
    $('problem').value = team.problem_code || '';

    const forming = team.status === 'forming', gap = missing(me, team);
    $('needs').textContent = team.status === 'cancelled' ? 'This team was cancelled. Leave it to start or join another.'
      : team.status === 'waitlisted' ? 'Your team is on the waiting list. We will email you if a place opens.'
      : !forming ? '' : !me.registration_open ? 'Registration is closed, so this team cannot be confirmed.'
      : gap || (lead ? 'Your team is ready to confirm.' : 'Your team is ready. Your leader can confirm it.');
    $('confirm').hidden = !(lead && forming && me.registration_open); $('confirm').disabled = Boolean(gap);
    $('leave').hidden = !(open || team.status === 'cancelled');

    $('qr').hidden = !me.ticket; $('barcode').hidden = Boolean(me.ticket);
    if (me.ticket) {
      const code = qrcode(0, 'M'); code.addData(me.ticket); code.make();
      $('qr').innerHTML = code.createSvgTag({ scalable: true, margin: 4 });
      $('qr').firstElementChild.setAttribute('role', 'img'); $('qr').firstElementChild.setAttribute('aria-label', 'Your check-in code');
    }
    $('mark').hidden = true;
    document.querySelector('.ticket').classList.toggle('punched', team.status === 'confirmed');
  }
  const load = async () => {
    const me = await ACCOUNT.home();
    if (!me.team) return go('register.html');
    draw(me);
  };
  const change = task => async () => { await task(); await load(); };

  if (!ACCOUNT.connected) {
    const d = saved();
    facts(d);
    if (d.name) { $('m-go').textContent = 'Change my ticket'; document.querySelector('.ticket').classList.add('punched'); }
  } else {
    facts({}); $('m-go').parentElement.hidden = true;
    fillProblems($('problem'));
    $('problem').onchange = () => $('problem').value && act(change(() => ACCOUNT.chooseProblem($('problem').value)));
    $('copy').onclick = () => act(async () => {
      try { await navigator.clipboard.writeText($('code').textContent); } catch { throw new Error('Copying is blocked here. Select the code and copy it.'); }
      say('Code copied.', true);
    });
    $('new-code').onclick = () => act(async () => { await change(ACCOUNT.newCode)(); say('New code made. The old one no longer works.', true); });
    $('confirm').onclick = () => act(change(ACCOUNT.confirmTeam));
    twice($('leave'), 'Tap again to leave', change(ACCOUNT.leaveTeam));
    act(async () => { if (!await ACCOUNT.signedIn()) return go('login.html'); showLogout(); await load(); });
    // teammates may have joined while this page was in the background
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('crew').hidden) act(load); });
  }
}

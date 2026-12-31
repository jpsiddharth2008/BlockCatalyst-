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
    register: 'Preview. Registration is not connected here, and nothing is sent.',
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

/* on phones one team member is open at a time. This opens the one a box belongs to, then goes to the box. */
function openMember(box) {
  document.querySelectorAll('.person').forEach(p => {
    const boxes = [...p.querySelectorAll('input,select')], done = boxes.every(el => !problemWith(el)), open = p === box;
    p.classList.toggle('folded', !open); p.classList.toggle('done', done);
    p.querySelector('.who').textContent = open ? '' : done ? `${boxes[0].value.trim()}, ${boxes[1].value.trim()}` : boxes.some(el => el.value) ? 'Not finished' : 'Not filled in';
    p.querySelector('.fold').textContent = done ? 'Change' : 'Fill in';
    p.querySelector('.fold').setAttribute('aria-label', `${done ? 'Change' : 'Fill in'} ${p.querySelector('legend b').textContent.toLowerCase()}`);
  });
}
const unfinished = () => [...document.querySelectorAll('.person')].find(p => [...p.querySelectorAll('input,select')].some(problemWith));
const reach = el => { const p = el.closest('.person'); if (p) openMember(p); el.focus(); };

/* the messages beside each box come from forms.js */
function check(form) {
  const bad = [...form.querySelectorAll('.field input,.field select,.field textarea')].filter(el => !el.closest('[hidden]') && !mark(el));
  if (bad[0]) reach(bad[0]);
  return !bad.length;
}

/* one action at a time, with its message under the form */
const say = (text, good) => { $('result').textContent = text; $('result').classList.toggle('bad', Boolean(text) && !good); };
const loaded = () => { if ($('loading')) $('loading').hidden = true; };
let working = false;
async function act(task) {
  if (working) return;
  working = true; say(''); document.body.setAttribute('aria-busy', 'true');
  const calm = busy();
  try { await task(); } catch (e) { loaded(); say(e.message); }
  finally { working = false; calm(); document.body.removeAttribute('aria-busy'); }
}
const onSubmit = (form, task) => form.addEventListener('submit', e => { e.preventDefault(); if (check(form)) act(task); });

const saved = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
const go = url => location.replace(url);
if ($('google') && ACCOUNT.google) { $('google').hidden = false; $('google').onclick = () => act(() => ACCOUNT.withGoogle(page === 'register' ? 'register.html' + location.search : 'team.html')); }

if (page === 'register') {
  const STEPS = ['account', 'you', 'crew', 'idea', 'check'], problem = $('problem');
  const query = new URLSearchParams(location.search), asked = query.get('problem'), wanted = trackOf(asked) ? asked : '', editing = query.has('edit');
  let email = '', role = { judge: 'judge', volunteer: 'volunteer', admin: 'admin' }[query.get('staff')], staff = Boolean(role), reviewing = false, size = parseInt(CONFIG.teamSize, 10) || 4;
  const next = 'register.html' + (role ? '?staff=' + role : wanted ? '?problem=' + encodeURIComponent(wanted) : '');   // where the email link returns to

  const show = (step, focus) => {
    loaded();
    if (step === 'check') { reviewing = true; drawSummary(); }
    if (step === 'crew') openMember(unfinished());
    [...STEPS, 'sent', 'waiting', 'staff-done'].forEach(id => $(id).hidden = id !== step);
    const now = step === 'sent' ? 0 : step === 'staff-done' ? 9 : STEPS.indexOf(step);
    $('stops').hidden = step === 'waiting';
    [...$('stops').children].forEach((li, i) => { li.className = i < now ? 'done' : ''; i === now ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current'); });
    if (focus) { document.querySelector('.ticket').scrollIntoView(); ($(step).querySelector('.step') || $(step).querySelector('input,select')).focus({ preventScroll: true }); }
  };

  /* one set of boxes for each member */
  function drawPeople() {
    $('people').innerHTML = Array.from({ length: size }, (_, i) => `<fieldset class="person"><legend><b>Member ${i + 1}</b> <span class="who"></span></legend><button type="button" class="link fold">Fill in</button><div class="grid">
      <p class="field"><label for="m${i}-name">Full name</label><input id="m${i}-name" autocomplete="off" minlength="2" maxlength="100" data-letters="name" required></p>
      <p class="field"><label for="m${i}-roll">Roll number</label><input id="m${i}-roll" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30" pattern="[A-Za-z0-9.\\/ \\-]{4,30}" data-hint="Use letters, digits and dots only." required></p>
      <p class="field"><label for="m${i}-dept">Department</label><input id="m${i}-dept" autocomplete="off" minlength="2" maxlength="100" data-letters="department" required></p>
      <p class="field"><label for="m${i}-year">Year</label><select id="m${i}-year" required><option value="">Choose a year</option>${[1, 2, 3, 4, 5, 6].map(y => `<option>${y}</option>`).join('')}</select></p></div>${i === 0 && size > 1 ? '<button type="button" class="link copy" id="copy">Use this department and year for everyone</button>' : ''}${i < size - 1 ? '<button type="button" class="plain next">Next member</button>' : ''}</fieldset>`).join('');
    document.querySelectorAll('.size').forEach(el => { el.textContent = size; });
    openMember(document.querySelector('.person'));
  }
  const members = () => Array.from({ length: size }, (_, i) => ({ name: $(`m${i}-name`).value.trim(), roll_number: $(`m${i}-roll`).value.trim(), department: $(`m${i}-dept`).value.trim(), year: $(`m${i}-year`).value }));
  const read = () => ({ name: $('name').value.trim(), phone: $('phone').value.trim(), team: $('team').value.trim(), problem: problem.value, abstract: $('abstract').value.trim(), members: members() });
  const fill = d => {
    $('name').value = d.name || $('name').value; $('phone').value = d.phone || $('phone').value; $('team').value = d.team || ''; problem.value = d.problem || ''; $('abstract').value = d.abstract || '';
    (d.members || []).slice(0, size).forEach((m, i) => { $(`m${i}-name`).value = m.name; $(`m${i}-roll`).value = m.roll_number; $(`m${i}-dept`).value = m.department; $(`m${i}-year`).value = m.year; });
  };
  const refresh = () => {
    document.querySelector('.ticket').classList.remove('punched'); drawStub(read()); aboutProblem();
    $('count').textContent = `${$('abstract').value.trim().length} of 3,000 characters, at least 50`;
  };
  const chosen = () => trackOf(problem.value)?.problems.find(([code]) => code === problem.value);
  const make = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text }, more);
  function aboutProblem() {
    const p = chosen(); $('about-problem').hidden = !p;
    if (p) $('about-problem').replaceChildren(make('b', p[1]), make('p', p[2] || 'The full description is to be announced.'));
  }
  /* everything in one place, with a way back to each part */
  function drawSummary() {
    const d = read(), p = chosen();
    const part = (title, step, rows) => {
      const box = make('section', ''), head = make('div', '', { className: 'part' }), list = make('dl', '');
      head.append(make('h3', title), make('button', 'Change', { type: 'button', className: 'link', onclick: () => { say(''); show(step, true); } }));
      head.lastChild.setAttribute('aria-label', `Change: ${title}`);
      rows.forEach(([k, v]) => list.append(make('dt', k), make('dd', v || 'Missing'))); box.append(head, list); return box;
    };
    $('summary').replaceChildren(part('Contact person', 'you', [['Name', d.name], ['Phone', d.phone]]),
      part(`Team ${d.team}`, 'crew', d.members.map((m, i) => [`Member ${i + 1}`, `${m.name}\n${m.roll_number}, ${m.department}, year ${m.year}`])),
      part('Idea', 'idea', [['Problem', p && `${short(p[0])}: ${p[1]}`], ['Abstract', d.abstract]]));
  }
  // kept in this tab only, so a reload does not lose the form. Cleared once the team is registered.
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(read())); } catch {} };

  if (innerWidth <= 700) $('ready').open = false;   // on phones the boxes come first
  drawPeople(); fillProblems(problem);
  if (CONFIG.contact) $('privacy-contact').textContent = CONFIG.contact;
  ['you', 'crew', 'idea'].forEach(id => $(id).addEventListener('input', () => { refresh(); if (!editing) keep(); }));
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { say(''); show(b.dataset.back, true); });
  $('people').addEventListener('click', e => {
    const mine = e.target.closest('.person');
    if (e.target.matches('.fold')) { openMember(mine); return mine.querySelector('input').focus(); }
    if (e.target.matches('.next')) {
      const wrong = [...mine.querySelectorAll('input,select')].filter(el => !mark(el))[0];
      if (wrong) return wrong.focus();
      const to = mine.nextElementSibling; openMember(to); to.scrollIntoView({ block: 'start' }); return to.querySelector('input').focus({ preventScroll: true });
    }
    if (e.target.id !== 'copy') return;
    const boxes = [$('m0-dept'), $('m0-year')]; if (!boxes.map(mark).every(Boolean)) return boxes.find(b => b.matches('[aria-invalid]')).focus();
    for (let i = 1; i < size; i++) for (const k of ['dept', 'year']) { $(`m${i}-${k}`).value = $(`m0-${k}`).value; mark($(`m${i}-${k}`)); }
    if (!editing) keep(); say(`Copied to members 2 to ${size}.`, true);
  });

  /* visitors before the opening date or after the closing date: what to have ready, not a form that cannot be finished */
  const wait = (text, member) => {
    $('waiting-text').textContent = text; $('waiting-contact').innerHTML = contactLink(); $('waiting-login').hidden = Boolean(member);
    show('waiting'); $('stub').querySelectorAll('.for-team').forEach(el => { el.hidden = true; });
  };
  const signup = CONFIG.registration();
  /* judges, volunteers and admins only make an account here. An admin then gives them their role. */
  const finishStaff = async () => {
    await ACCOUNT.logOut();
    $('staff-next').textContent = `Now ask an admin to make you ${{ judge: 'a judge', volunteer: 'a check-in volunteer', admin: 'an admin' }[role]}. Give them the email you used here. After that you can log in.`;
    $('staff-login').href = `${role}-login.html`; $('staff-login').textContent = `Go to ${role} log in`; $('staff-note').hidden = true; show('staff-done', true);
  };
  if (role) {
    $('title').textContent = `Create ${role === 'admin' ? 'an' : 'a'} ${role} account`; document.title = `Create an account · BlockCatalyst`;
    $('staff-note').hidden = false; $('staff-note').textContent = 'For organisers only, no team needed. Students register a team instead.';
    $('staff-note').append(' ', make('a', 'Student registration', { href: 'register.html' }));
    $('ready').hidden = true; $('you-note').textContent = 'So that the organisers can reach you.'; $('consent-text').textContent = 'I agree to the privacy note.';
    $('stops').replaceChildren(make('li', 'Email'), make('li', 'You')); $('s-top').textContent = 'Organisers';
    $('stub').querySelectorAll('.for-team,.big').forEach(el => { el.hidden = true; });
    document.querySelector('#account .end a').href = `${role}-login.html`; document.querySelector('#account .end span').firstChild.textContent = 'Already have an account? ';
    document.querySelector('#sent a').href = `${role}-login.html`;
  }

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
      if (role) return finishStaff();
      if (!editing && (staff || (await ACCOUNT.home()).team)) return go(await ACCOUNT.landing());   // an organiser may have added this team already
    }
    if (!$('m0-name').value) $('m0-name').value = $('name').value.trim();
    if (role) return say('Preview only. Nothing was sent.', true);
    show(reviewing ? 'check' : 'crew', true); refresh();
    if (editing) say('Your name and phone are saved.', true);
  });

  onSubmit($('crew'), async () => {
    const rolls = members().map(m => m.roll_number.toUpperCase().replace(/\s/g, '')), twin = rolls.findIndex((r, i) => rolls.indexOf(r) !== i);
    if (twin > 0) { reach($(`m${twin}-roll`)); throw new Error(`Members ${rolls.indexOf(rolls[twin]) + 1} and ${twin + 1} have the same roll number.`); }
    show(reviewing ? 'check' : 'idea', true);
  });

  onSubmit($('idea'), async () => show('check', true));

  onSubmit($('check'), async () => {
    if (ACCOUNT.connected) { await ACCOUNT.saveTeam(read()); try { sessionStorage.removeItem(KEY); } catch {} return go(`team.html?${editing ? 'saved' : 'new'}`); }
    keep();
    document.querySelector('.ticket').classList.add('punched');
    $('result').classList.remove('bad');
    $('result').innerHTML = 'Preview only. You are not registered and nothing was sent. <a href="ticket.html">See the ticket page</a>';
  });

  const start = d => { fill(d); if (wanted) problem.value = wanted; refresh(); };
  if (!ACCOUNT.connected) { start(saved()); if (role || signup.state === 'open') show('account'); else { $('notice').hidden = true; wait(signup.text); } }
  else act(async () => {
    if (!await ACCOUNT.signedIn()) {
      start(saved());
      if (!role && signup.state !== 'open') return wait(signup.text);
      show('account');
      if (signup.test && !role) { $('notice').hidden = false; $('notice').textContent = signup.text; }
      if (ACCOUNT.linkProblem) say(ACCOUNT.linkProblem + ' Fill in your email and password again.');
      return;
    }
    const me = await ACCOUNT.home();
    if (me.team_size !== size) { size = me.team_size; drawPeople(); }
    if (role && me.roles.length && me.profile) return go(await ACCOUNT.landing());   // already on the staff
    if (role && !me.team) {
      if (me.profile) return finishStaff();
      show('you'); return refresh();
    }
    if (me.team) {
      if (!editing || !me.team.can_change) return go('team.html');
      $('title').textContent = 'Change your team'; $('finish').textContent = 'Save changes'; $('finish').dataset.busy = 'Saving…'; $('leave-edit').hidden = false;
      $('check-note').textContent = 'Changes to the team and idea are kept when you press Save changes.';
      if (me.team.members.length > size) say(`A team has ${size} members now, so only the first ${size} are shown.`);
      $('consent').checked = Boolean(me.profile);
      fill({ name: me.profile?.full_name, phone: me.profile?.phone, team: me.team.name, problem: me.team.problem_code, abstract: me.team.abstract, members: me.team.members });
      show('check'); refresh(); return;
    }
    staff = me.roles.includes('admin') || me.roles.includes('evaluator');   // they need their details here, but no team
    if (staff && me.profile) return go(await ACCOUNT.landing());
    start(saved());
    if (me.profile) { $('name').value = me.profile.full_name; $('phone').value = me.profile.phone; $('consent').checked = true; if (!$('m0-name').value) $('m0-name').value = me.profile.full_name; }
    if (!staff && !me.registration_open) return wait(signup.state === 'open' ? 'Registration is not open right now.' : signup.text, true);
    if (me.cancelled) {
      $('notice').hidden = false; $('notice').textContent = me.can_restore ? `You withdrew your team ${me.cancelled}. ` : `Your team ${me.cancelled} was cancelled. You can register again.`;
      if (me.can_restore) $('notice').append(make('button', 'Bring it back', { type: 'button', className: 'link', onclick: () => act(async () => { await ACCOUNT.restore(); go('team.html?back'); }) }));
    }
    show(me.profile ? 'crew' : 'you'); refresh();
  });
  refresh();
}

if (page === 'login') {
  // student, judge, volunteer and admin each have a page. The database, not the page, decides what an account may do.
  const as = document.body.dataset.for, LOGINS = { student: ['login.html', 'a student'], judge: ['judge-login.html', 'a judge'], volunteer: ['volunteer-login.html', 'a volunteer'], admin: ['admin-login.html', 'an admin'] };
  const answer = (text, to, words) => { say(text); $('result').append(Object.assign(document.createElement('a'), { href: to, textContent: words })); };
  const wanted = new URLSearchParams(location.search).get('next');   // landing() accepts only the person's own pages
  onSubmit($('login'), async () => {
    if (!ACCOUNT.connected) return say('Accounts are not open yet. Nothing was sent.');
    await ACCOUNT.logIn($('email').value.trim(), $('password').value);
    const me = await ACCOUNT.home();
    if (me.logins.includes(as)) return go(await ACCOUNT.landing(wanted, as));
    // a right password on the wrong page: nobody stays logged in, and the way to the right page is shown
    await ACCOUNT.logOut();
    $('password').value = '';
    answer(`This is not ${LOGINS[as][1]} account${as !== 'student' && !me.team && !me.roles.length ? ' yet. If you have just signed up, ask an admin to give you your role. ' : '. '}`, LOGINS[me.logins[0]][0], `Go to ${me.logins[0]} log in`);
  });
  if (ACCOUNT.connected) act(async () => {
    if (!await ACCOUNT.signedIn()) return;
    const me = await ACCOUNT.home();
    if (me.logins.includes(as)) return go(await ACCOUNT.landing(wanted, as));
    answer(`You are logged in as ${LOGINS[me.logins[0]][1]} now. Log in here to switch, or `, MENU.button()[0], MENU.button()[1].toLowerCase());
  });
}

if (page === 'reset') {
  const from = document.referrer.match(/\/((judge|volunteer|admin)-login\.html)/);   // back to the login page they came from
  if (from) document.querySelector('#ask a').href = from[1];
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
    const team = me.team; loaded(); document.querySelector('.ticket').classList.remove('waiting');
    facts({ name: me.profile?.full_name, team: `${team.name} (Team ${team.number})`, problem: team.problem_code });
    $('m-status-label').hidden = $('m-status').hidden = false;
    $('m-status').textContent = STATUS[team.status];
    $('m-go').parentElement.hidden = true; $('back').hidden = false;
    $('needs').textContent = team.status === 'waitlisted' ? 'Every place is taken for now. This page will show your ticket if one opens.' : 'Show this code at the check-in desk. One code covers your whole team.';
    $('qr').hidden = !me.ticket; $('barcode').hidden = Boolean(me.ticket);
    if (me.ticket) {
      const code = qrcode(0, 'M'); code.addData(me.ticket); code.make();
      $('qr').innerHTML = code.createSvgTag({ scalable: true, margin: 4 });
      $('qr').firstElementChild.setAttribute('role', 'img'); $('qr').firstElementChild.setAttribute('aria-label', 'Your check-in code');
      $('short').textContent = (me.ticket.slice(0, 4) + ' ' + me.ticket.slice(4, 8)).toUpperCase();
    }
    $('mark').hidden = true;
    document.querySelector('.ticket').classList.toggle('punched', team.status === 'confirmed');
  }
  const load = async () => {
    const me = await ACCOUNT.home();
    if (!me.team) return go('register.html');
    draw(me);
  };
  if (!ACCOUNT.connected) {
    const d = saved();
    facts(d); loaded(); document.querySelector('.ticket').classList.remove('waiting');
    if (d.name) { $('m-go').textContent = 'Change my ticket'; document.querySelector('.ticket').classList.add('punched'); }
  } else {
    facts({}); $('m-go').parentElement.hidden = true;
    act(async () => { if (!await ACCOUNT.signedIn()) return go(MENU.loginFor('ticket.html')); await load(); });
    // an organiser may have changed something while this page was in the background
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('back').hidden) act(load); });
  }
}

MENU.ready();   // every form above is listening now

// Shared by the admin, judge, check-in and project pages.
const $ = id => document.getElementById(id);
const go = url => location.replace(url);

/* h`<b>${name}</b>` builds HTML and makes everything inside ${} safe. Always use it for text people typed. */
class Html { constructor(text) { this.text = text; } toString() { return this.text; } }
const put = v => Array.isArray(v) ? v.map(put).join('') : v instanceof Html ? v.text : v == null || v === false ? '' : String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const h = (parts, ...values) => new Html(parts.reduce((all, p, i) => all + p + (i < values.length ? put(values[i]) : ''), ''));

const when = d => d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const plain = n => n == null ? '' : String(+(+n).toFixed(2));

/* one action at a time. Its message sits at the bottom of the screen: good news fades, problems stay. */
let working = false, fade;
function say(text, good) {
  clearTimeout(fade);
  const box = $('say'); box.textContent = text || ''; box.classList.toggle('bad', Boolean(text) && !good);
  if (good) fade = setTimeout(() => { box.textContent = ''; }, 6000);
}
async function act(task) {
  if (working) return;
  working = true; say(''); document.body.setAttribute('aria-busy', 'true');
  const calm = busy(), slow = setTimeout(() => { if (!$('say').textContent && $('loading').hidden) say('Loading…', true); }, 400);
  try { await task(); if ($('say').textContent === 'Loading…') say(''); } catch (e) { $('loading').hidden = true; say(e.message); }
  finally { working = false; clearTimeout(slow); calm(); document.body.removeAttribute('aria-busy'); }
}
/* things that are hard to undo need a second tap. True on the second one. */
function sure(button, question) {
  if (button.classList.contains('sure')) { button.calm(); return true; }
  const label = button.textContent, timer = setTimeout(() => button.calm(), 5000);
  button.calm = () => { clearTimeout(timer); button.textContent = label; button.classList.remove('sure'); };
  button.classList.add('sure'); button.textContent = question; return false;
}
/* PDFs are private: each opening makes a link that works for ten minutes */
function openFile(path) {
  const tab = window.open('', '_blank');   // opened first, or the browser blocks it
  act(async () => { try { const url = await ACCOUNT.fileLink(path); if (tab) { tab.opener = null; tab.location = url; } else location.href = url; } catch (e) { tab?.close(); throw e; } });
}

/* unsaved project text kept on this device by submit.js */
const DRAFT = 'bc-project-';
const forgetDrafts = () => { try { Object.keys(localStorage).filter(k => k.startsWith(DRAFT)).forEach(k => localStorage.removeItem(k)); } catch {} };
$('logout').onclick = () => act(async () => { forgetDrafts(); await ACCOUNT.logOut(); go('login.html'); });
const gate = html => { $('gate').innerHTML = html; $('gate').hidden = false; $('loading').hidden = true; };

/* who may open this page. The database checks again on every request; this only shows the right screen. */
async function enter(need) {
  if (!ACCOUNT.connected) { gate(h`<h1>Not open yet</h1><p>Accounts are not connected here, so there is nothing to show.</p>`); return null; }
  if (!await ACCOUNT.signedIn()) { go('login.html'); return null; }
  const me = await ACCOUNT.home(), is = r => me.roles.includes(r);
  $('logout').hidden = false;
  const pages = [is('admin') && ['admin.html', 'Admin'], is('evaluator') && ['score.html', 'Judge'], (is('volunteer') || is('admin')) && ['checkin.html', 'Check-in'], me.team && ['ticket.html', 'Our ticket']];
  $('other').innerHTML = h`${pages.filter(p => p && !location.pathname.endsWith(p[0])).map(([to, name]) => h`<a href="${to}">${name}</a>`)}`;
  const allowed = need === 'team' ? me.team : need === 'volunteer' ? is('volunteer') || is('admin') : is(need);
  if (!allowed) {
    gate(need === 'team' ? h`<h1>No team yet</h1><p>Register your team first.</p><p class="end"><a class="ticket-btn" href="register.html">Get your ticket</a></p>`
      : h`<h1>This page is not yours</h1><p>It is for ${{ admin: 'admins', evaluator: 'evaluators', volunteer: 'check-in volunteers' }[need]}. If that is you, ask an admin to give you the role.</p><p class="end"><a class="ticket-btn" href="ticket.html">Our ticket</a></p>`);
    return null;
  }
  if (need === 'admin' || (need === 'volunteer' && !is('volunteer'))) await authenticator();
  $('gate').hidden = true; $('inside').hidden = false;
  return me;
}

/* admins also enter a code from an app on their phone */
async function authenticator() {
  const step = await ACCOUNT.codeStep();
  if (step === 'done') return;
  const setup = step === 'setup' ? await ACCOUNT.startSetup() : null;
  gate(h`<h1>${setup ? 'Set up your code' : 'Enter your code'}</h1>
    ${setup ? h`<p>Admins need a second step to log in. Open an authenticator app on your phone, such as Google Authenticator, and scan this.</p>
      <img class="setup" src="${setup.picture}" alt="Code to scan with your authenticator app" width="200" height="200">
      <details><summary>I can’t scan it</summary><p>Type this into the app instead: <b class="secret">${setup.secret}</b></p></details>` : h`<p>Open your authenticator app and type the code for BlockCatalyst.</p>`}
    <form id="code-form"><label>6-digit code<input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" required></label><p class="end"><button class="ticket-btn">Continue</button></p></form>`);
  $('code').focus();
  document.body.removeAttribute('aria-busy');
  await new Promise(done => $('code-form').addEventListener('submit', async e => {
    e.preventDefault(); say('');
    try { await ACCOUNT.enterCode($('code').value.replace(/\D/g, ''), setup?.id); done(); } catch (x) { say(x.message); $('code').select(); }
  }));
}

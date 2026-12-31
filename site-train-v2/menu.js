// The main menu, the same on every public and team page, and what changes once someone is logged in.
// account.js keeps two things in this browser: the login itself (bc-login) and which pages the person has (bc-who).
// They only decide what is shown here. The database checks every request.
const MENU = (() => {
  const page = location.pathname.split('/').pop() || 'index.html', home = page === 'index.html', box = document.getElementById('menu');
  // the sample pages in demo/ use this file from another folder
  const at = new URL('.', document.currentScript.src).href === new URL('.', location.href).href ? '' : '../site-train-v2/';
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const PAGES = {
    admin: ['admin.html', 'Admin', 'Open admin'], judge: ['score.html', 'Judging', 'Open judging'], checkin: ['checkin.html', 'Check-in', 'Open check-in'],
    team: ['team.html', 'My team', 'Open my team page'], ticket: ['ticket.html', 'Our ticket'], project: ['submit.html', 'Project'],
    register: ['register.html', 'Register', 'Finish registering'], any: ['login.html', 'My page', 'Open my page']
  };
  /* each kind of person has their own login page. This is the one for a private page. */
  const loginFor = file => ({ 'admin.html': 'admin-login.html', 'score.html': 'judge-login.html', 'checkin.html': 'volunteer-login.html' }[file] || 'login.html') + '?next=' + file;
  const signedIn = () => Boolean(read('bc-login'));
  const mine = () => { let list; try { list = JSON.parse(read('bc-who')); } catch {} list = (Array.isArray(list) ? list : []).map(k => PAGES[k]).filter(Boolean); return list.length ? list : [PAGES.any]; };
  /* where the big red button leads: [address, words] */
  const button = () => signedIn() ? [mine()[0][0], mine()[0][2]] : ['register.html', 'Get your ticket'];
  const canRegister = () => !signedIn() || button()[0] === 'register.html';

  /* the red button at the end of the menu: Register, or the person's own first page */
  const link = ([to, name], more = '') => `<a href="${home && to.includes('#') ? to.slice(10) : at + to}"${to === page ? ' aria-current="page"' : ''}${more}>${name}</a>`;
  const set = on => { const nav = box.querySelector('nav'), b = box.querySelector('.open-menu'); nav.classList.toggle('shown', on); b.setAttribute('aria-expanded', on); b.textContent = on ? 'Close' : 'Menu'; };
  let drawn;
  function draw() {
    const now = signedIn() + (read('bc-who') || ''); if (now === drawn) return; drawn = now;
    if (box) {
      const event = [['index.html', 'Home'], ['index.html#tracks', 'Tracks'], ['index.html#timeline', 'Timeline'], ['index.html#judging', 'Judging']], rules = ['index.html#faq', 'Rules and FAQ'];
      const [first, ...others] = signedIn() ? mine() : [['register.html', 'Register']];
      const links = signedIn() ? [...others, ...event, rules] : [...event, ['index.html#prizes', 'Prizes'], rules, ['about.html', 'About'], ['b-rig.html', 'B-RIG']];
      box.innerHTML = `<a class="home" href="${at}index.html">Block<span>Catalyst</span></a>
        <button class="open-menu" type="button" aria-expanded="false" aria-controls="links">Menu</button>
        <nav id="links" aria-label="Main">${links.map(l => link(l)).join('')}${signedIn() ? '<button class="link small" type="button" data-logout>Log out</button>' : link(['login.html', 'Log in'], ' class="small"')}</nav>
        ${link(first, ' class="go"')}
        ${signedIn() ? '<button class="link" id="logout" type="button" data-busy="Logging out…">Log out</button>' : link(['login.html', 'Log in'], ' id="login-link"')}`;
      here(); fit();
    }
    buttons();
  }
  /* fold the links behind the Menu button when they do not fit in one row */
  function fit() {
    if (!box) return;
    box.classList.remove('slim');
    box.classList.toggle('slim', innerWidth <= 1120 || box.scrollWidth > box.clientWidth);
  }
  addEventListener('resize', fit);
  document.fonts.ready.then(fit);

  /* on the home page, mark the part being read */
  let part = 'top';
  function here() {
    if (!home) return;
    box.classList.toggle('name-below', part === 'top');   // the big name is on screen, so the small one waits
    box.querySelectorAll('nav a').forEach(a => { const on = a.hash ? a.hash === '#' + part : part === 'top' && a.getAttribute('href').endsWith('index.html'); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
  }
  if (home) document.addEventListener('DOMContentLoaded', () => {
    const see = new IntersectionObserver(all => { for (const e of all) if (e.isIntersecting) { part = e.target.matches('.hero,.about') ? 'top' : e.target.id; here(); } }, { rootMargin: '-35% 0px -64% 0px' });
    document.querySelectorAll('.hero,main>section').forEach(s => see.observe(s));
  });
  function buttons() {
    const [to, words] = button();
    document.querySelectorAll('[data-mine]').forEach(a => { a.href = to; a.textContent = words; });
    document.querySelectorAll('[data-visitor]').forEach(a => { a.hidden = signedIn(); });
  }

  async function leave() {
    // a page with unsaved work can say no
    if (!dispatchEvent(new Event('leaving', { cancelable: true }))) return;
    let token; try { token = JSON.parse(read('bc-login')).access_token; } catch {}
    try {
      Object.keys(localStorage).filter(k => k === 'bc-login' || k === 'bc-who' || k.startsWith('bc-project-')).forEach(k => localStorage.removeItem(k));
      sessionStorage.removeItem('bc-preview-ticket');
    } catch {}
    // this browser has forgotten the login already; the server is told too, without keeping anyone waiting
    if (token) await Promise.race([new Promise(r => setTimeout(r, 800)),
      fetch(`${CONFIG.accounts.url}/auth/v1/logout?scope=local`, { method: 'POST', keepalive: true, headers: { apikey: CONFIG.accounts.key, Authorization: `Bearer ${token}` } }).catch(() => {})]);
    location.assign(at + 'index.html');
  }

  document.addEventListener('click', e => {
    if (e.target.closest?.('#logout,[data-logout]')) return leave();
    if (!box) return;
    if (e.target.closest?.('.open-menu')) set(!box.querySelector('nav').classList.contains('shown'));
    else if (!box.contains(e.target) || e.target.closest('nav a')) set(false);
  });
  box?.addEventListener('keydown', e => { if (e.key === 'Escape' && box.querySelector('nav').classList.contains('shown')) { set(false); box.querySelector('.open-menu').focus(); } });
  draw();
  document.addEventListener('DOMContentLoaded', buttons);
  addEventListener('who', draw);
  addEventListener('pageshow', draw);   // the browser's Back button can bring back an old copy of a page
  /* logged in or out in another tab */
  addEventListener('storage', e => {
    if (e.key && !['bc-login', 'bc-who'].includes(e.key)) return;
    draw();
    if (!signedIn() && ['team.html', 'ticket.html', 'submit.html', 'admin.html', 'score.html', 'checkin.html'].includes(page)) location.replace(loginFor(page));
  });

  const skip = document.createElement('a');
  skip.className = 'skip'; skip.href = '#main'; skip.textContent = 'Skip to content';
  skip.onclick = e => {
    e.preventDefault();
    const main = [...document.querySelectorAll('main')].find(m => m.offsetParent || m.getClientRects().length);
    if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); main.scrollIntoView({ behavior: 'instant' }); }
  };
  document.body.prepend(skip);

  /* On a slow connection someone can press a button before office.js is here. The browser would then send the form itself
     and put the password in the address bar. So the browser never sends forms, and an early press waits until ready(). */
  let early = null, isReady = false;
  addEventListener('submit', e => {
    e.preventDefault();
    if (isReady || early || e.target.method !== 'post') return;
    const b = e.submitter, label = b?.textContent;
    early = { form: e.target, b, label };
    if (b) { b.textContent = 'One moment…'; setTimeout(() => { if (early) { b.textContent = label; early = null; } }, 20000); }
  }, true);
  function ready() {
    isReady = true; if (!early) return;
    const { form, b, label } = early; early = null; if (b) b.textContent = label;
    const send = () => { if (document.body.hasAttribute('aria-busy')) setTimeout(send, 100); else if (form.isConnected && !form.hidden) form.requestSubmit(b); };
    send();
  }
  return { page, button, canRegister, loginFor, ready };
})();

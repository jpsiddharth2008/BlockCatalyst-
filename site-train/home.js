const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const say = n => words[n] || String(n);
let tracks, open, waiting, problemCount, BLOCKS, cars = [], ticking;   // set by details() below

/* ---------- the train: seven blocks, each chained to the one in front ----------
   Labels come from CONFIG.blocks and details from the other CONFIG fields. null shows "To be announced". */
const hero = document.querySelector('.hero'), screenEl = hero.querySelector('.screen'), rake = $('rake'), card = $('card');
const codeOf = text => { let h = 0x811c9dc5; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 0x01000193); return (h >>> 0).toString(16).padStart(8, '0').slice(0, 6); };
/* works out everything from CONFIG. Runs again if the server has newer details. */
function details() {
({ tracks } = CONFIG);
open = tracks.filter(t => t.name); waiting = tracks.length - open.length;
problemCount = open.reduce((n, t) => n + t.problems.length, 0);
const prizeText = CONFIG.prizes.filter(p => p.value).map(p => `${p.place}: ${p.value}`).join(', ');
const closing = (CONFIG.timeline.find(s => s.closes) || {}).date;
BLOCKS = [
  { color: '#1f6f6a', rows: [['Date', CONFIG.days()], ['Time', CONFIG.hours()], ['Venue', CONFIG.venue], ['Format', CONFIG.format], ['Length', CONFIG.duration]] },
  { color: '#eab03c', dark: true, rows: [['Open to', CONFIG.eligibility], ['Entry fee', CONFIG.entryFee]] },
  { color: '#2f5f95', rows: [['Team size', CONFIG.teamSize], ['To register', 'Name, roll number, department and year of every member, a problem statement and your idea abstract']] },
  { color: '#7d3f68', fact: `${problemCount} problems to pick from`, steps: ['Pick a problem', 'Register your team', 'Build it together', 'Present your work'], rows: [['What to submit', CONFIG.submit]] },
  { color: '#df8234', dark: true, rows: [['Judged on', CONFIG.judging], ['Judges', CONFIG.judges]] },
  { color: '#6f9a63', dark: true, rows: [['Prizes', prizeText], ['Certificates', CONFIG.certificates], ['Food and stay', CONFIG.foodAndStay], ['Mentors', CONFIG.mentors]] },
  { color: '#fdf3dc', dark: true, rows: [['Last date', closing], ['Questions', CONFIG.contact]], ticket: true }
];
/* A short code worked out from the block's text and the code in front, so editing one block changes
   every code after it. It shows the idea of a chain; it is not a security feature. */
BLOCKS.forEach((b, i) => {
  b.no = String(i).padStart(2, '0');
  b.label = CONFIG.blocks[i];
  b.prev = i ? BLOCKS[i - 1].code : '000000';
  b.code = codeOf(JSON.stringify([b.prev, b.no, b.label, b.steps, b.rows]));
  b.ink = `--c:${b.color};--on:${b.dark ? '#16233f' : '#fdf3dc'}`;
});
}

const wheel = x => `<g class="wheel"><circle cx="${x}" cy="200" r="24" fill="#2b3b5f"/><path d="M${x - 22} 200h44M${x} 178v44" stroke="#fdf3dc" stroke-width="3"/><circle cx="${x}" cy="200" r="7" fill="#eab03c"/></g>`;
rake.querySelector('.engine > g').insertAdjacentHTML('beforeend', [90, 165, 245].map(wheel).join(''));
const bogie = `<svg class="bogie" viewBox="0 174 108 52" aria-hidden="true"><g stroke="#16233f" stroke-width="4">${wheel(27)}${wheel(81)}</g></svg>`;
function drawTrain() {
  cars.forEach(c => c.remove());
  rake.insertAdjacentHTML('beforeend', BLOCKS.map((b, i) => `<button type="button" class="car${b.ticket ? ' last' : ''}" style="${b.ink};--i:${i}" aria-haspopup="dialog">
  ${bogie}${bogie}<span class="roof"></span><span class="hull"><span class="door"><span class="no">Block ${b.no}</span><b>${esc(b.label)}</b>
  <span class="fact">${esc(b.fact || `${b.rows[0][0]}: ${b.rows[0][1] || 'to be announced'}`)}</span></span></span><span class="plus" aria-hidden="true">+</span></button>`).join(''));
  cars = [...rake.querySelectorAll('.car')];
}
details(); drawTrain();

/* ---------- scroll: the page scrolls as normal, the train follows ---------- */
const train = hero.querySelector('.train'), scene = hero.querySelector('.scene'), topBox = hero.querySelector('.top'), more = hero.querySelector('.more');
const station = hero.querySelector('.station'), far = hero.querySelector('.far'), near = hero.querySelector('.near'), sleepers = hero.querySelector('.sleepers');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const PACE = 1.35;                       // how far the train moves for each pixel scrolled
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let m = null, shown = -1, rolling = null; // m: measurements; shown: open block; rolling: scroll position being travelled to

function measure() {
  const ride = !calm.matches && innerHeight >= 520;
  hero.classList.toggle('ride', ride);
  if (!ride) {
    m = null; hero.style.height = '';
    for (const el of [train, scene, more, station]) el.style.cssText = '';
    return;
  }
  const W = screenEl.clientWidth, H = screenEl.clientHeight, phone = W <= 700;
  const need = topBox.offsetHeight + scene.offsetHeight, over = Math.max(0, need - H);
  const intro = phone || over ? more.offsetHeight : 0;               // the text below the name makes way first
  const lift = phone ? Math.max(over, need, H) - H * .8 : over; // and the train rises into the space
  const start = phone ? 8 : W * .02, length = rake.offsetWidth;
  const stop = station.querySelector('.signal').getBoundingClientRect().width + clamp(W * .03, 8, 46) + 14;
  const away = (start + length + 20) / PACE, back = W + 30 - stop;
  m = { W, H, intro, lift, start, stop, away, back, arrive: back * .95, slideFrom: away - W * .55 / PACE };
  m.end = m.away + m.arrive;
  hero.style.height = `${H + intro + m.end + H * .25}px`;            // a short rest at the platform
  render();
}
function render() {
  if (!m) return;
  const y = scrollY - hero.offsetTop, lead = clamp(y, 0, m.intro), s = clamp(y - m.intro, 0, m.end);
  const p = clamp((s - m.away) / m.arrive, 0, 1), q = clamp((s - m.slideFrom) / (m.end - m.slideFrom), 0, 1);
  const ease = 1 - (1 - p) ** 2, glide = q * q * (3 - 2 * q);
  const x = p > 0 ? m.stop + m.back * (1 - ease) : m.start - s * PACE;
  const world = Math.min(s, m.away) * .22 + glide * m.W * 1.1;       // scenery slides the other way
  const f = m.intro ? lead / m.intro : 0, fade = clamp(1 - f * 2, 0, 1);
  more.style.cssText = f ? `opacity:${fade};visibility:${fade ? 'visible' : 'hidden'}` : '';
  scene.style.transform = `translateY(${-m.lift * clamp((f - .3) / .7, 0, 1)}px)`;
  train.style.transform = `translateX(${x}px)`;
  rake.style.setProperty('--turn', Math.round(-2 * (Math.min(s, m.away) * PACE + ease * m.back + world)));
  station.style.transform = `translateX(${-(1 - glide) * m.W * 1.1}px)`;
  station.classList.toggle('halted', p > .985);
  far.style.transform = `translateX(${-m.W + world * .1}px)`;
  near.style.transform = `translateX(${-m.W + world * .35}px)`;
  sleepers.style.transform = `translateX(${world % 44}px)`;
  if (shown >= 0) placeCard();
}
let queued = false;
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; render(); }); } }, { passive: true });
addEventListener('resize', measure);
calm.addEventListener('change', measure);

const inView = i => { const r = cars[i].getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; };
/* bring a block to the middle of the screen by scrolling the page to where it belongs */
function rollTo(i) {
  if (!m) return cars[i].scrollIntoView({ block: 'center' });
  if (inView(i)) return;
  const s = (m.start + cars[i].offsetLeft + cars[i].offsetWidth / 2 - m.W / 2) / PACE;
  rolling = hero.offsetTop + m.intro + clamp(s, 0, m.away);
  scrollTo({ top: rolling, behavior: 'smooth' });
}
/* once the visitor scrolls by hand, the card closes when its block leaves the screen */
for (const kind of ['wheel', 'touchmove']) addEventListener(kind, () => { rolling = null; }, { passive: true });

/* touching the flask sets off the reaction; touching it again starts it over */
const flask = rake.querySelector('.flask-btn');
flask.onclick = () => {
  rake.classList.remove('lit'); void rake.offsetWidth;
  rake.classList.add('lit');
};
flask.onfocus = () => {   // tabbing back to the flask brings the engine into view
  const r = flask.getBoundingClientRect();
  if (m && flask.matches(':focus-visible') && (r.left < 0 || r.right > innerWidth)) scrollTo({ top: 0, behavior: 'smooth' });
};

/* ---------- cargo card ---------- */
/* pointing at a block with a mouse opens it for as long as the mouse stays on the block or its card */
let peeking = false, soon, aim = -1, hushed = -1, at = '';
function peek(i) {
  if (card.open && !peeking) return;
  fillCard(i); card.classList.remove('still');
  if (!peeking) { peeking = true; card.setAttribute('open', ''); }   // not show(): that would take the keyboard focus
  placeCard();
}
function unpeek() {
  clearTimeout(soon); if (!peeking) return;
  peeking = false; card.removeAttribute('open'); cars[shown].classList.remove('open'); shown = -1;
}
document.addEventListener('pointermove', e => {
  const spot = `${e.clientX},${e.clientY}`; if (spot === at) return; at = spot;   // the train moved, not the mouse
  if (e.pointerType !== 'mouse' || innerWidth <= 700 || (card.open && !peeking)) return;
  const now = card.contains(e.target) ? 'card' : cars.indexOf(e.target.closest?.('.car'));
  if (now === aim) return;
  aim = now; clearTimeout(soon);
  if (now === 'card') return;
  if (now !== hushed) hushed = -1;
  if (now < 0) soon = setTimeout(unpeek, 260);                       // time to cross from the block to its card
  else if (now !== shown && now !== hushed) soon = setTimeout(() => peek(now), peeking ? 160 : 110);
});
document.documentElement.addEventListener('pointerleave', () => { aim = -1; if (peeking) soon = setTimeout(unpeek, 260); });
addEventListener('scroll', () => { aim = -1; unpeek(); }, { passive: true });
addEventListener('keydown', e => { if (e.key === 'Escape' && peeking) { hushed = shown; unpeek(); } });

const stamp = '<span class="tba">To be announced</span>';
/* what the card says about block i */
function contents(b, i) {
  return `<div class="tag"><p>Block ${b.no}</p><h2 id="card-h" tabindex="-1">${esc(b.label)}</h2><button type="button" data-close aria-label="Close">×</button></div>
    ${b.steps ? `<ol class="steps">${b.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
    <dl>${b.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v ? esc(v) : stamp}</dd></div>`).join('')}</dl>
    ${b.ticket ? `<p class="go-row"><a class="ticket-btn" href="${MENU.button()[0]}">${MENU.button()[1]}</a></p>` : ''}
    <p class="codes"><span>Block in front <b>${b.prev}</b></span><span>This block <b>${b.code}</b></span></p>
    <div class="links">${i ? '<button type="button" data-go="-1">Previous block</button>' : ''}${i < BLOCKS.length - 1 ? '<button type="button" data-go="1">Next block</button>' : ''}</div>`;
}
function fillCard(i) {
  if (shown >= 0) cars[shown].classList.remove('open');
  shown = i;
  cars[i].classList.add('open');
  card.style.cssText = BLOCKS[i].ink;
  $('sheet').innerHTML = contents(BLOCKS[i], i);
  $('sheet').scrollTop = 0;
}
/* a click or a key opens the card and keeps it open */
function openBlock(i) {
  const was = peeking; clearTimeout(soon);
  if (was) { peeking = false; card.removeAttribute('open'); }
  card.classList.toggle('still', was);   // it is on screen already, so it does not rise again
  fillCard(i);
  rollTo(i);
  if (!card.open) card.showModal();
  $('card-h').focus({ preventScroll: true });
  placeCard();
}
/* stand the card on its carriage; phones use a sheet at the bottom instead */
function placeCard() {
  const r = cars[shown].getBoundingClientRect(), gone = r.right < 40 || r.left > innerWidth - 40 || r.bottom < 40 || r.top > innerHeight;
  if (rolling !== null && Math.abs(scrollY - rolling) < 2) rolling = null;
  if (gone && rolling === null && m) return peeking ? unpeek() : card.close();
  if (innerWidth <= 700) return;
  const w = card.offsetWidth, mid = r.left + r.width / 2, drop = 26, room = Math.max(300, r.top - drop - 14);
  const left = clamp(mid - w / 2, 12, innerWidth - w - 24);
  card.style.setProperty('--room', `${room}px`);
  card.style.setProperty('--drop', `${r.top - drop - card.offsetHeight >= 14 ? drop : 0}px`);
  card.style.setProperty('--at', `${clamp(mid - left, 24, w - 24)}px`);
  card.style.left = `${left}px`;
  card.style.top = `${Math.max(14, r.top - drop - card.offsetHeight)}px`;
}
rake.addEventListener('click', e => { const i = cars.indexOf(e.target.closest('.car')); if (i >= 0) openBlock(i); });
rake.addEventListener('focusin', e => { const i = cars.indexOf(e.target.closest('.car')); if (i >= 0 && m && cars[i].matches(':focus-visible')) rollTo(i); });   // tabbing brings a block into view
card.onclick = e => {
  if (peeking && e.target.closest('[data-close]')) { hushed = shown; return unpeek(); }
  if (!peeking && (e.target === card || e.target.closest('[data-close]'))) return card.close();
  const go = e.target.closest('[data-go]');
  if (go && shown >= 0) openBlock(shown + Number(go.dataset.go));
};
card.onclose = () => { const c = cars[shown]; shown = -1; c.classList.remove('open'); if (inView(cars.indexOf(c))) c.focus({ preventScroll: true }); };

function drawPage() {
/* departure board: spells out "to be announced" until there is a date, then counts down */
if (!CONFIG.start) {
  $('board').innerHTML = `<p aria-hidden="true">Departure</p><div class="flaps" aria-hidden="true">${['TO', 'BE', 'ANNOUNCED'].map(w =>
    `<span class="word">${[...w].map(c => `<b>${c}</b>`).join('')}</span>`).join('')}</div><span class="sr">Departure date to be announced</span>`;
} else {
  const end = new Date(CONFIG.start).getTime();
  const when = new Date(end).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', hour12: true, timeZone: 'Asia/Kolkata' });
  $('board').innerHTML = `<p>Departs ${when}</p><div class="flaps" role="timer" aria-label="Time until departure">${['Days', 'Hours', 'Min', 'Sec'].map(l => `<div class="flap"><b>--</b>${l}</div>`).join('')}</div>`;
  const cells = [...$('board').querySelectorAll('b')];
  const tick = () => {
    const t = Math.max(0, Math.floor((end - Date.now()) / 1000));
    [t / 86400, t / 3600 % 24, t / 60 % 60, t % 60].forEach((v, i) => {
      const txt = String(Math.floor(v)).padStart(2, '0'), el = cells[i];
      if (el.textContent !== txt) { el.textContent = txt; el.classList.remove('turn'); void el.offsetWidth; el.classList.add('turn'); }
    });
  };
  clearInterval(ticking); tick(); ticking = setInterval(tick, 1000);
}

/* telegram */
const cap = s => s[0].toUpperCase() + s.slice(1);
$('telegram').innerHTML = [
  'BlockCatalyst is a research-driven blockchain innovation hackathon',
  `${cap(say(open.length))} tracks carry ${problemCount} problem statements`,
  waiting ? `${cap(say(waiting))} more ${waiting > 1 ? 'tracks are' : 'track is'} on the way` : '',
  'Pick a problem, gather your crew and couple your block to the chain'
].filter(Boolean).join(' <b>STOP</b> ') + ' <b>STOP</b>';

/* rail yard: one train per track, one carriage per problem statement */
function yardTrain(t) {
  const ink = '#16233f', on = t.dark ? ink : '#fdf3dc';
  const wheel = x => `<circle cx="${x}" cy="55" r="8" fill="#2b3b5f"/><circle cx="${x}" cy="55" r="1.500" fill="#eab03c"/>`;
  const cars = t.problems.map(([code], i) => {
    const x = 78 + i * 81;
    return `<path d="M${x - 10} 46h12" stroke-width="5"/><rect x="${x}" y="14" width="73" height="36" rx="4" fill="${t.color}"/><path d="M${x - 2} 13h77" stroke-width="6"/>
      <text x="${x + 36.5}" y="39" text-anchor="middle" stroke="none" fill="${on}">${esc(code.split('-').pop())}</text>${wheel(x + 16)}${wheel(x + 57)}`;
  }).join('');
  return `<svg class="mini" viewBox="0 0 402 63" aria-hidden="true"><g stroke="${ink}" stroke-width="3" stroke-linejoin="round">
    <path d="M17 8h12l-2 18h-8Z" fill="${ink}"/><rect x="9" y="24" width="42" height="26" rx="11" fill="${t.color}"/><path d="M10 42 1 54h14Z" fill="#eab03c"/>
    <rect x="42" y="13" width="26" height="37" fill="${t.color}"/><path d="M39 11h32" stroke-width="6"/><rect x="48" y="20" width="14" height="12" fill="#fff0bd"/>
    ${wheel(20)}${wheel(38)}${wheel(57)}${cars}</g></svg>`;
}
$('yard').innerHTML = tracks.map((t, i) => {
  const style = `style="--c:${t.color};--on:${t.dark ? '#16233f' : '#fdf3dc'}"`;
  if (!t.name) return `<div class="trk shut" ${style}><span class="num" aria-hidden="true">${i + 1}</span><div class="what"><h3>Track ${i + 1}: line under construction</h3><p>To be announced</p></div><div class="barrier" aria-hidden="true"></div></div>`;
  return `<details class="trk" id="track-${i + 1}" ${style}><summary><span class="num" aria-hidden="true">${i + 1}</span>
    <div class="what"><h3><span class="sr">Track ${i + 1}: </span>${esc(t.name)}</h3><p>${t.problems.length} problem statement${t.problems.length === 1 ? '' : 's'}. <u><span class="show">See them</span><span class="hide">Close</span></u></p></div>${yardTrain(t)}</summary>
    <ul class="cargo">${t.problems.map(([code, title, about]) => `<li><code>${esc(code)}</code><div><strong>${esc(title)}</strong>${about ? `<p>${esc(about)}</p>` : ''}</div>${MENU.canRegister() ? `<a href="register.html?problem=${encodeURIComponent(code)}" aria-label="Choose ${esc(code)}">Choose this problem</a>` : ''}</li>`).join('')}</ul></details>`;
}).join('');

/* timeline */
$('stops').style.setProperty('--n', CONFIG.timeline.length);
$('stops').innerHTML = CONFIG.timeline.map(s => `<li><svg class="signal" viewBox="0 0 46 112" aria-hidden="true"><path d="M23 60v52" stroke="#0b1226" stroke-width="7"/><rect x="6" y="3" width="34" height="62" rx="12" fill="#0b1226" stroke="#fdf3dc" stroke-width="3"/>
  <circle cx="23" cy="20" r="9" fill="${s.date ? '#4a2a2a' : '#ff6a55'}"/><circle cx="23" cy="47" r="9" fill="${s.date ? '#58e0a0' : '#1f3d38'}"/></svg><h3>${esc(s.name)}</h3><p>${esc(s.date || 'To be announced')}</p></li>`).join('');

/* prizes: crates stand in podium order */
const shut = CONFIG.prizes.filter(p => !p.value).length;
$('prize-note').textContent = shut === CONFIG.prizes.length ? 'The crates stay sealed until the prizes are announced.' : shut ? 'Some crates are still sealed.' : 'The crates are open.';
const crate = i => { const p = CONFIG.prizes[i]; return p ? `<li style="--h:${[190, 156, 130][i] || 120}px"><b>${esc(p.place)}</b><span>${esc(p.value || 'Sealed')}</span></li>` : ''; };
$('crates').innerHTML = [1, 0, 2].map(crate).join('');

/* venue and sponsors */
$('venue-name').textContent = CONFIG.venue || 'To be announced';
$('sponsor-list').innerHTML = CONFIG.sponsors.length
  ? CONFIG.sponsors.map(s => `<a href="${esc(s.url)}"><img src="${esc(s.logo)}" alt="${esc(s.name)}"></a>`).join('')
  : '<p>To be announced. This billboard is saved for them.</p>';

/* questions: only confirmed answers */
const TBA = 'To be announced.';
$('questions').innerHTML = [
  ['Who is behind BlockCatalyst?', 'It is organised by the Blockchain Research Interest Group and hosted by Amrita Vishwa Vidyapeetham.'],
  ['What can I work on?', `There are ${problemCount} problem statements across ${say(open.length)} tracks.${waiting ? ` ${cap(say(waiting))} more to be announced.` : ''}`],
  ['When and where is it?', CONFIG.start ? `${esc(CONFIG.days())}, ${esc(CONFIG.hours())}. Venue: ${esc(CONFIG.venue || 'to be announced')}.` : TBA],
  ['Who can take part?', esc(CONFIG.eligibility || TBA)],
  ['How big can a team be?', esc(CONFIG.teamSize || TBA)],
  ['What are the rules?', CONFIG.rulesUrl ? `<a href="${esc(CONFIG.rulesUrl)}">Read the rules</a>` : TBA]
].map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('');

}
drawPage();

/* links such as index.html#track-3 open that track */
const openFromLink = () => {
  const el = /^#track-\d+$/.test(location.hash) && document.querySelector(location.hash);
  if (el) { el.open = true; el.scrollIntoView(); }
};
addEventListener('hashchange', openFromLink);
if (document.readyState === 'complete') openFromLink(); else addEventListener('load', openFromLink);

/* the server knows something newer: draw it again, keeping what the visitor has open */
addEventListener('details', () => {
  unpeek();
  const was = [...document.querySelectorAll('main details')].map(d => d.open), at = card.open ? shown : -1;
  details(); drawTrain(); drawPage();
  document.querySelectorAll('main details').forEach((d, i) => { d.open = Boolean(was[i]); });
  measure(); if (at >= 0) openBlock(at);
});

/* the page is complete: work out the train's journey, and again once the fonts settle the heights */
measure();
document.fonts.ready.then(measure);

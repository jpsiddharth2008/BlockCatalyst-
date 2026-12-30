// DRAFT. The same facts as the real card, shown as things inside an opened carriage.
// It replaces two functions of home.js: contents() and placeCard(). Every fact still comes from CONFIG.
card.classList.add('wagon');
const paper = v => v ? `<span>${esc(v)}</span>` : stamp;
const ink = 'stroke="#16233f" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
const day = iso => { const [y, m, d] = iso.slice(0, 10).split('-'); return { d: +d, month: new Date(Date.UTC(y, m - 1, d)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' }), y }; };

const clock = iso => {
  const [h, m] = iso.slice(11, 16).split(':').map(Number), hand = (deg, long, w) => { const a = (deg - 90) * Math.PI / 180; return `<path d="M50 50 ${(50 + Math.cos(a) * long).toFixed(1)} ${(50 + Math.sin(a) * long).toFixed(1)}" stroke-width="${w}"/>`; };
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><g ${ink}><circle cx="50" cy="50" r="45" fill="#fdf3dc"/>${[0, 90, 180, 270].map(a => `<path d="M50 11v7" transform="rotate(${a} 50 50)"/>`).join('')}${hand(h % 12 * 30 + m / 2, 21, 7)}${hand(m * 6, 32, 5)}<circle cx="50" cy="50" r="4" fill="#c8402f"/></g></svg>`;
};
const COATS = ['#c8402f', '#1f6f6a', '#eab03c', '#2f5f95', '#7d3f68', '#df8234'], SKIN = ['#8d5a3a', '#c68c5e', '#a86f48', '#e0b088'], HAIR = ['#1b1420', '#3b2a20', '#1b1420', '#51372a'];
const rider = i => `<svg viewBox="0 0 90 132" aria-hidden="true"><g ${ink}><rect x="4" y="44" width="82" height="86" rx="10" fill="#7a3a2c"/><path d="M14 132V98q0-24 31-24t31 24v34Z" fill="${COATS[i % COATS.length]}"/><path d="M38 66v14l7 7 7-7V66Z" fill="${SKIN[i % 4]}"/><circle cx="45" cy="48" r="21" fill="${SKIN[i % 4]}"/>
  <path fill="${HAIR[i % 4]}" d="${['M23 48q-3-27 22-27t22 27q-8-13-22-13T23 48Z', 'M22 62V42q2-22 23-22t23 22v20l-7-6V44q-16 0-20-10-3 9-12 12v10Z', 'M24 44q0-24 21-24 24 0 21 24-6-3-8-10-14 6-26 0-2 7-8 10Z', 'M23 50q-6-30 22-30t22 30q-3-8-8-12-16 2-26-4-6 6-10 16Z'][i % 4]}"/></g>
  <g fill="#16233f"><circle cx="38" cy="51" r="2.500"/><circle cx="52" cy="51" r="2.500"/></g><path d="M39 59q6 5 12 0" fill="none" stroke="#16233f" stroke-width="2.500" stroke-linecap="round"/></svg>`;
const ART = {
  Prizes: `<path d="M34 16h32v18q0 18-16 18T34 34Z" fill="#eab03c"/><path d="M34 22H20q0 18 16 19M66 22h14q0 18-16 19" fill="none"/><path d="M50 52v12M36 70h28" /><rect x="34" y="64" width="32" height="12" fill="#c8402f"/>`,
  Certificates: `<rect x="16" y="16" width="68" height="48" fill="#fdf3dc"/><path d="M28 30h44M28 41h28"/><path d="m62 58-5 24 9-6 9 6-5-24Z" fill="#c8402f"/><circle cx="66" cy="52" r="10" fill="#eab03c"/>`,
  'Food and stay': `<path d="M18 46h54v10q0 20-27 20T18 56Z" fill="#c8402f"/><path d="M72 50h8q8 0 6 9t-16 8" fill="none"/><path d="M32 34q-6-7 0-14M46 34q-6-7 0-14M60 34q-6-7 0-14" fill="none"/>`,
  Mentors: `<path d="M50 14a24 24 0 0 0-13 44v8h26v-8a24 24 0 0 0-13-44Z" fill="#fff0bd"/><path d="M38 74h24M42 82h16M42 40l8 8 8-8M50 48v16" fill="none"/>`
};
const crateArt = k => `<svg viewBox="0 0 100 92" aria-hidden="true"><g ${ink}>${ART[k] || ''}</g></svg>`;
const scales = `<svg class="scales" viewBox="0 0 320 128" aria-hidden="true"><g ${ink}><path d="M160 20v96" stroke-width="9"/><path d="M122 120h76" stroke-width="10"/><path d="M62 34h196" stroke-width="7"/><circle cx="160" cy="24" r="11" fill="#eab03c"/><path d="m62 34-34 58h68ZM258 34l-34 58h68Z" fill="none" stroke-width="3"/><path d="M20 92h84q-6 22-42 22T20 92ZM216 92h84q-6 22-42 22t-42-22Z" fill="#eab03c"/></g></svg>`;

const SCENES = [
  g => `<div class="wall-row"><div class="cal">${CONFIG.start ? [...new Set([CONFIG.start, CONFIG.end])].map(d => { const x = day(d); return `<div class="leaf"><i>${x.month} ${x.y}</i><b>${x.d}</b></div>`; }).join('') : paper()}<p class="sr">${esc(g('Date') || 'Date to be announced')}</p></div>
      <div class="clock">${CONFIG.start ? clock(CONFIG.start) : ''}<p>${paper(g('Time'))}</p></div></div>
    <div class="plate"><p><small>Venue</small>${paper(g('Venue'))}</p><p><small>Format</small>${paper(g('Format'))}</p><p><small>Length</small>${paper(g('Length'))}</p></div>`,
  g => `<div class="wall-row"><div class="pass"><i class="cord"></i><div class="photo"><svg viewBox="0 0 80 90" aria-hidden="true"><g ${ink}><path d="M8 92q0-34 32-34t32 34Z" fill="#1f6f6a"/><circle cx="40" cy="38" r="19" fill="#c68c5e"/><path d="m40 6 34 12-34 12L6 18Z" fill="#16233f"/><path d="M70 20v16" /></g></svg></div><div><small>Open to</small><p>${paper(g('Open to'))}</p></div></div>
      <div class="price"><small>Entry fee</small><p>${paper(g('Entry fee'))}</p></div></div>`,
  g => { const n = Math.min(6, parseInt(g('Team size'), 10) || 0); return `<div class="bench">${Array.from({ length: n }, (_, i) => rider(i)).join('')}<p class="seats">${paper(g('Team size'))}</p></div>
    <div class="list"><small>To register</small><p>${paper(g('To register'))}</p></div>`; },
  (g, b) => `<ol class="route" style="--n:${b.steps.length}">${b.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="wall-row"><div class="parcel"><b>${problemCount}</b><span>problems to pick from</span></div><div class="list"><small>What to submit</small><p>${paper(g('What to submit'))}</p></div></div>`,
  g => `${scales}<div class="pans"><div class="list"><small>Judged on</small><p>${paper(g('Judged on'))}</p></div><div class="list"><small>Judges</small><p>${paper(g('Judges'))}</p></div></div>`,
  (g, b) => `<ul class="shelf">${b.rows.map(([k, v]) => `<li>${crateArt(k)}<div><b>${esc(k)}</b><p>${paper(v)}</p></div></li>`).join('')}</ul>`,
  g => `<div class="big"><div><small>One block, held for</small><h3>You and your team</h3><p><b>Last date</b> ${paper(g('Last date'))}</p><p><b>Questions</b> ${paper(g('Questions'))}</p></div><div class="tear"><a class="ticket-btn" href="${MENU.button()[0].replace(/^(?!\.\.)/, '../site-train/')}">${MENU.button()[1]}</a></div></div>`
];
contents = (b, i) => {
  const facts = Object.fromEntries(b.rows);
  return `<div class="lid" aria-hidden="true"></div><div class="tag"><p>Block ${b.no}</p><h2 id="card-h" tabindex="-1">${esc(b.label)}</h2><button type="button" data-close aria-label="Close">×</button></div>
    <div class="room s${i}">${SCENES[i](k => facts[k], b)}</div>
    <div class="sill"><span>${i ? '<button type="button" data-go="-1">Previous block</button>' : ''}</span><p>Joined to <b>${b.prev}</b> · This block <b>${b.code}</b></p><span>${i < BLOCKS.length - 1 ? '<button type="button" data-go="1">Next block</button>' : ''}</span></div>`;
};
/* the opened carriage stands on its own wheels, in front of the closed one */
placeCard = () => {
  const r = cars[shown].getBoundingClientRect(), gone = r.right < 40 || r.left > innerWidth - 40 || r.bottom < 40 || r.top > innerHeight;
  if (rolling !== null && Math.abs(scrollY - rolling) < 2) rolling = null;
  if (gone && rolling === null && m) return peeking ? unpeek() : card.close();
  if (innerWidth <= 700) return;
  const w = card.offsetWidth, mid = r.left + r.width / 2, left = clamp(mid - w / 2, 12, innerWidth - w - 24), floor = Math.min(innerHeight - 14, r.bottom - r.height * .2);
  card.style.setProperty('--room', `${Math.max(300, floor - 12)}px`);
  card.style.setProperty('--at', `${clamp(mid - left, 24, w - 24)}px`);
  card.style.left = `${left}px`; card.style.top = `${Math.max(12, floor - card.offsetHeight)}px`;
};

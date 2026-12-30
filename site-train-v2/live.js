// Puts the details admins saved on the Event details page into CONFIG, and starts the page's own script.
// With data-now the page is drawn at once from config.js and hears "details" if the server knows something newer.
// If accounts are off, or the server is slow or down, the page uses config.js as it is.
(() => {
  const { then: next, now } = document.currentScript.dataset, set = CONFIG.accounts;
  const start = () => { const s = document.createElement('script'); s.src = next; document.body.append(s); };
  if (!set) return start();
  const before = JSON.stringify(CONFIG);
  if (now != null) start();
  const get = path => fetch(`${set.url}/rest/v1/${path}`, { headers: { apikey: set.key }, signal: AbortSignal.timeout(2500) }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  // the test backend opens registration in the year 2000, which is not a real date to show (see seed.sql)
  const day = d => d && new Date(d).getFullYear() > 2001 && new Date(d).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'Asia/Kolkata' });
  Promise.all([get('event_settings?select=*'), get('site_content?select=content'), get('tracks?select=id,name,color,dark&order=id'), get('problems?select=code,title,description,track_id&order=sort,code')]).then(([[s], [{ content }], tracks, problems]) => {
    const fill = (key, value) => { if (value) CONFIG[key] = value; };
    ['format', 'duration', 'eligibility', 'entryFee', 'submit', 'judging', 'judges', 'certificates', 'foodAndStay', 'mentors', 'contact'].forEach(k => { if (k in content) CONFIG[k] = content[k] || null; });
    if ('rulesUrl' in content) CONFIG.rulesUrl = /^https:\/\//.test(content.rulesUrl) ? content.rulesUrl : null;
    for (const [k, d] of [['start', s.starts_at], ['end', s.ends_at]]) if (d && +new Date(d) !== +new Date(CONFIG[k])) CONFIG[k] = d;   // the same moment can be written in two ways
    CONFIG.registrationOpens = s.registration_opens_at; CONFIG.registrationCloses = s.registration_closes_at;
    fill('venue', s.venue);
    CONFIG.teamSize = `${s.team_size} members`;
    [day(s.registration_opens_at), day(s.registration_closes_at), CONFIG.days(), content.winners].forEach((d, i) => { if (d && CONFIG.timeline[i]) CONFIG.timeline[i].date = d; });
    [content.prize1, content.prize2, content.prize3].forEach((v, i) => { if (v && CONFIG.prizes[i]) CONFIG.prizes[i].value = v; });
    if (tracks.length) CONFIG.tracks = [...tracks.map(t => ({ name: t.name, color: t.color, ...(t.dark ? { dark: true } : {}), problems: problems.filter(p => p.track_id === t.id).map(p => [p.code, p.title, ...(p.description ? [p.description] : [])]) })),
      ...CONFIG.tracks.slice(tracks.length).filter(t => !t.name)];   // the "to be announced" tracks that are left
  }).catch(e => console.warn('Using the details in config.js:', e.message)).finally(() => { if (now == null) start(); else if (JSON.stringify(CONFIG) !== before) dispatchEvent(new Event('details')); });
})();

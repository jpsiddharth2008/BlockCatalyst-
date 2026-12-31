// The check-in desk: scan a team's ticket, type its short code, or search for the team. Then tick who has arrived.
let desk = null, stream = null, looking = false;
const canScan = Boolean(navigator.mediaDevices?.getUserMedia);   // browsers offer the camera only on https pages and on this computer

function stop() { looking = false; stream?.getTracks().forEach(t => t.stop()); stream = null; $('eye').hidden = true; $('camera').textContent = 'Scan a ticket'; }
async function start() {
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }); }
  catch (e) { throw new Error(e.name === 'NotFoundError' ? 'No camera was found. Type the code instead.' : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it, or type the code.' : 'The camera is blocked. Allow it for this page, or type the code.'); }
  $('video').classList.toggle('mirror', stream.getVideoTracks()[0].getSettings().facingMode !== 'environment');   // a camera facing you is easier to aim as a mirror
  $('video').srcObject = stream; $('eye').hidden = false; await $('video').play();
  $('camera').textContent = 'Stop the camera'; $('camera-note').textContent = 'Hold the ticket’s square code in front of the camera.';
  looking = true;
  const look = async () => {
    const code = looking && await read($('video')).catch(() => '');
    if (!looking) return;
    if (/^[0-9a-z-]{32,36}$/i.test(code)) { stop(); $('camera-note').textContent = ''; act(() => find(code)); return; }
    if (code) $('camera-note').textContent = 'That is not a BlockCatalyst ticket. Try the code on the team’s ticket page.';
    setTimeout(look, 80);
  };
  look();
}
/* Android phones have a reader built in. jsQR does it everywhere else. Both work on this device, so nothing from the camera is sent anywhere. */
let own = null, turn = 0;
if ('BarcodeDetector' in window) BarcodeDetector.getSupportedFormats().then(f => { if (f.includes('qr_code')) own = new BarcodeDetector({ formats: ['qr_code'] }); }).catch(() => {});
const LOOKS = [[.75, 0], [.5, 0], [.85, 9], [.6, -9], [1, 0], [.75, 18], [.6, -16], [.45, 0]];   // size, degrees
const paper = document.createElement('canvas'), pen = paper.getContext('2d', { willReadFrequently: true });
async function read(video) {
  if (!video.videoWidth) return '';
  if (own) try { return (await own.detect(video))[0]?.rawValue || ''; } catch { own = null; }
  // jsQR misses some codes at one size or angle, so each look differs a little. Drawing twice, one dot apart, softens camera grain, which it reads badly and slowly.
  const [size, angle] = LOOKS[turn++ % LOOKS.length], fit = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight)) * size;
  const w = paper.width = Math.round(video.videoWidth * fit), h = paper.height = Math.round(video.videoHeight * fit);
  pen.translate(w / 2, h / 2); pen.rotate(angle * Math.PI / 180);
  pen.drawImage(video, -w / 2, -h / 2, w, h); pen.globalAlpha = .5; pen.drawImage(video, 1 - w / 2, 1 - h / 2, w, h);
  return jsQR(pen.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data || '';
}
/* desk(members) asks for the open team again, and checks those members in */
async function bring(ask) { const t = await ask(); desk = ask; $('hits').innerHTML = ''; draw(t); $('found').scrollIntoView({ block: 'nearest' }); }
const find = code => bring(members => ACCOUNT.call('check_in', { p_token: code, ...(members && { p_members: members }) }));
const pick = id => bring(members => ACCOUNT.call('check_in_team', { p_team: id, ...(members && { p_members: members }) }));
/* a ticket code is tried as a ticket first; anything else is a search */
async function search(text) {
  if (/^([0-9a-f]{8}|[0-9a-f]{32})$/i.test(text.replace(/[^0-9a-z]/gi, ''))) try { return await find(text); } catch (e) { if (!/ticket is not valid/.test(e.message)) throw e; }
  const teams = await ACCOUNT.call('find_team', { p_search: text });
  if (teams.length === 1) return pick(teams[0].id);
  $('hits').innerHTML = teams.length ? h`<p>${teams.length === 8 ? 'The first 8 matches. Type more to narrow it down.' : `${teams.length} teams match.`} Choose one.</p><ul class="hits">${teams.map(t => h`<li><button type="button" data-team="${t.id}"><b>${t.team}</b> Team ${t.number}<small>${t.names}</small></button></li>`)}</ul>`
    : h`<p><b>No ticket or confirmed team matches “${text}”.</b> Check the spelling, try a roll number, or ask an admin.</p>`;
}
function draw(t, some) {
  const left = t.members.filter(m => !m.checked_in_at), stuck = t.members.some(m => m.checked_in_at && !m.can_undo);
  $('found').hidden = false; $('scan').hidden = true;
  $('found').innerHTML = h`<h2 tabindex="-1">${t.team}</h2><p>Team ${t.number}. ${left.length ? 'Check each roll number against their ID card, then tick who is here.' : 'Everyone is checked in.'}</p>
    <form id="arrive"><ul class="arrive">${t.members.map(m => h`<li><label><input type="checkbox" value="${m.id}"${m.checked_in_at ? new Html(' checked disabled') : ''}><span>${m.name}<small>${m.roll_number}${m.checked_in_at ? `, checked in ${when(m.checked_in_at)}` : ''}</small></span></label>${m.can_undo ? h`<button class="plain" type="button" data-undo="${m.id}" aria-label="Undo the check-in of ${m.name}">Undo</button>` : ''}</li>`)}</ul>
    ${stuck ? h`<p class="quiet">Wrong person checked in earlier? Ask an admin to undo it.</p>` : ''}
    <div class="end">${left.length ? h`<button class="${some ? 'plain' : 'ticket-btn'}">Check them in</button>` : ''}<button class="${left.length && !some ? 'plain' : 'ticket-btn'}" type="button" id="next">Next team</button></div></form>`;
  $('found').querySelector('h2').focus({ preventScroll: true });
}
$('camera').onclick = () => looking ? stop() : act(start);
$('typed').onsubmit = e => { e.preventDefault(); act(async () => { stop(); $('camera-note').textContent = ''; $('hits').innerHTML = ''; await search($('short').value.trim()); if (!$('found').hidden) $('short').value = ''; }); };
$('hits').addEventListener('click', e => { const b = e.target.closest('button'); if (b) act(async () => { await pick(b.dataset.team); $('short').value = ''; }); });
const ticks = () => [...$('arrive').querySelectorAll('input:checked:not(:disabled)')].map(x => x.value);
$('found').addEventListener('submit', e => {
  e.preventDefault();
  const here = ticks();
  if (!here.length) return say('Tick who is here first.');
  act(async () => { draw(await desk(here), true); say(`${count(here.length, 'person', 'people')} checked in.`, true); });
});
$('found').addEventListener('click', e => {
  const undo = e.target.closest('[data-undo]');
  if (undo && sure(undo, 'Tap again')) return act(async () => { await ACCOUNT.call('undo_check_in', { p_member: undo.dataset.undo }); draw(await desk()); say('Check-in undone.', true); });
  if (e.target.id === 'next' && (!ticks().length || sure(e.target, 'Leave without checking them in?'))) { say(''); $('found').hidden = true; $('scan').hidden = false; if (canScan) act(start); else $('short').focus(); }
});
addEventListener('pagehide', stop);
if (!canScan) { $('camera').hidden = true; $('camera-note').textContent = 'The camera works only on the secure (https) site. Type the code or search instead.'; }
act(async () => { await enter('volunteer'); $('loading').hidden = true; });

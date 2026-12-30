// The check-in desk: scan a team's ticket, or type its short code, then tick who has arrived.
let ticket = '', stream = null, looking = false;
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
async function find(code) { const t = await ACCOUNT.call('check_in', { p_token: code }); ticket = code; draw(t); $('found').scrollIntoView({ block: 'nearest' }); }
function draw(t) {
  const left = t.members.filter(m => !m.checked_in_at);
  $('found').hidden = false; $('scan').hidden = true;
  $('found').innerHTML = h`<h2 tabindex="-1">${t.team}</h2><p>Team ${t.number}. ${left.length ? 'Check each roll number against their ID card, then tick who is here.' : 'Everyone is checked in.'}</p>
    <form id="arrive"><ul class="arrive">${t.members.map(m => h`<li><label><input type="checkbox" value="${m.id}"${m.checked_in_at ? new Html(' checked disabled') : ''}><span>${m.name}<small>${m.roll_number}${m.checked_in_at ? `, checked in ${when(m.checked_in_at)}` : ''}</small></span></label></li>`)}</ul>
    <div class="end">${left.length ? h`<button class="ticket-btn">Check them in</button>` : ''}<button class="${left.length ? 'plain' : 'ticket-btn'}" type="button" id="next">Next team</button></div></form>`;
  $('found').querySelector('h2').focus({ preventScroll: true });
}
$('camera').onclick = () => looking ? stop() : act(start);
$('typed').onsubmit = e => { e.preventDefault(); act(async () => { stop(); await find($('short').value); $('short').value = ''; }); };
$('found').addEventListener('submit', e => {
  e.preventDefault();
  const here = [...$('arrive').querySelectorAll('input:checked:not(:disabled)')].map(x => x.value);
  if (!here.length) return say('Tick who is here first.');
  act(async () => { draw(await ACCOUNT.call('check_in', { p_token: ticket, p_members: here })); say(`${count(here.length, 'person', 'people')} checked in.`, true); });
});
$('found').addEventListener('click', e => { if (e.target.id === 'next') { say(''); $('found').hidden = true; $('scan').hidden = false; if (canScan) act(start); else $('short').focus(); } });
addEventListener('pagehide', stop);
if (!canScan) { $('camera').hidden = true; $('camera-note').textContent = 'The camera works only on the secure (https) site. Type the code instead.'; }
act(async () => { await enter('volunteer'); $('loading').hidden = true; });

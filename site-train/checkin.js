// The check-in desk: scan a team's ticket, or type its short code, then tick who has arrived.
let ticket = '', stream = null, looking = false;
const canScan = 'BarcodeDetector' in window && Boolean(navigator.mediaDevices?.getUserMedia);

function stop() { looking = false; stream?.getTracks().forEach(t => t.stop()); stream = null; $('eye').hidden = true; $('camera').textContent = 'Scan a ticket'; }
async function start() {
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
  catch { throw new Error('The camera is blocked. Allow it for this page, or type the code.'); }
  $('video').srcObject = stream; $('eye').hidden = false; await $('video').play();
  $('camera').textContent = 'Stop the camera'; $('camera-note').textContent = 'Hold the ticket’s square code in front of the camera.';
  const reader = new BarcodeDetector({ formats: ['qr_code'] }); looking = true;
  const look = async () => {
    if (!looking) return;
    const [code] = await reader.detect($('video')).catch(() => []);
    if (code && looking) { stop(); $('camera-note').textContent = ''; act(() => find(code.rawValue)); return; }
    setTimeout(look, 200);
  };
  look();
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
if (!canScan) { $('camera').hidden = true; $('camera-note').textContent = 'This browser cannot scan codes. Use Chrome on an Android phone, or type the code.'; }
act(async () => { await enter('volunteer'); $('loading').hidden = true; });

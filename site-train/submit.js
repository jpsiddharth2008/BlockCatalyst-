// A team's project in each round, and its results once they are published.
let me = null, work = [];
const LIMIT = 10 * 1024 * 1024;

function roundBlock(r, result) {
  const w = r.work || {};
  const soon = r.opens_at && new Date(r.opens_at) > new Date();
  return h`<section class="sheet"><h2>${r.name}</h2>
    ${result ? h`<p class="place">${result.place ? `Place ${result.place}` : 'Results are out'}</p><p><b>${result.score == null ? 'No score' : `${plain(result.score)} of 100`}${result.award ? `. ${result.award}` : ''}</b></p>${result.comments.map(c => h`<p class="wording gap">Judge: ${c}</p>`)}` : ''}
    <p class="${result ? 'gap' : ''}">${r.open ? `Open until ${when(r.closes_at)}. You can change your work until then.` : soon ? `Opens ${when(r.opens_at)}.` : r.opens_at && r.closes_at ? 'Submissions are closed.' : 'The submission dates are to be announced.'}</p>
    ${r.guide && (r.open || soon) ? h`<p class="wording gap">${r.guide}</p>` : ''}
    ${r.open ? h`<form data-round="${r.round_id}"><div class="fields">
      <label class="all">Project title<input name="title" value="${w.title}" required minlength="2" maxlength="120"></label>
      <label class="all">Summary: what you built, how it works and how to try it<textarea name="summary" required minlength="10" maxlength="3000" rows="8">${w.summary}</textarea></label>
      <label>Link to your code<input name="repo" type="url" pattern="https://.*" title="Start with https://" placeholder="https://" value="${w.repo_url}" maxlength="500"></label>
      <label>Link to a demo video<input name="video" type="url" pattern="https://.*" title="Start with https://" placeholder="https://" value="${w.video_url}" maxlength="500"></label>
      <label class="all">Report, one PDF up to 10 MB<input name="file" type="file" accept="application/pdf"></label></div>
      ${w.file_path ? h`<p class="end"><button class="plain" type="button" data-file="${w.file_path}">Open the report you sent</button><span class="quiet">Choosing a new one replaces it.</span></p>` : ''}
      <p class="end"><button class="ticket-btn">${r.work ? 'Save changes' : 'Submit project'}</button>${r.work ? h`<span class="quiet">Last saved ${when(w.updated_at)}</span>` : ''}</p></form>`
      : r.work ? h`<h3>${w.title}</h3><p class="wording">${w.summary}</p><p class="end">${w.file_path ? h`<button class="plain" type="button" data-file="${w.file_path}">Open your report</button>` : ''}${w.repo_url ? h`<a class="plain" href="${w.repo_url}" target="_blank" rel="noopener noreferrer">Code</a>` : ''}${w.video_url ? h`<a class="plain" href="${w.video_url}" target="_blank" rel="noopener noreferrer">Video</a>` : ''}</p>` : ''}</section>`;
}
async function load() {
  const [list, results] = await Promise.all([ACCOUNT.myWork(), ACCOUNT.myResults()]); work = list;
  unsaved.clear();
  $('rounds').innerHTML = me.team.status !== 'confirmed' ? h`<section class="sheet"><p>Your team is on the waiting list. You can submit once it is confirmed.</p></section>`
    : list.length ? h`${list.map(r => roundBlock(r, results.find(x => x.round === r.name)))}` : h`<section class="sheet"><p>There is nothing to submit yet. The dates are to be announced.</p></section>`;
  $('rounds').querySelectorAll('form').forEach(bringBack);
}
/* what was typed but not saved stays on this device, and comes back with the page */
const DRAFT = 'bc-project-';   // menu.js clears these at logout
const unsaved = new Set(), FIELDS = ['title', 'summary', 'repo', 'video'];
const draftKey = f => `${DRAFT}${me.team.id}-${f.dataset.round}`;
const forget = f => { try { localStorage.removeItem(draftKey(f)); } catch {} };
function bringBack(f) {
  let d; try { d = JSON.parse(localStorage.getItem(draftKey(f))); } catch {}
  if (!d || FIELDS.every(k => (d[k] || '') === f.elements[k].value)) return forget(f);
  FIELDS.forEach(k => { f.elements[k].value = d[k] || ''; }); unsaved.add(f.dataset.round);
  f.insertAdjacentHTML('afterbegin', '<p class="kept">You have unsaved changes from last time. They are filled in below, but not sent yet. <button class="plain" type="button" data-drop>Use the saved version</button></p>');
}
$('rounds').addEventListener('input', e => {
  const f = e.target.form; if (!f) return;
  unsaved.add(f.dataset.round);
  try { localStorage.setItem(draftKey(f), JSON.stringify(Object.fromEntries(FIELDS.map(k => [k, f.elements[k].value])))); } catch {}
});
addEventListener('leaving', e => { if (unsaved.size && !confirm('Some changes are not saved. Log out and lose them?')) e.preventDefault(); else unsaved.clear(); });
addEventListener('beforeunload', e => { if (unsaved.size) e.preventDefault(); });
$('rounds').addEventListener('click', e => { const b = e.target.closest('[data-file]'); if (b) return openFile(b.dataset.file);
  const drop = e.target.closest('[data-drop]'); if (drop) { forget(drop.form); act(load); }
});
$('rounds').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, d = new FormData(f), file = d.get('file'), round = Number(f.dataset.round), old = work.find(r => r.round_id === round).work?.file_path;
  act(async () => {
    let path = old || null;
    if (file?.size) {
      if (file.type !== 'application/pdf') throw new Error('The report has to be a PDF.');
      if (file.size > LIMIT) throw new Error('The report is over 10 MB. Make it smaller and try again.');
      const told = n => { $('say').textContent = `Sending your report: ${n}%`; };
      say('Sending your report…', true);
      path = `${me.team.id}/${round}/report-${Date.now()}.pdf`; await ACCOUNT.upload(path, file, told);
    }
    await ACCOUNT.call('save_submission', { p_round: round, p_title: d.get('title'), p_summary: d.get('summary'), p_repo_url: d.get('repo'), p_video_url: d.get('video'), p_file_path: path });
    if (old && path !== old) await ACCOUNT.dropFile(old);
    forget(f); await load(); say('Your project is saved.', true);
  });
});
act(async () => { me = await enter('team'); if (!me) return; $('who').textContent = `${me.team.name} (Team ${me.team.number})`; await load(); $('loading').hidden = true; });

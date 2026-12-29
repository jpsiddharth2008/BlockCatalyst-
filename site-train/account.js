// The only file that talks to the login service (Supabase).
// With "accounts: null" in config.js nothing is connected: the pages run as a preview and send nothing.
const ACCOUNT = (() => {
  const set = CONFIG.accounts;
  // A link from an email can come back with an error, such as an expired link. Read it before Supabase clears it.
  const back = new URLSearchParams(location.hash.slice(1));
  const linkProblem = back.get('error_code') === 'otp_expired' ? 'That link has expired or was already used. Ask for a new one.'
    : back.get('error') ? 'That link did not work. Ask for a new one.' : '';
  const fromReset = back.get('type') === 'recovery';
  if (!set) return { connected: false, linkProblem, fromReset };

  const db = supabase.createClient(set.url, set.key, { auth: { storageKey: 'bc-login' } });   // menu.js looks for this name
  const page = name => new URL(name, location.href).href;

  // Plain words for the errors people will really meet. Messages from our own rules are already plain.
  const WORDS = {
    invalid_credentials: 'That email and password do not match.',
    email_not_confirmed: 'Confirm your email first. Look for our message in your inbox.',
    weak_password: 'Choose a stronger password.',
    same_password: 'Choose a password you have not used here before.',
    over_email_send_rate_limit: 'Too many emails were asked for. Wait a few minutes and try again.',
    over_request_rate_limit: 'Too many tries. Wait a few minutes and try again.',
    email_address_invalid: 'Check the email address.',
    signup_disabled: 'Registration is not open.',
    mfa_verification_failed: 'That code is not right. Try the newest one.',
    mfa_challenge_expired: 'That took too long. Try the newest code.',
    42501: 'You are not allowed to do this.',
    23503: 'This is already in use, so it cannot be removed.',
    23505: 'That is already used. Choose another.',
    22007: 'Check the date.',
    23514: 'Something you typed does not fit. Check each field and try again.'
  };
  const explain = e => {
    if (e.code === 'P0001') return e.message.replace(/\ban evaluator/g, 'a judge').replace(/evaluator/g, 'judge').replace(/Evaluator/g, 'Judge');   // the site says "judge"
    if (/fetch|network|load failed/i.test(e.message || '')) return 'We could not reach the server. Check your connection and try again.';
    return WORDS[e.code] || 'Something went wrong. Please try again.';
  };
  const ok = ({ data, error }) => {
    if (error) { console.warn('Account service:', error.code || error.name); throw new Error(explain(error)); }
    return data;
  };
  const call = async (name, details) => ok(await db.rpc(name, details));

  /* notes which pages this person has, so that every page can show the right menu. No personal details. */
  function note(pages) {
    const text = pages && JSON.stringify(pages);
    try { if (localStorage.getItem('bc-who') === text) return; if (text) localStorage.setItem('bc-who', text); else localStorage.removeItem('bc-who'); } catch {}
    dispatchEvent(new Event('who'));
  }
  async function home() {
    const me = await call('my_home'), is = r => me.roles.includes(r), staff = is('admin') || is('evaluator');
    const team = me.team ? ['team', 'ticket', 'project'] : [];
    const pages = [...(is('admin') ? ['admin'] : []), ...(is('evaluator') && me.profile ? ['judge'] : []), ...(staff ? [] : team), ...(is('volunteer') || is('admin') ? ['checkin'] : []), ...(staff ? team : [])];
    // which login pages are theirs. A judge who has not filled in their own details yet still logs in as a judge.
    me.logins = [...(is('admin') ? ['admin'] : []), ...(is('evaluator') ? ['judge'] : []), ...(is('volunteer') || is('admin') ? ['volunteer'] : []), ...(me.team || !me.roles.length ? ['student'] : [])];
    me.pages = pages.length ? pages : ['register'];
    note(me.pages); return me;
  }
  const FILES = { admin: 'admin.html', judge: 'score.html', checkin: 'checkin.html', team: 'team.html', ticket: 'ticket.html', project: 'submit.html', register: 'register.html' };

  return {
    connected: true, linkProblem, fromReset, google: Boolean(set.google), test: /\/\/(127\.0\.0\.1|localhost)[:/]/.test(set.url),
    async signedIn() { const on = Boolean((await db.auth.getSession()).data.session); if (!on) note(null); return on; },
    async signUp(email, password, next) { ok(await db.auth.signUp({ email, password, options: { emailRedirectTo: page(next) } })); },
    async resend(email, next) { ok(await db.auth.resend({ type: 'signup', email, options: { emailRedirectTo: page(next) } })); },
    async withGoogle(next) { ok(await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: page(next) } })); },
    async logIn(email, password) { ok(await db.auth.signInWithPassword({ email, password })); },
    async logOut() { await db.auth.signOut({ scope: 'local' }); note(null); },
    async sendReset(email) { ok(await db.auth.resetPasswordForEmail(email, { redirectTo: page('reset.html') })); },
    async setPassword(password) { ok(await db.auth.updateUser({ password })); },

    home,
    saveProfile: d => call('save_profile', { p_full_name: d.name, p_phone: d.phone, p_consent: d.consent }),
    saveTeam: d => call('save_team', { p_name: d.team, p_problem: d.problem, p_abstract: d.abstract, p_members: d.members }),
    withdraw: () => call('withdraw_team'),
    restore: () => call('restore_team'),

    /* where to go after logging in: the page they asked for if it is theirs, then the one their login page is for, then their own first page */
    async landing(wanted, login) {
      const files = (await home()).pages.map(p => FILES[p]), usual = { admin: 'admin.html', judge: 'score.html', volunteer: 'checkin.html', student: 'team.html' }[login];
      return [wanted, usual].find(f => files.includes(f)) || files[0];
    },
    async notices() { return ok(await db.from('announcements').select('id, title, body, audience, published_at').lte('published_at', new Date().toISOString()).order('published_at', { ascending: false }).limit(20)); },

    /* projects and their PDFs */
    myWork: () => call('my_work'),
    myResults: () => call('my_results'),
    /* sent by hand, not through the library, so the page can show how far it is */
    async upload(path, file, progress) {
      const token = (await db.auth.getSession()).data.session?.access_token;
      await new Promise((done, fail) => {
        const x = new XMLHttpRequest(), lost = () => fail(new Error('We could not send the report. Check your connection and try again.'));
        x.open('POST', `${set.url}/storage/v1/object/submissions/${path}`);
        x.setRequestHeader('apikey', set.key); x.setRequestHeader('Authorization', `Bearer ${token}`); x.setRequestHeader('Content-Type', 'application/pdf');
        x.upload.onprogress = e => { if (e.lengthComputable) progress?.(Math.round(e.loaded / e.total * 100)); };
        x.onload = () => x.status < 300 ? done() : fail(new Error(x.status === 403 || x.status === 400 ? 'The report was refused. Submissions may have closed.' : 'Something went wrong. Please try again.'));
        x.onerror = lost; x.ontimeout = lost; x.send(file);
      });
    },
    async dropFile(path) { await db.storage.from('submissions').remove([path]); },
    async fileLink(path) { return ok(await db.storage.from('submissions').createSignedUrl(path, 600)).signedUrl; },

    /* the authenticator app that admins need: 'done', 'ask' or 'setup' */
    async codeStep() {
      const level = ok(await db.auth.mfa.getAuthenticatorAssuranceLevel());
      return level.currentLevel === 'aal2' ? 'done' : level.nextLevel === 'aal2' ? 'ask' : 'setup';
    },
    async startSetup() {
      for (const f of ok(await db.auth.mfa.listFactors()).all.filter(f => f.status !== 'verified')) await db.auth.mfa.unenroll({ factorId: f.id });   // an earlier try that was not finished
      const f = ok(await db.auth.mfa.enroll({ factorType: 'totp', issuer: 'BlockCatalyst', friendlyName: 'Authenticator app' }));
      return { id: f.id, picture: f.totp.qr_code, secret: f.totp.secret };
    },
    async enterCode(code, id) { ok(await db.auth.mfa.challengeAndVerify({ factorId: id || ok(await db.auth.mfa.listFactors()).totp[0].id, code })); },

    /* the staff pages. The database decides what each person may read or change. */
    call,
    async list(table, order = 'id', match = {}) { return ok(await db.from(table).select('*').match(match).order(order)); },
    async save(table, values, match) {
      const rows = ok(await (match ? db.from(table).update(values).match(match) : db.from(table).insert(values)).select());
      if (!rows.length) throw new Error('Nothing was saved. Log in again and retry.');
      return rows[0];
    },
    async remove(table, match) { ok(await db.from(table).delete().match(match)); }
  };
})();

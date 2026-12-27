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

  const db = supabase.createClient(set.url, set.key);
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
    23514: 'Something you typed does not fit. Check each field and try again.'
  };
  const explain = e => {
    if (e.code === 'P0001') return e.message;
    if (/fetch|network|load failed/i.test(e.message || '')) return 'We could not reach the server. Check your connection and try again.';
    return WORDS[e.code] || 'Something went wrong. Please try again.';
  };
  const ok = ({ data, error }) => {
    if (error) { console.warn('Account service:', error.code || error.name); throw new Error(explain(error)); }
    return data;
  };
  const call = async (name, details) => ok(await db.rpc(name, details));

  return {
    connected: true, linkProblem, fromReset, google: Boolean(set.google),
    async signedIn() { return Boolean((await db.auth.getSession()).data.session); },
    async signUp(email, password, next) { ok(await db.auth.signUp({ email, password, options: { emailRedirectTo: page(next) } })); },
    async resend(email, next) { ok(await db.auth.resend({ type: 'signup', email, options: { emailRedirectTo: page(next) } })); },
    async withGoogle(next) { ok(await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: page(next) } })); },
    async logIn(email, password) { ok(await db.auth.signInWithPassword({ email, password })); },
    async logOut() { await db.auth.signOut({ scope: 'local' }); },
    async sendReset(email) { ok(await db.auth.resetPasswordForEmail(email, { redirectTo: page('reset.html') })); },
    async setPassword(password) { ok(await db.auth.updateUser({ password })); },

    home: () => call('my_home'),
    async colleges() { return ok(await db.from('colleges').select('id, name').order('name')); },
    saveProfile: d => call('save_profile', { p_full_name: d.name, p_phone: d.phone, p_college_id: d.collegeId, p_college_other: d.collegeOther, p_course: d.course, p_study_year: Number(d.year), p_consent: d.consent }),
    createTeam: name => call('create_team', { p_name: name }),
    async joinTeam(code) { const r = await call('join_team', { p_code: code }); if (!r.ok) throw new Error(r.message); },
    leaveTeam: () => call('leave_team'),
    removeMember: id => call('remove_member', { p_user: id }),
    newCode: () => call('new_invite_code'),
    chooseProblem: code => call('choose_problem', { p_code: code }),
    confirmTeam: () => call('confirm_team')
  };
})();

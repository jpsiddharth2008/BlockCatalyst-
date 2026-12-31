// Stands in for account.js on the sample pages: made-up people, teams and scores. It talks to no server and saves nothing.
const ACCOUNT = (() => {
  const page = location.pathname.split('/').pop();
  const bar = document.createElement('div'); bar.className = 'sample';
  bar.innerHTML = '<p><b>Sample.</b> The teams, dates and scores here are made up. Nothing is saved.' + (page === 'checkin.html' ? ' Press Find team.' : '') + '</p>'
    + [['admin.html', 'Admin'], ['score.html', 'Judge'], ['checkin.html', 'Check-in'], ['team.html', 'My team'], ['submit.html', 'Student results']].map(([to, name]) => `<a href="${to}"${to === page ? ' aria-current="page"' : ''}>${name}</a>`).join('');
  document.body.prepend(bar);
  const code = document.getElementById('short'); if (code) code.value = 'A1B2C3D4';
  addEventListener('beforeunload', e => e.stopImmediatePropagation());   // nothing here can be lost

  // pages that have no sample
  addEventListener('click', e => { const a = e.target.closest('main a[href^="register.html"]'); if (a) { e.preventDefault(); alert('This is a sample page. Registration opens from the start page.'); } });

  const ago = hours => new Date(Date.now() - hours * 36e5).toISOString();
  const tracks = CONFIG.tracks.filter(t => t.name).map((t, i) => ({ id: i + 1, name: t.name, color: t.color, dark: t.dark, is_active: true }));
  const problems = CONFIG.tracks.filter(t => t.name).flatMap((t, i) => t.problems.map(([code, title], n) => ({ code, title, track_id: i + 1, sort: n + 1, is_active: true })));
  const criteria = [['Idea', 'Is it new, and does it answer the problem?', 2], ['Working demo', 'Does it run?', 3], ['Presentation', 'Is it clear?', 1]]
    .map(([name, description, weight], i) => ({ id: i + 1, round_id: 1, name, description, weight, max_score: 10, sort: i + 1 }));
  const total = marks => marks.reduce((n, m, i) => n + m / 10 * criteria[i].weight, 0) / 6 * 100;

  // name, problem, project, scores from two judges (null = not finished)
  const TEAMS = [['Hash Hoppers', 0, 'Contract Watch', [9, 8, 8], [8, 9, 9]], ['Block Party', 4, 'Bridge Guard', [8, 8, 7], [7, 8, 8]], ['Ledger Lions', 7, 'Oracle Check', [9, 9, 9], [5, 4, 6]],
    ['Node Nomads', 10, 'Fair Vote', [7, 6, 8], [7, 7, 7]], ['Gas Savers', 13, 'Replay Lab', [6, 7, 6], null], ['Merkle Minds', 16, 'Health Vault', [8, 7, 9], [8, 8, 7]], ['Key Keepers', 2, null], ['Proof Pals', 18, null]];
  const JUDGES = ['Sample Judge 1', 'Sample Judge 2', 'Sample Judge 3'];
  const teams = TEAMS.map(([name, p, project, ...marks], i) => {
    const n = i + 1, problem = problems[p % problems.length];
    return { id: 't' + n, number: n, name, status: n === 8 ? 'waitlisted' : 'confirmed', problem_code: problem.code, problem: problem.title, marks, project,
      abstract: 'This is a made-up idea. A real team explains here what it will build and how it answers the problem statement.',
      contact_email: `team${n}@example.test`, contact_phone: '90000 0000' + n, has_account: true, created_at: ago(200 - n * 9),
      members: [1, 2, 3, 4].map(m => ({ id: `m${n}${m}`, name: `Student ${n}${'ABCD'[m - 1]}`, roll_number: `SAMPLE.${n}0${m}`, department: ['CSE', 'ECE', 'AI', 'Cyber Security'][(n + m) % 4], year: 1 + (n + m) % 4, checked_in_at: n < 6 && !(n === 5 && m > 2) ? ago(30) : null })),
      work: project ? [{ round: 'Sample round', title: project, summary: 'A made-up project summary.', file_path: 'sample', repo_url: null, video_url: null }] : [], extra: [] };
  });
  const sent = teams.filter(t => t.project);
  const board = sent.map(t => {
    const reviews = t.marks.map((m, k) => ({ assignment_id: `a${t.number}${k}`, evaluator: JUDGES[(t.number + k) % 3], conflict_reason: null, started: Boolean(m), submitted_at: m && ago(5), comment: m ? 'Clear idea and a good demo. Explain the costs next time.' : '', note: '', total: m && total(m) }));
    const done = reviews.filter(r => r.total != null).map(r => r.total), spread = Math.max(...done) - Math.min(...done);
    return { ...t, reviews, score: done.reduce((a, b) => a + b, 0) / done.length, spread, flagged: spread > 20 || done.length < 2, calculated_at: ago(2), award: null };
  });
  [...board].sort((a, b) => b.score - a.score).forEach((t, i) => { t.place = i + 1; });
  const all = board.flatMap(t => t.reviews), finished = all.filter(r => r.submitted_at).length, people = teams.filter(t => t.status === 'confirmed').flatMap(t => t.members);
  const round = { id: 1, name: 'Sample round', sort: 1, guide: 'Leave names out of your report, video and code.', submissions_open_at: ago(40), submissions_close_at: ago(12), results_published_at: null };
  const news = [{ id: 1, title: 'Welcome aboard', body: 'A sample message for the teams.', audience: 'participants', published_at: ago(30) }, { id: 2, title: 'Before you score', body: 'A sample message for the judges.', audience: 'evaluators', published_at: ago(11) }];
  const TABLES = { tracks, problems, criteria, rounds: [round], announcements: news, site_content: [{ content: {} }],
    event_settings: [{ starts_at: CONFIG.start, ends_at: CONFIG.end, venue: CONFIG.venue, team_size: 4, max_teams: null, registration_opens_at: null, registration_closes_at: null, evaluators_per_team: 2, disagreement_points: 20 }] };
  const users = [['Sample Admin', 'admin', ['admin']], ...JUDGES.map((j, i) => [j, 'judge' + (i + 1), ['evaluator']]), ['Sample Volunteer', 'volunteer', ['volunteer']], ...teams.map(t => [t.members[0].name, 'team' + t.number, [], t]), ['Student without a team', 'new', []]]
    .map(([full_name, mail, roles, t]) => ({ user_id: mail, full_name, email: mail + '@example.test', phone: '90000 00000', confirmed: true, roles, team: t?.name, team_number: t?.number }));

  const mine = sent.slice(0, 5).map((t, i) => ({ assignment_id: 'my' + t.number, round_id: 1, team_number: t.number, problem_code: t.problem_code, title: t.project, summary: 'A made-up project summary. A real team explains here what it built, how it works and how to try it.', abstract: t.abstract, file_path: 'sample', repo_url: null, video_url: null, open: true,
      conflict_reason: null, submitted_at: i < 2 ? ago(5) : null, scores: i < 2 ? { 1: t.marks[0][0], 2: t.marks[0][1], 3: t.marks[0][2] } : i === 2 ? { 1: 7 } : {}, comment_for_team: i < 2 ? 'Clear idea and a good demo.' : '', private_note: '' }));   // the judge page keeps its scores until it is refreshed

  const fresh = new Set();   // checked in on this page, so it can be undone
  const desk = (t, ids = []) => { ids.forEach(id => { t.members.find(m => m.id === id).checked_in_at = new Date().toISOString(); fresh.add(id); }); return { id: t.id, number: t.number, team: t.name, members: t.members.map(m => ({ ...m, can_undo: fresh.has(m.id) })) }; };
  const READ = {
    admin_overview: () => ({ stages: { registration: 'done', submissions: 'done', evaluation: 'now', results: 'next' }, people: people.length, checked_in: people.filter(m => m.checked_in_at).length, no_team: 1, waitlisted: 1, confirmed: 7, submitted: sent.length,
      reviews: all.length, reviews_done: finished, evaluators_per_team: 2, disagreement_points: 20, signals: [{ code: 'evaluators_not_started', n: 1 }, { code: 'scores_apart', n: 1 }, { code: 'waitlisted', n: 1 }],
      tracks: tracks.map(t => { const own = teams.filter(x => x.status === 'confirmed' && problems.find(p => p.code === x.problem_code).track_id === t.id); return { ...t, confirmed: own.length, submitted: own.filter(x => x.project).length }; }),
      log: [['assign evaluators', 11], ['insert announcements', 11], ['edit team', 28, 3], ['insert user_roles', 60]].map(([action, h, team]) => ({ at: ago(h), action, who: 'Sample Admin', team, person: 'Sample Judge 3', details: { after: { role: 'evaluator' } } })) }),
    admin_teams: () => teams,
    find_people: ({ p_search, p_show }) => users.filter(u => (p_show === 'all' || (p_show === 'staff' ? u.roles.length : !u.roles.length && !u.team)) && [u.full_name, u.email, u.team].join(' ').toLowerCase().includes(p_search.trim().toLowerCase())),
    evaluation_board: () => ({ scoring_started: true, teams: board, not_submitted: teams.filter(t => !t.project && t.status === 'confirmed'), evaluators: JUDGES.map((name, i) => { const own = all.filter(r => r.evaluator === name); return { user_id: 'judge' + (i + 1), name, teams: own.length, done: own.filter(r => r.submitted_at).length }; }) }),
    my_assignments: () => mine,
    submit_review: d => { const j = mine.find(x => x.assignment_id === d.p_assignment); Object.assign(j, { scores: { ...d.p_scores }, comment_for_team: d.p_comment, private_note: d.p_note, submitted_at: d.p_final ? new Date().toISOString() : null }); return true; },
    declare_conflict: d => { mine.find(x => x.assignment_id === d.p_assignment).conflict_reason = d.p_reason; return true; },
    check_in: ({ p_members }) => desk(teams[4], p_members),
    check_in_team: ({ p_team, p_members }) => desk(teams.find(t => t.id === p_team), p_members),
    find_team: ({ p_search }) => teams.filter(t => t.status === 'confirmed' && [t.name, `team ${t.number}`, ...t.members.flatMap(m => [m.name, m.roll_number])].join('|').toLowerCase().includes(p_search.trim().toLowerCase())).slice(0, 8).map(t => ({ id: t.id, number: t.number, team: t.name, names: t.members.map(m => m.name).join(', ') })),
    undo_check_in: ({ p_member }) => { teams.flatMap(t => t.members).find(m => m.id === p_member).checked_in_at = null; fresh.delete(p_member); return true; }
  };
  const stop = async () => { throw new Error('This is a sample page, so nothing was changed.'); };
  const best = [...board].sort((a, b) => a.place - b.place)[0];
  return {
    connected: true, test: true, signedIn: async () => true, codeStep: async () => 'done',
    home: async () => ({ roles: ['admin', 'evaluator', 'volunteer'], profile: { full_name: 'Sample Student' }, team: { ...best, can_change: false }, ticket: 'sample00-0000-4000-8000-000000000000' }),
    call: async (name, details = {}) => READ[name] ? structuredClone(READ[name](details)) : stop(),
    list: async (table, order, match = {}) => structuredClone(TABLES[table].filter(r => Object.entries(match).every(([k, v]) => r[k] === v))),
    notices: async () => news, save: stop, remove: stop, upload: stop, restore: stop, dropFile: stop, fileLink: stop,
    myWork: async () => [{ round_id: 1, name: 'Sample round', guide: round.guide, opens_at: round.submissions_open_at, closes_at: round.submissions_close_at, open: false, work: { title: best.project, summary: 'A made-up project summary.', file_path: 'sample', repo_url: null, video_url: null } }],
    myResults: async () => [{ round: 'Sample round', place: best.place, score: best.score, award: 'Sample award', comments: best.reviews.map(r => r.comment) }]
  };
})();

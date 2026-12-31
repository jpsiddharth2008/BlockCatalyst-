// Everything that can change lives here. Edit, save, republish.
// This file is public: anyone can read it, so add nothing that must stay secret.

// THE ONLINE LOGIN SERVICE: paste two values from Supabase between the quotes (see DEPLOY.md).
// url: the Project URL, https://....supabase.co    key: the PUBLISHABLE key, it starts with sb_publishable_
// NEVER paste the secret key (sb_secret_... or service_role) here: anyone could read it and change everything.
// While either one is empty, the online site is a preview: the pages open but send nothing.
const ONLINE = {
  url: 'https://zxevbrzndehbejfmvool.supabase.co',
  key: 'sb_publishable_TfJz-UE8d889H9eqTPy0sg_Nxnurh4N'
};

const CONFIG = {
  start: '2027-02-12T16:00:00+05:30',   // also runs the countdown
  end: '2027-02-13T16:00:00+05:30',
  venue: 'AB3, first floor',
  format: 'In person',
  duration: '24 hours',
  eligibility: 'UG and PG students of Amrita, Coimbatore',
  entryFee: null,     // e.g. 'Free'
  teamSize: '4 members',
  submit: null,       // e.g. 'Code, a short report and a demo video'
  judging: null,      // what judges look for
  judges: null,       // who the judges are
  certificates: null,
  foodAndStay: null,
  mentors: null,
  contact: null,      // public email or phone for questions
  rulesUrl: null,     // link to the rules once they are written
  // When registration opens and closes, e.g. '2027-01-10T09:00:00+05:30'. null = to be announced. Admins set them on Event details.
  registrationOpens: null,
  registrationCloses: null,
  // The login service. null = preview: the pages work but send nothing.
  // On this computer, port 5185 uses the test backend (see backend/README.md). Both values are safe to be public.
  // Every other web address uses ONLINE, at the top of this file. Pages opened from a folder, such as demo/, never do.
  accounts: location.host === 'localhost:5185' ? { url: 'http://127.0.0.1:54321', key: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH', google: false }
    : ONLINE.url && ONLINE.key && location.protocol !== 'file:' ? { url: ONLINE.url.trim().replace(/\/+$/, ''), key: ONLINE.key.trim(), google: false } : null,

  // The 7 blocks of the train, front to back. Change the labels here.
  // Their details come from the fields above.
  blocks: ['When and where', 'Who can join', 'Your team', 'How it works', 'Judging', 'What you get', 'Your block'],

  // Stage names are suggestions. Fill in date when known, e.g. '12 March 2027'.
  timeline: [
    { name: 'Registration opens', date: null },
    { name: 'Registration closes', date: null, closes: true },   // also shown on the last block
    { name: 'Hackathon', date: '12 and 13 February 2027' },
    { name: 'Winners announced', date: null }
  ],

  // Fill in value to open a crate, e.g. value: 'Rs 00,000'
  prizes: [
    { place: '1st', value: null },
    { place: '2nd', value: null },
    { place: '3rd', value: null }
  ],

  sponsors: [],       // e.g. { name: 'Company', logo: 'assets/company.png', url: 'https://...' }

  // A problem can have a third part, its description in 2 or 3 lines: ['CODE', 'Title', 'Description']. Admins edit them on Event details.
  // dark: true means the carriage colour needs dark lettering
  tracks: [
    { name: 'Smart Contract Security & Formal Verification', color: '#c8402f', problems: [
      ['BRIG26-A0H-PS01', 'AI-Powered Smart Contract Vulnerability Detection and Remediation'],
      ['BRIG26-A0H-PS02', 'Automated Formal Verification of Smart Contract Business Logic'],
      ['BRIG26-A0H-PS03', 'Runtime Security Monitoring and Attack Detection for Smart Contracts'],
      ['BRIG26-A0H-PS04', 'Secure Smart Contract Upgradeability and Proxy Verification'] ] },
    { name: 'Cross-Chain Interoperability & Bridge Security', color: '#1f6f6a', problems: [
      ['BRIG26-A0H-PS05', 'Cross-Chain Transaction Consistency Verification Framework'],
      ['BRIG26-A0H-PS06', 'Attack-Resistant Blockchain Bridge Monitoring System'],
      ['BRIG26-A0H-PS07', 'Multi-Chain Smart Contract Dependency and Risk Analyzer'] ] },
    { name: 'Oracle Security, Data Trust & Privacy', color: '#eab03c', dark: true, problems: [
      ['BRIG26-A0H-PS08', 'Trustworthy Oracle Data Validation and Provenance Platform'],
      ['BRIG26-A0H-PS09', 'Privacy-Preserving Smart Contract Verification Using Zero-Knowledge Proofs'],
      ['BRIG26-A0H-PS10', 'Decentralized Identity and Credential Verification Framework'] ] },
    { name: 'Decentralized Governance & Incentive Security', color: '#2f5f95', problems: [
      ['BRIG26-A0H-PS11', 'Attack-Resistant Decentralized Governance Framework'],
      ['BRIG26-A0H-PS12', 'Incentive-Compatible Smart Contract Mechanism Designer'],
      ['BRIG26-A0H-PS13', 'Adaptive Access Control and Privilege Escalation Detection'] ] },
    { name: 'Incident Response, Resilience & Security Benchmarking', color: '#7d3f68', problems: [
      ['BRIG26-A0H-PS14', 'Automated Smart Contract Incident Response and Recovery Platform'],
      ['BRIG26-A0H-PS15', 'Adversarial Smart Contract Security Testing and Benchmarking Suite'],
      ['BRIG26-A0H-PS16', 'Blockchain Incident Forensics and Evidence Provenance System'] ] },
    { name: 'Real-World Trustworthy Blockchain Applications', color: '#df8234', dark: true, problems: [
      ['BRIG26-A0H-PS17', 'Trustworthy Blockchain Framework for Healthcare Data Exchange'],
      ['BRIG26-A0H-PS18', 'Tamper-Evident Supply Chain Verification and Traceability'],
      ['BRIG26-A0H-PS19', 'Secure Blockchain-Based IoT Device Coordination Framework'],
      ['BRIG26-A0H-PS20', 'Verifiable Digital Public Infrastructure for Multi-Agency Services'] ] },
    { name: null, color: '#8fc3cf', dark: true, problems: [] },   // track 7, to be announced
    { name: null, color: '#6f9a63', dark: true, problems: [] }    // track 8, to be announced
  ]
};

/* Where registration stands: 'soon', 'open' or 'closed', and the sentence every page shows.
   The test backend opens registration in the year 2000, which is not a real date to show (see seed.sql). */
CONFIG.registration = () => {
  const opens = CONFIG.registrationOpens && new Date(CONFIG.registrationOpens), closes = CONFIG.registrationCloses && new Date(CONFIG.registrationCloses), now = Date.now();
  const say = d => { const z = { timeZone: 'Asia/Kolkata' }; return `${d.toLocaleDateString('en-GB', { ...z, dateStyle: 'long' })}, ${d.toLocaleTimeString('en-GB', { ...z, hour: 'numeric', minute: '2-digit', hour12: true }).replace(':00', '')}`; };
  if (!opens) return { state: 'soon', text: 'Registration is not open yet. The date is to be announced.' };
  if (now < opens) return { state: 'soon', text: `Registration opens on ${say(opens)}.` };
  if (closes && now >= closes) return { state: 'closed', text: 'Registration is closed.' };
  if (opens.getFullYear() < 2002) return { state: 'open', test: true, text: 'Test site: registration is open here for trying it out. The real date is to be announced.' };
  return { state: 'open', text: `Registration is open${closes ? ` until ${say(closes)}` : ''}.` };
};

/* The dates in words, always in Indian time: "12 and 13 February 2027" and "4 pm on 12 Feb to 4 pm on 13 Feb". */
CONFIG.days = () => {
  if (!CONFIG.start) return null;
  const say = (d, o) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', ...o });
  const last = say(CONFIG.end || CONFIG.start, { dateStyle: 'long' }), first = say(CONFIG.start, { dateStyle: 'long' });
  if (first === last) return first;
  const month = { month: 'long', year: 'numeric' };
  return `${say(CONFIG.start, month) === say(CONFIG.end, month) ? say(CONFIG.start, { day: 'numeric' }) : first} and ${last}`;
};
CONFIG.hours = () => {
  if (!CONFIG.start || !CONFIG.end) return null;
  const say = d => { const t = new Date(d), z = { timeZone: 'Asia/Kolkata' };
    return `${t.toLocaleTimeString('en-GB', { ...z, hour: 'numeric', minute: '2-digit', hour12: true }).replace(':00', '')} on ${t.toLocaleDateString('en-GB', { ...z, day: 'numeric', month: 'short' })}`; };
  return `${say(CONFIG.start)} to ${say(CONFIG.end)}`;
};

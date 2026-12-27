// Everything that can change lives here. Edit, save, republish.
// This file is public: anyone can read it, so add nothing that must stay secret.
const CONFIG = {
  start: null,        // countdown, with time zone, e.g. '2027-03-12T09:00:00+05:30'
  venue: null,        // e.g. 'Name of the hall, campus'
  format: null,       // 'In person' or 'Online'
  duration: null,     // e.g. '36 hours'
  eligibility: null,  // who can join, e.g. 'Any college student'
  otherColleges: null,// can other colleges join, e.g. 'Yes'
  entryFee: null,     // e.g. 'Free'
  teamSize: null,     // e.g. '2 to 4 people'
  joinAlone: null,    // e.g. 'Yes, we help you find a team'
  mixedTeams: null,   // can one team mix colleges, e.g. 'Yes'
  submit: null,       // e.g. 'Code, a short report and a demo video'
  judging: null,      // what judges look for
  judges: null,       // who the judges are
  certificates: null,
  foodAndStay: null,
  mentors: null,
  contact: null,      // public email or phone for questions
  rulesUrl: null,     // link to the rules once they are written
  // The login service. null = preview: the pages work but send nothing.
  // On this computer, port 5184 uses the test backend (see backend/README.md). Both values are safe to be public.
  accounts: location.host === 'localhost:5184' ? { url: 'http://127.0.0.1:54321', key: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH', google: false } : null,

  // The 7 blocks of the train, front to back. Change the labels here.
  // Their details come from the fields above.
  blocks: ['When and where', 'Who can join', 'Your team', 'How it works', 'Judging', 'What you get', 'Your block'],

  // Stage names are suggestions. Fill in date when known, e.g. '12 March 2027'.
  timeline: [
    { name: 'Registration opens', date: null },
    { name: 'Registration closes', date: null, closes: true },   // also shown on the last block
    { name: 'Hackathon begins', date: null },
    { name: 'Winners announced', date: null }
  ],

  // Fill in value to open a crate, e.g. value: 'Rs 00,000'
  prizes: [
    { place: '1st', value: null },
    { place: '2nd', value: null },
    { place: '3rd', value: null }
  ],

  sponsors: [],       // e.g. { name: 'Company', logo: 'assets/company.png', url: 'https://...' }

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

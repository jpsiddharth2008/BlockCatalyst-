-- The tracks and problem statements from site-train/config.js. Tracks 7 and 8 can be added by an admin later.
insert into public.tracks (id, name, color, dark) values
  (1, 'Smart Contract Security & Formal Verification', '#c8402f', false),
  (2, 'Cross-Chain Interoperability & Bridge Security', '#1f6f6a', false),
  (3, 'Oracle Security, Data Trust & Privacy', '#eab03c', true),
  (4, 'Decentralized Governance & Incentive Security', '#2f5f95', false),
  (5, 'Incident Response, Resilience & Security Benchmarking', '#7d3f68', false),
  (6, 'Real-World Trustworthy Blockchain Applications', '#df8234', true);

insert into public.problems (code, track_id, title, sort) values
  ('BRIG26-A0H-PS01', 1, 'AI-Powered Smart Contract Vulnerability Detection and Remediation', 1),
  ('BRIG26-A0H-PS02', 1, 'Automated Formal Verification of Smart Contract Business Logic', 2),
  ('BRIG26-A0H-PS03', 1, 'Runtime Security Monitoring and Attack Detection for Smart Contracts', 3),
  ('BRIG26-A0H-PS04', 1, 'Secure Smart Contract Upgradeability and Proxy Verification', 4),
  ('BRIG26-A0H-PS05', 2, 'Cross-Chain Transaction Consistency Verification Framework', 1),
  ('BRIG26-A0H-PS06', 2, 'Attack-Resistant Blockchain Bridge Monitoring System', 2),
  ('BRIG26-A0H-PS07', 2, 'Multi-Chain Smart Contract Dependency and Risk Analyzer', 3),
  ('BRIG26-A0H-PS08', 3, 'Trustworthy Oracle Data Validation and Provenance Platform', 1),
  ('BRIG26-A0H-PS09', 3, 'Privacy-Preserving Smart Contract Verification Using Zero-Knowledge Proofs', 2),
  ('BRIG26-A0H-PS10', 3, 'Decentralized Identity and Credential Verification Framework', 3),
  ('BRIG26-A0H-PS11', 4, 'Attack-Resistant Decentralized Governance Framework', 1),
  ('BRIG26-A0H-PS12', 4, 'Incentive-Compatible Smart Contract Mechanism Designer', 2),
  ('BRIG26-A0H-PS13', 4, 'Adaptive Access Control and Privilege Escalation Detection', 3),
  ('BRIG26-A0H-PS14', 5, 'Automated Smart Contract Incident Response and Recovery Platform', 1),
  ('BRIG26-A0H-PS15', 5, 'Adversarial Smart Contract Security Testing and Benchmarking Suite', 2),
  ('BRIG26-A0H-PS16', 5, 'Blockchain Incident Forensics and Evidence Provenance System', 3),
  ('BRIG26-A0H-PS17', 6, 'Trustworthy Blockchain Framework for Healthcare Data Exchange', 1),
  ('BRIG26-A0H-PS18', 6, 'Tamper-Evident Supply Chain Verification and Traceability', 2),
  ('BRIG26-A0H-PS19', 6, 'Secure Blockchain-Based IoT Device Coordination Framework', 3),
  ('BRIG26-A0H-PS20', 6, 'Verifiable Digital Public Infrastructure for Multi-Agency Services', 4);

insert into public.colleges (name, state) values ('Amrita Vishwa Vidyapeetham', null);

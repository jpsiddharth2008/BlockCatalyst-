// Keeps the date, time and place on the About and B-RIG pages the same as everywhere else.
const facts = () => Object.entries({ 'f-days': CONFIG.days(), 'f-hours': CONFIG.hours(), 'f-venue': CONFIG.venue }).forEach(([id, text]) => {
  const el = document.getElementById(id); if (el && text) el.textContent = text;
});
facts(); addEventListener('details', facts);

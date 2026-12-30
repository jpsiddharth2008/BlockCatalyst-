// Keeps the date, time, place, contact and registration news the same on every page that shows them.
/* an email address or a phone number becomes a link */
const contactLink = () => {
  const c = CONFIG.contact, safe = String(c || '').replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
  if (!c) return 'Contact: to be announced.';
  if (/^[^\s@]+@[^\s@]+$/.test(c)) return `<a href="mailto:${safe}">${safe}</a>`;
  return /^\+?[\d ()-]{8,20}$/.test(c) ? `<a href="tel:${c.replace(/[^\d+]/g, '')}">${safe}</a>` : safe;
};
const facts = () => {
  Object.entries({ 'f-days': CONFIG.days(), 'f-hours': CONFIG.hours(), 'f-venue': CONFIG.venue }).forEach(([id, text]) => {
    const el = document.getElementById(id); if (el && text) el.textContent = text;
  });
  document.querySelectorAll('[data-contact]').forEach(el => { el.innerHTML = contactLink(); });
  document.querySelectorAll('[data-signup]').forEach(el => { el.textContent = CONFIG.registration().text; });
};
facts(); addEventListener('details', facts);

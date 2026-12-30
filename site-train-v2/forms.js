// Shared by every page with a form: plain messages beside the box that needs attention, and buttons that say what they are doing.
const problemWith = el => {
  const v = el.validity, text = el.value.trim();
  if (el.type === 'checkbox') return el.required && !el.checked ? 'Tick this to carry on.' : '';
  if (v.valueMissing || (el.required && !text)) return el.tagName === 'SELECT' ? 'Choose one.' : 'Fill this in.';
  if (v.typeMismatch) return el.type === 'url' ? 'Start the link with https://.' : 'Enter an email like name@college.edu.';
  if (v.patternMismatch) return el.dataset.hint || (el.type === 'url' ? 'Start the link with https://.' : 'Check this.');
  if (v.badInput) return el.type === 'number' ? 'Enter a number.' : 'Check this.';
  if (v.rangeUnderflow) return `Use ${el.min} or more.`;
  if (v.rangeOverflow) return `Use ${el.max} or less.`;
  if (v.stepMismatch) return el.step === '0.1' ? 'Use one decimal at most.' : 'Use a whole number.';
  if (v.tooShort || (el.minLength > 0 && text && text.length < el.minLength)) return `Use ${el.minLength} characters or more.`;
  if (el.dataset.letters && !/\p{L}.*\p{L}/u.test(text)) return `Use letters for the ${el.dataset.letters}.`;
  return '';
};
let errorCount = 0;
function mark(el) {
  const msg = problemWith(el), field = el.closest('.field') || el.closest('label') || el.parentElement;
  let note = field.querySelector('.error');
  if (!msg) { note?.remove(); el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); return true; }
  if (!note) { note = document.createElement('span'); note.className = 'error'; note.id = `error-${++errorCount}`; field.append(note); }
  note.textContent = msg;
  el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', note.id);
  return false;
}
/* the browser still checks the forms, but our message replaces its pop-up */
let firstWrong = null;
document.addEventListener('invalid', e => {
  e.preventDefault(); mark(e.target);
  if (!firstWrong) { firstWrong = e.target; setTimeout(() => { firstWrong.focus(); firstWrong = null; }); }
}, true);
for (const kind of ['input', 'change']) document.addEventListener(kind, e => { if (e.target.matches?.('[aria-invalid]')) mark(e.target); });

/* the button that was just pressed says what is happening until busy()'s answer is called */
let pressed = null;
const notePress = b => { pressed = b; setTimeout(() => { if (pressed === b) pressed = null; }); };
document.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b) notePress(b); }, true);
document.addEventListener('submit', e => { if (e.submitter) notePress(e.submitter); }, true);
function busy() {
  const b = pressed; pressed = null;
  if (!b || b.children.length) return () => {};
  const label = b.textContent, word = b.dataset.busy || (b.type === 'submit' ? 'Saving…' : 'Working…');
  const timer = setTimeout(() => { b.style.minWidth = `${b.offsetWidth}px`; b.textContent = word; }, 150);
  return () => { clearTimeout(timer); b.style.minWidth = ''; if (b.textContent === word) b.textContent = label; };
}

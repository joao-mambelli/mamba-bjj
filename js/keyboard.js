/**
 * Phone keyboard that is easy to close (ported from mambelli-odontec, js/teclado.js):
 * - Enter in single-line fields means "done" (closes the keyboard) instead of "next field".
 * - With a text field focused, the keyboard closes and the field loses focus when the user taps outside it, swipes
 *   (even over the field) or uses Android back (Android closes the keyboard by itself without telling the page; we
 *   notice it by the visible area growing back, and blur the field).
 * - Fields with the class "upper" are upper case: the keyboard opens in capitals and lower case typed letters
 *   become capitals (the CSS also shows them in capitals).
 */

const NO_KEYBOARD = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image', 'hidden', 'date', 'time', 'datetime-local', 'month', 'week']);

export function isTextField(el) {
  if (!el || el === document.body) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA') return !el.readOnly && !el.disabled;
  if (el.tagName === 'INPUT') return !NO_KEYBOARD.has((el.type || 'text').toLowerCase()) && !el.readOnly && !el.disabled;
  return false;
}

function focusedField() {
  const el = document.activeElement;
  return isTextField(el) ? el : null;
}

export function closeKeyboard() {
  const el = focusedField();
  if (el) el.blur();
}

const SWIPE_MIN = 10; // px: less than this is a tap, not a swipe

/** Upper-cases the field value without moving the caret (Portuguese letters keep their length). */
function toUpper(el) {
  const v = el.value;
  const up = v.toLocaleUpperCase('pt-BR');
  if (up === v || up.length !== v.length) return;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  el.value = up;
  if (start !== null && document.activeElement === el) el.setSelectionRange(start, end);
}

const isUpper = (el) => !!(el && el.classList && el.classList.contains('upper'));

export function setupKeyboard() {
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el.tagName === 'INPUT' && isTextField(el) && !el.hasAttribute('enterkeyhint')) el.setAttribute('enterkeyhint', 'done');
    if (isUpper(el) && !el.hasAttribute('autocapitalize')) el.setAttribute('autocapitalize', 'characters');
  });
  // Upper case in the capture phase, before the screens' listeners. During composition (Gboard suggestions) the
  // value is not touched, or letters would be duplicated; it changes when the composition ends.
  document.addEventListener('input', (e) => {
    if (isUpper(e.target) && !e.isComposing) toUpper(e.target);
  }, true);
  document.addEventListener('compositionend', (e) => {
    const el = e.target;
    if (!isUpper(el) || el.value === el.value.toLocaleUpperCase('pt-BR')) return;
    toUpper(el);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const el = e.target;
    if (el.tagName !== 'INPUT' || !isTextField(el)) return;
    if (!el.form) e.preventDefault(); // inside a <form> Enter still submits
    el.blur();
  });

  // Tap outside the focused field. Uses click (not touchstart) so the keyboard only closes after the tap chose its
  // target: the tapped button does not move away from under the finger when the screen grows.
  document.addEventListener('click', (e) => {
    const el = focusedField();
    if (!el) return;
    const target = e.target;
    if (target === el || el.contains(target) || isTextField(target)) return;
    if (target.closest && target.closest('[data-own-keyboard]')) return; // the app's numeric keyboard
    const label = target.closest && target.closest('label');
    if (label && label.control === el) e.preventDefault();
    el.blur();
  }, true);

  // Swiping anywhere (also over the field) closes the keyboard.
  let x0 = null;
  let y0 = null;
  document.addEventListener('touchstart', (e) => {
    if (!focusedField() || e.touches.length !== 1 || (e.target.closest && e.target.closest('[data-own-keyboard]'))) { x0 = null; return; }
    x0 = e.touches[0].clientX;
    y0 = e.touches[0].clientY;
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', (e) => {
    if (x0 === null) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - x0) < SWIPE_MIN && Math.abs(t.clientY - y0) < SWIPE_MIN) return;
    x0 = null;
    closeKeyboard();
  }, { passive: true, capture: true });

  // Android back with the keyboard open: Android closes it without telling the page, and the field would stay
  // focused. The visible area growing back tells us the keyboard closed.
  const vv = window.visualViewport;
  if (vv) {
    let full = vv.height;
    let open = false;
    vv.addEventListener('resize', () => {
      const h = vv.height;
      if (!focusedField()) { open = false; full = h; return; }
      if (h > full) full = h;
      if (h < full - 120) { open = true; return; }
      if (open && h >= full - 60) { open = false; closeKeyboard(); }
    });
    window.addEventListener('orientationchange', () => { open = false; full = 0; setTimeout(() => { full = vv.height; }, 400); });
  }
}

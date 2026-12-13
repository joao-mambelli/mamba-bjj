/**
 * The app's own numeric keyboard (ported and simplified from mambelli-odontec, js/teclado-valor.js).
 *
 * Fields with data-keypad="<mask>" (cpf, date, phone...) open this keyboard instead of the phone's. They must be
 * type="text" with inputmode="none": with type="tel" Android opens its own numeric keyboard together with ours.
 * Keys 0–9 and backspace; each key goes in at the caret and the field gets its mask again (rules.js), keeping the
 * caret after the same digit. The bar shows Clear, the value and Done.
 *
 * It closes like the phone keyboard: Done, tapping outside, swiping (keyboard.js blurs the field) and Android back
 * (the keyboard is a popup, see registerPopup).
 */
import { registerPopup } from './ui.js';
import { isTextField } from './keyboard.js';
import {
  maskCpf, maskDate, onlyDigits, typeDigit, caretPosition,
} from './rules.js';

/** Masks by data-keypad value. Add new ones here (phone, CEP, year...). */
const MASKS = {
  cpf: { mask: maskCpf, max: 11 },
  date: { mask: maskDate, max: 8 },
};
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'backspace'];
const ICON_BACKSPACE = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="M17 9l-6 6M11 9l6 6"/></svg>';

let panel = null;
let target = null;
let release = null;
let hideLater = 0;

export const isKeypadField = (el) => !!(el && el.tagName === 'INPUT' && el.dataset && MASKS[el.dataset.keypad]);

function createPanel() {
  panel = document.createElement('section');
  panel.className = 'keypad';
  panel.dataset.ownKeyboard = '';
  panel.setAttribute('aria-label', 'Numeric keyboard');
  panel.hidden = true;
  panel.innerHTML = `<div class="kp-bar">
      <button type="button" class="kp-clear" data-key="clear">Clear</button>
      <span class="kp-value" aria-live="polite"></span>
      <button type="button" class="kp-done" data-key="done">Done</button>
    </div>
    <div class="kp-keys">${KEYS.map((k) => (k
    ? `<button type="button" class="kp-key${k === 'backspace' ? ' kp-dark' : ''}" data-key="${k}"${k === 'backspace' ? ' aria-label="Backspace"' : ''}>${k === 'backspace' ? ICON_BACKSPACE : k}</button>`
    : '<span aria-hidden="true"></span>')).join('')}</div>`;
  // The keys never take the focus from the field (the caret stays there).
  panel.addEventListener('pointerdown', (e) => e.preventDefault());
  panel.addEventListener('mousedown', (e) => e.preventDefault());
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-key]');
    if (b) press(b.dataset.key);
  });
  document.body.appendChild(panel);
}

function press(key) {
  if (key === 'done') { close(); return; }
  if (!target || !target.isConnected) { close(); return; }
  const { mask, max } = MASKS[target.dataset.keypad];
  const text = target.value;
  const start = target.selectionStart ?? text.length;
  const end = target.selectionEnd ?? text.length;
  const { digits, after } = key === 'clear' ? { digits: '', after: 0 } : typeDigit(text, start, end, key);
  if (digits.length > max) return; // already complete
  const value = mask(digits);
  target.value = value;
  const pos = caretPosition(value, after);
  target.setSelectionRange(pos, pos);
  target.dispatchEvent(new Event('input', { bubbles: true }));
  updateBar();
}

function updateBar() {
  if (panel && target) panel.querySelector('.kp-value').textContent = target.value || target.placeholder || '';
}

function caretAtEnd(el) {
  const end = el.value.length;
  if (el.selectionStart !== end || el.selectionEnd !== end) el.setSelectionRange(end, end);
}

function open(el) {
  if (!panel) createPanel();
  target = el;
  caretAtEnd(el);
  updateBar();
  if (!panel.classList.contains('open')) {
    clearTimeout(hideLater);
    panel.hidden = false;
    void panel.offsetHeight; // paint below the screen first, so the slide-up animates
    panel.classList.add('open');
    document.body.classList.add('with-keypad');
    document.documentElement.style.setProperty('--keypad-height', panel.offsetHeight + 'px');
    release = registerPopup(() => close());
  }
  requestAnimationFrame(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }));
}

export function close() {
  if (!panel || !panel.classList.contains('open')) return;
  panel.classList.remove('open');
  clearTimeout(hideLater);
  hideLater = setTimeout(() => { if (!panel.classList.contains('open')) panel.hidden = true; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260);
  document.body.classList.remove('with-keypad');
  const el = target;
  target = null;
  const r = release;
  release = null;
  if (r) r();
  if (el && document.activeElement === el) el.blur();
}

/** Waits for the phone keyboard to go down (the visible area grows); at most 400 ms. */
function waitPhoneKeyboardClose() {
  return new Promise((ok) => {
    const vv = window.visualViewport;
    let done = false;
    const finish = () => { if (done) return; done = true; if (vv) vv.removeEventListener('resize', onResize); ok(); };
    const h0 = vv ? vv.height : 0;
    const onResize = () => { if (vv.height > h0 + 60) setTimeout(finish, 50); };
    if (vv) vv.addEventListener('resize', onResize);
    setTimeout(finish, 400);
  });
}

export function setupNumericKeyboard() {
  // Android does not hide an open phone keyboard when the focus moves to a field with inputmode="none": it stays
  // open. So, coming from a text field, the field drops the focus, the phone keyboard goes down and only then the
  // focus comes back and our keyboard goes up.
  let leftText = 0;
  let waitingFor = null;
  document.addEventListener('focusout', (e) => {
    if (isTextField(e.target) && !isKeypadField(e.target)) leftText = Date.now();
  }, true);
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!isKeypadField(el)) return;
    if (el.getAttribute('inputmode') !== 'none') el.setAttribute('inputmode', 'none');
    if (Date.now() - leftText < 500 && matchMedia('(pointer: coarse)').matches) {
      leftText = 0;
      waitingFor = el;
      el.blur();
      waitPhoneKeyboardClose().then(() => {
        if (waitingFor !== el) return;
        waitingFor = null;
        const free = !document.activeElement || document.activeElement === document.body;
        if (el.isConnected && !el.disabled && free) el.focus({ preventScroll: true });
      });
      return;
    }
    open(el);
  });
  // Leaving the field: if the focus went to another keypad field, the keyboard only changes target.
  document.addEventListener('focusout', (e) => {
    if (!isKeypadField(e.target) || waitingFor === e.target) return;
    setTimeout(() => {
      if (isKeypadField(document.activeElement)) return;
      close();
    }, 0);
  });
  // Typing on a physical keyboard (computer) keeps the mask.
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!isKeypadField(el) || e.isTrusted === false) return;
    const { mask, max } = MASKS[el.dataset.keypad];
    const masked = mask(onlyDigits(el.value).slice(0, max));
    if (masked !== el.value) el.value = masked;
  }, true);
}

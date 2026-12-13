/**
 * Pure rules: no DOM, no Firebase. Text, digits and masks, CPF, dates, colors. Everything here has unit tests
 * (tests/rules.test.mjs) and is safe to import from Node.
 */

export function onlyDigits(s) {
  return String(s || '').replace(/\D/g, '');
}

/** Upper case for display and storage of names (pt-BR rules, letters keep their length). */
export const upper = (s) => String(s || '').toLocaleUpperCase('pt-BR');

/**
 * A key of the app's numeric keyboard with the caret (or a selection) anywhere in the field.
 * text: field value; start/end: selection; key: '0'–'9' or 'backspace'.
 * Returns the new digits (without mask) and how many digits stay after the caret.
 * With a selection, a digit replaces the selected digits and backspace deletes only them.
 */
export function typeDigit(text, start, end, key) {
  const t = String(text || '');
  let before = onlyDigits(t.slice(0, start));
  const after = onlyDigits(t.slice(end));
  if (key === 'backspace') { if (start === end) before = before.slice(0, -1); } else before += key;
  return { digits: before + after, after: after.length };
}

/** Caret position in a masked text that leaves `after` digits to its right (right after the previous digit). */
export function caretPosition(text, after) {
  const t = String(text || '');
  const before = onlyDigits(t).length - after;
  if (after <= 0) return t.length;
  if (before <= 0) return Math.max(0, t.search(/\d/));
  let n = 0;
  for (let i = 0; i < t.length; i += 1) if (/\d/.test(t[i]) && (n += 1) === before) return i + 1;
  return t.length;
}

// ---------- CPF ----------

/** 12345678909 → 123.456.789-09 (partial input is masked as it grows). */
export function maskCpf(s) {
  const d = onlyDigits(s).slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
}

/** Valid CPF: 11 digits, not all equal, both check digits right. Accepts it masked or not. */
export function validCpf(s) {
  const d = onlyDigits(s);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const check = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return check(9) === Number(d[9]) && check(10) === Number(d[10]);
}

/** CPF shown on screen without exposing it whole: ***.456.789-** */
export function hideCpf(s) {
  const m = maskCpf(s);
  return m.length === 14 ? '***.' + m.slice(4, 11) + '-**' : m;
}

// ---------- Dates (stored as ISO "yyyy-mm-dd"; shown as dd/mm/yyyy) ----------

export const pad = (n) => String(n).padStart(2, '0');

/** Today at noon, local time (noon avoids the day changing with time zones). */
export function todayNoon(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
}

export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "2026-12-13" → Date at noon, or null. */
export function parseIsoDate(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

/** "2026-12-13" → "13/12/2026" ('' when invalid). */
export function formatDate(iso) {
  const d = parseIsoDate(iso);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '';
}

/** "13122026" or "13/12/2026" → "2026-12-13" ('' when incomplete or invalid). */
export function dateFromDigits(s) {
  const d = onlyDigits(s);
  if (d.length !== 8) return '';
  const iso = `${d.slice(4)}-${d.slice(2, 4)}-${d.slice(0, 2)}`;
  return parseIsoDate(iso) ? iso : '';
}

/** dd/mm/yyyy mask while typing. */
export function maskDate(s) {
  const d = onlyDigits(s).slice(0, 8);
  return d.replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2})\/(\d{2})(\d)/, '$1/$2/$3');
}

// ---------- Search ----------

/** Text without accents, in lower case, for search. */
export const normalize = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Search terms stored in a document: every prefix (from 1 letter) of every word. A query with
 * where('search', 'array-contains', prefix) then finds "jo" in "MARIA JOSÉ". Capped to keep documents small.
 */
export function searchTerms(...texts) {
  const out = new Set();
  texts.map(normalize).join(' ').split(/\s+/).filter(Boolean).forEach((w) => {
    for (let i = 1; i <= Math.min(w.length, 15); i++) out.add(w.slice(0, i));
  });
  return [...out];
}

// ---------- Colors ----------

/** Color of the Android status bar with semi-transparent dark layers over it: '#RRGGBB'. */
export function blendColor(base, layers = []) {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16));
  let color = rgb(base);
  for (const [hex, opacity] of layers) {
    const a = Math.max(0, Math.min(1, Number(opacity) || 0));
    const c = rgb(hex);
    color = color.map((v, i) => v * (1 - a) + c[i] * a);
  }
  return '#' + color.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

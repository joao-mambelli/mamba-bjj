/**
 * Shared screen pieces: HTML escaping, icons, headers, bottom bar, chips, bottom sheets, the "Loading" layer,
 * the Android status bar color, popups in the history (Android back) and the unsaved-changes guard.
 *
 * Ported from mambelli-odontec (js/ui.js), where each of these behaviors was tuned on a real Android phone.
 * Read docs/architecture.md, "Android back and the history", before changing the popup/history code.
 */
import { blendColor } from './rules.js';

/** App version shown in Settings. Change together with VERSION in sw.js. */
export const APP_VERSION = 1;

/** Escapes text coming from the database before putting it in HTML. */
export function esc(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const svg = (d, { size = 22, stroke = 2 } = {}) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const icon = {
  back: () => svg('<path d="M15 18l-6-6 6-6"/>', { size: 26 }),
  chevron: () => svg('<path d="M9 18l6-6-6-6"/>', { size: 20 }),
  plus: () => svg('<path d="M12 5v14M5 12h14"/>'),
  search: () => svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', { size: 20 }),
  share: () => svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>', { size: 20 }),
  doc: () => svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
  key: () => svg('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>', { size: 32 }),
  tab: {
    students: () => svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>'),
    gyms: () => svg('<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M10 21v-6h4v6"/>'),
    settings: () => svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  },
};

// ---------- Headers and bottom bar ----------

/** Header of inner screens: back + title, and optional content on the right. */
export function header(title, { subtitle = '', right = '', back = 'Back' } = {}) {
  const titles = subtitle
    ? `<div class="hdr-titles"><h1 class="hdr-title">${esc(title)}</h1><span class="hdr-sub">${esc(subtitle)}</span></div>`
    : `<h1 class="hdr-title">${esc(title)}</h1>`;
  // Title centered: back on the left, title in the middle and, on the right, the action or an empty box of the
  // same width, so the title stays centered.
  return `<header class="hdr">
    <div class="hdr-left"><button type="button" class="btn-back" data-back aria-label="${esc(back)}">${icon.back()}</button></div>
    ${titles}
    <div class="hdr-right">${right}</div>
  </header>`;
}

/** Main tabs, in bar order. app.js uses the same order for the sideways animations and swipes. */
export const TABS = [
  { id: 'students', label: 'Students' },
  { id: 'gyms', label: 'Gyms' },
  { id: 'settings', label: 'Settings' },
];

export function bottomBar(active) {
  const index = TABS.findIndex((t) => t.id === active);
  const item = (t) => `<a href="#/${t.id}" class="tab${active === t.id ? ' tab-active' : ''}"${active === t.id ? ' aria-current="page"' : ''}>${icon.tab[t.id]()}${t.label}</a>`;
  // Highlight behind the current tab; it slides from tab to tab together with the screen.
  return `<nav class="bar" aria-label="Navigation" data-tab="${index}" style="--tab:${index};--tabs:${TABS.length}">
    <span class="bar-mark" aria-hidden="true"></span>
    ${TABS.map(item).join('')}
  </nav>`;
}

/** Choice button (chip). sel: selected. */
export function chip(label, sel, attrs = '', cls = 'chip') {
  return `<button type="button" class="${cls}${sel ? ' sel' : ''}" aria-pressed="${sel}" ${attrs}>${esc(label)}</button>`;
}

// ---------- "Loading" layer ----------
// Placeholder symbol (a ring that spins) until the app has a logo: keep the class "spin" on the part that turns,
// pull-to-refresh (app.js) rotates it with the finger.
export const LOADING_ICON = `<svg class="loading-icon" viewBox="0 0 100 100" aria-hidden="true">
  <circle cx="50" cy="50" r="46" fill="#FFFFFF"/>
  <g class="spin"><circle cx="50" cy="50" r="30" fill="none" stroke="#DCE6F2" stroke-width="10"/>
  <path d="M50 20a30 30 0 0 1 30 30" fill="none" stroke="#1F4E79" stroke-width="10" stroke-linecap="round"/></g>
</svg>`;

let loading = null;
let releaseLoading = null;
let watcher = null;

/**
 * While "Loading" is on screen, Android back must do nothing. Chrome for Android has CloseWatcher: the back gesture
 * becomes a "close" request to the watcher and never reaches the history, so the page does not even start the
 * back animation. If Chrome closes the watcher anyway (no recent tap), another one is created right away; the
 * Navigation API cancel and the popstate lock stay as fallbacks. Returns true when the watcher is active.
 */
function watchBack() {
  if (typeof window.CloseWatcher !== 'function') return false;
  if (watcher) return true;
  try {
    watcher = new window.CloseWatcher();
    watcher.addEventListener('cancel', (e) => { if (loading && loading.isConnected) e.preventDefault(); });
    watcher.addEventListener('close', () => {
      watcher = null;
      if (loading && loading.isConnected) watchBack();
    });
  } catch (e) {
    watcher = null;
  }
  return !!watcher;
}

function stopWatching() {
  const w = watcher;
  watcher = null;
  if (w) w.destroy();
}

// ---------- Android status bar (theme-color) ----------
// The status bar uses the theme-color, which follows what is at the top of the screen: the header color; offline,
// the offline banner; on screens without a header (sign in, failures), the screen background. Each dark layer
// opened on top (sheets, pull-to-refresh, "Loading") darkens the bar as much as it darkens the screen. A
// MutationObserver recomputes the color whenever one of them comes, goes, opens or closes.
const COLOR_HEADER = '#DCE6F2'; // --header
const COLOR_OFFLINE = '#FDF1E0';
const COLOR_BACKGROUND = '#F4F5F7'; // --bg
const COLOR_VIEWER = '#FFFFFF';
const COLOR_DARK = '#141A22';
const OPACITY_SHEET = 0.45; // .sheet-bg.open
const OPACITY_LOADING = 0.55; // --loading-bg
let currentBarColor = '';
let isOffline = false;
let pullFraction = 0;

export function setOfflineBar(offline) {
  isOffline = !!offline;
  updateStatusBar();
}

/** Pull-to-refresh: fraction from 0 (normal color) to 1 (same as the "Loading" background). */
export function darkenStatusBar(fraction) {
  pullFraction = Math.max(0, Math.min(1, Number(fraction) || 0));
  updateStatusBar();
}

export function updateStatusBar() {
  if (typeof document === 'undefined') return;
  const screen = document.querySelector('#screen > .screen:not(.screen-leaving)');
  let base = isOffline ? COLOR_OFFLINE : screen && screen.classList.contains('screen-center') ? COLOR_BACKGROUND : COLOR_HEADER;
  let layers = [];
  if (document.querySelector('.viewer')) { base = COLOR_VIEWER; layers = []; }
  document.querySelectorAll('.sheet-bg.open').forEach(() => layers.push([COLOR_DARK, OPACITY_SHEET]));
  if (loading && loading.isConnected) layers.push([COLOR_DARK, OPACITY_LOADING]);
  else if (pullFraction) layers.push([COLOR_DARK, OPACITY_LOADING * pullFraction]);
  const color = blendColor(base, layers);
  if (color === currentBarColor) return;
  currentBarColor = color;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', color);
}

if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  const barWatcher = new MutationObserver(updateStatusBar);
  const startBarWatcher = () => {
    const app = document.getElementById('app');
    if (app) barWatcher.observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    barWatcher.observe(document.body, { childList: true });
    updateStatusBar();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startBarWatcher);
  else startBarWatcher();
}

export function showLoading() {
  if (!loading) {
    loading = document.createElement('div');
    loading.className = 'loading';
    loading.setAttribute('role', 'alertdialog');
    loading.setAttribute('aria-modal', 'true');
    loading.setAttribute('aria-busy', 'true');
    loading.setAttribute('aria-label', 'Loading');
    loading.innerHTML = LOADING_ICON;
    // Blocks taps and keys while waiting: the layer covers the screen.
    ['click', 'keydown', 'touchstart'].forEach((ev) => loading.addEventListener(ev, (e) => e.stopPropagation()));
  }
  if (!loading.isConnected) {
    document.body.appendChild(loading);
    updateStatusBar();
    // Without CloseWatcher, "Loading" gets its own history entry (like a popup) so back stays on this screen.
    if (!watchBack()) releaseLoading = registerPopup(() => hideLoading());
  }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

/**
 * With "Loading" on screen, cancels the user's back before it happens (Navigation API), so Chrome does not start
 * the back animation. Only user-initiated traversals are canceled: the app's own history.back() (closing a sheet
 * right before "Loading") must happen, or the app would wait for it forever.
 */
if (typeof window !== 'undefined' && window.navigation && typeof window.navigation.addEventListener === 'function') {
  window.navigation.addEventListener('navigate', (e) => {
    if (e.navigationType !== 'traverse' || !e.cancelable || !e.userInitiated) return;
    if (loading && loading.isConnected) e.preventDefault();
  });
}

export function hideLoading() {
  if (loading && loading.isConnected) loading.remove();
  darkenStatusBar(0);
  stopWatching();
  const r = releaseLoading;
  releaseLoading = null;
  if (r) r();
}

// ---------- Popups and Android back ----------
// Each open popup (sheet, app keyboard, PDF viewer) must close with Android back instead of leaving the screen.
// With CloseWatcher (Chrome for Android) the popup gets a watcher and no history entry. Without it, the popup
// gets a history entry at the same address; when it closes by itself (button, tap outside), the extra entry is
// undone with history.back().

const popups = [];
let pendingBacks = 0; // the app's own back/forward moves still without their popstate
let onBackDone = []; // what to do when each of them ends (in order)
let undoingBack = false;
let afterBacks = [];

// ---------- New history entries only after a tap ----------
// Chrome marks as "skip on back" the entries a document created (pushState) without a user tap or key since the
// previous entry. Being a single document, every screen would be skipped and Android back would close the app.
// So, without a tap since the last new entry, the app does not create an entry: it moves forward to the entry
// that is already ahead (the one just left with back) and rewrites it. Swipes do not count as taps (neither does
// the Android back gesture, which reaches the page as a swipe from the edge).

let activation = false;
let touchStart = null;
const SWIPE = 16; // px: above this the touch became a swipe, which Chrome does not count
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => { if (e.isTrusted) touchStart = { x: e.clientX, y: e.clientY }; }, true);
  window.addEventListener('pointerup', (e) => {
    if (!e.isTrusted || !touchStart) return;
    if (Math.hypot(e.clientX - touchStart.x, e.clientY - touchStart.y) < SWIPE) activation = true;
    touchStart = null;
  }, true);
  window.addEventListener('pointercancel', () => { touchStart = null; }, true);
  window.addEventListener('click', (e) => { if (e.isTrusted) activation = true; }, true);
  window.addEventListener('keydown', (e) => {
    if (e.isTrusted && !['Escape', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) activation = true;
  }, true);
}

/** Was there a tap or key since the last entry created? (only then may the app create another one) */
export const hasActivation = () => activation;
/** Called after each pushState: the tap that allowed the new entry was used. */
export function entryCreated() { activation = false; }

/** Is there an entry of this same document right ahead in the history? (Navigation API) */
export function forwardReusable() {
  const n = window.navigation;
  if (!n || !n.currentEntry || !n.canGoForward || typeof n.entries !== 'function') return false;
  const next = n.entries()[n.currentEntry.index + 1];
  return !!(next && next.sameDocument);
}

/** Moves forward to the entry ahead and replaces it with (state, url), without a new entry. Only with forwardReusable(). */
export function forwardReusing(state, url, then = null) {
  pendingBacks += 1;
  onBackDone.push(() => {
    const title = document.title;
    history.replaceState(state, '', url);
    // The reused entry keeps the other screen's title: set this one again.
    document.title = title + ' ';
    document.title = title;
    if (then) then();
  });
  history.forward();
}

/** Puts a popup entry after the current one. Without a tap and without an entry ahead, puts nothing (false). */
function pushEntry(state, url) {
  if (activation) {
    history.pushState(state, '', url);
    entryCreated();
    return true;
  }
  if (!forwardReusable()) return false;
  forwardReusing(state, url);
  return true;
}

// Moving forward to reuse an entry fires a hashchange that no longer applies (the address went back to the current
// screen with replaceState): it must not reach the sheets, which would close with it.
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', (e) => { if (e.newURL !== location.href) e.stopImmediatePropagation(); }, true);
}

function newWatcher() {
  if (typeof window.CloseWatcher !== 'function') return null;
  try { return new window.CloseWatcher(); } catch (e) { return null; }
}

/**
 * Registers an open popup. close: closes it. Returns release(), to call when it closes.
 * onBack (optional): called instead of close when the popup leaves through Android back.
 */
export function registerPopup(close, onBack = null) {
  const reg = { close, onBack, pushed: false, released: false };
  popups.push(reg);
  const w = newWatcher();
  if (w) {
    reg.watcher = w;
    w.addEventListener('close', () => {
      const i = popups.indexOf(reg);
      if (reg.released || i < 0) return;
      popups.splice(i, 1);
      reg.released = true;
      (reg.onBack || reg.close)();
      // No history change means no popstate: re-arm the unsaved-changes guard here.
      scheduleGuard();
    });
    const release = () => {
      const i = popups.indexOf(reg);
      if (i < 0) return;
      popups.splice(i, 1);
      reg.released = true;
      w.destroy();
    };
    release.withoutEntry = () => false;
    return release;
  }
  // With an app back still in progress, the new entry only goes in after it: a pushState in the middle of a pending
  // back makes Chrome go back one entry too many.
  const push = () => {
    if (reg.released) return;
    reg.pushed = pushEntry({ ...(history.state || {}), popup: true }, location.href);
    reg.tried = true;
  };
  if (pendingBacks) afterBacks.push(push);
  else push();
  const release = () => {
    const i = popups.indexOf(reg);
    if (i < 0) return;
    popups.splice(i, 1);
    reg.released = true;
    if (!reg.pushed) return;
    if (pendingBacks || (history.state && history.state.popup)) {
      pendingBacks += 1;
      onBackDone.push(null);
      history.back();
    }
  };
  release.withoutEntry = () => !!reg.tried && !reg.pushed && !reg.released;
  return release;
}

/** Closes every open popup (before changing screens). */
export function closePopups() {
  [...popups].reverse().forEach((p) => p.close());
}

/** Runs fn when the history finished undoing the popups' entries (right away when there are none). */
export function afterPopups(fn) {
  if (pendingBacks) afterBacks.push(fn);
  else fn();
}

/**
 * Called at the start of popstate. Returns true when the event belonged to a popup (already handled): the back that
 * undoes a closed popup's entry, or Android back with a popup open.
 */
export function handlePopupBack() {
  scheduleGuard();
  if (pendingBacks > 0) {
    pendingBacks -= 1;
    const done = onBackDone.shift();
    if (done) done();
    if (!pendingBacks) {
      const queue = afterBacks;
      afterBacks = [];
      queue.forEach((fn) => fn());
    }
    return true;
  }
  // With "Loading" on screen, back does nothing: it is undone (history.forward) and that forward is ignored.
  if (undoingBack) { undoingBack = false; return true; }
  if (loading && loading.isConnected) {
    undoingBack = true;
    setTimeout(() => { undoingBack = false; }, 1000);
    history.forward();
    return true;
  }
  const reg = popups[popups.length - 1];
  if (reg && reg.pushed && !reg.watcher) {
    popups.pop();
    (reg.onBack || reg.close)();
    return true;
  }
  if (reg) [...popups].reverse().forEach((p) => p.close());
  return false;
}

// ---------- Unsaved changes ----------
// An edit screen reports (changed) whether something is changed and not saved. While it is, the screen gets a guard
// registered as a popup: Android back stops at it and asks "Discard changes?". The header back button asks the same
// (app.js). Saving or another action of the screen leaves without asking (go() and back() close the popups).

let changedFn = null;
let leaveScreen = null;
let releaseGuard = null;
let leaving = false;

/** Comparable snapshot of a form state. */
export const snapshot = (state) => JSON.stringify(state);

/** Called for each screen drawn by the router. fn: the screen's "has changes" check (or nothing). */
export function guardScreen(fn, leave) {
  changedFn = typeof fn === 'function' ? fn : null;
  leaveScreen = leave;
  leaving = false;
  scheduleGuard();
}

export function hasChanges() {
  try { return !!(changedFn && changedFn()); } catch (e) { return false; }
}

/** The app itself is replacing the screen (save, sub-screen, discard): stop guarding until the next screen. */
export function leaveWithoutAsking() { leaving = true; }

function scheduleGuard() { setTimeout(updateGuard, 0); }

function updateGuard() {
  if (leaving || pendingBacks) return;
  const dirty = hasChanges();
  if (releaseGuard && releaseGuard.withoutEntry() && popups.length === 1 && hasActivation()) {
    const r = releaseGuard;
    releaseGuard = null;
    r();
  }
  if (dirty && !releaseGuard && !popups.length) {
    const close = () => { const r = releaseGuard; releaseGuard = null; if (r) r(); };
    releaseGuard = registerPopup(close, () => {
      releaseGuard = null;
      if (hasChanges()) askDiscard();
      else if (leaveScreen) leaveScreen();
    });
  } else if (!dirty && releaseGuard && popups.length === 1) {
    const r = releaseGuard;
    releaseGuard = null;
    r();
  }
}

/** Asks whether to discard the changes. Discard leaves the screen (or runs then); Keep editing closes the question. */
export function askDiscard(then = null) {
  const s = openSheet(`<h2 id="t-discard" class="sheet-title">Discard changes?</h2>
    <p class="sheet-text">The changes on this screen were not saved.</p>
    <button type="button" class="btn btn-danger" data-discard>Discard changes</button>
    <button type="button" class="btn btn-text" data-keep>Keep editing</button>`, { label: 't-discard' });
  const keep = s.el.querySelector('[data-keep]');
  keep.addEventListener('click', s.close);
  keep.focus({ preventScroll: true }); // Enter does not discard by accident
  s.el.querySelector('[data-discard]').addEventListener('click', () => {
    leaving = true;
    s.close();
    if (then) then();
    else if (leaveScreen) leaveScreen();
  });
}

if (typeof document !== 'undefined') ['input', 'change', 'click'].forEach((ev) => document.addEventListener(ev, scheduleGuard));

// ---------- Bottom sheets (confirmations and messages) ----------

/** Opens a sheet that slides up. content: inner HTML. Returns { el, close }. Tap outside or Android back close it. */
export function openSheet(content, { label = '' } = {}) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"${label ? ` aria-labelledby="${label}"` : ''}>${content}</div>`;
  const previous = document.activeElement;
  let release = null;
  let closed = false;
  const close = () => {
    if (closed || !bg.isConnected) return;
    closed = true;
    bg.classList.remove('open');
    bg.classList.add('closing');
    const sheet = bg.querySelector('.sheet');
    const remove = () => bg.remove();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) remove();
    else {
      sheet.addEventListener('transitionend', (e) => { if (e.target === sheet) remove(); }, { once: true });
      setTimeout(remove, 400);
    }
    window.removeEventListener('hashchange', close);
    release();
    if (previous && previous.focus) previous.focus({ preventScroll: true });
  };
  release = registerPopup(close);
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  bg.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  window.addEventListener('hashchange', close);
  document.getElementById('app').appendChild(bg);
  void bg.offsetHeight; // first paint below the screen, so the slide-up animates
  bg.classList.add('open');
  const focus = bg.querySelector('button');
  if (focus) focus.focus({ preventScroll: true });
  return { el: bg, close };
}

/** Simple message with an OK button (errors). */
export function showError(text, title = 'Something went wrong') {
  const s = openSheet(`<h2 id="t-error" class="sheet-title">${esc(title)}</h2>
    <p class="sheet-text">${esc(text)}</p>
    <button type="button" class="btn btn-primary" data-ok>OK</button>`, { label: 't-error' });
  s.el.querySelector('[data-ok]').addEventListener('click', s.close);
}

/** Confirmation sheet. Resolves true when confirmed. danger: red button. */
export function confirmSheet({ title, text = '', ok = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const s = openSheet(`<h2 id="t-confirm" class="sheet-title">${esc(title)}</h2>
      ${text ? `<p class="sheet-text">${esc(text)}</p>` : ''}
      <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(ok)}</button>
      <button type="button" class="btn btn-text" data-cancel>Cancel</button>`, { label: 't-confirm' });
    let answered = false;
    s.el.querySelector('[data-ok]').addEventListener('click', () => { answered = true; s.close(); resolve(true); });
    s.el.querySelector('[data-cancel]').addEventListener('click', s.close);
    new MutationObserver((_, o) => { if (!s.el.isConnected) { o.disconnect(); if (!answered) resolve(false); } })
      .observe(document.getElementById('app'), { childList: true });
  });
}

// ---------- Required fields ----------
// An empty required field (data-req) gets a red border and "Required" below it; filling it clears both.

const ICON_REQ = svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>', { size: 16, stroke: 2.2 });

export function updateRequired(root = document) {
  root.querySelectorAll('[data-req]').forEach((el) => {
    const empty = !String(el.value || '').trim();
    let msg = el.nextElementSibling;
    if (!msg || !msg.classList.contains('msg-req')) {
      if (!empty) return;
      msg = document.createElement('span');
      msg.className = 'msg-req';
      msg.innerHTML = ICON_REQ + 'Required';
      el.after(msg);
    }
    el.classList.toggle('field-req', empty);
    if (msg.hidden === empty) msg.hidden = !empty;
  });
}

if (typeof document !== 'undefined') {
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; const s = document.getElementById('screen'); if (s) updateRequired(s); }, 0);
  };
  ['input', 'change'].forEach((ev) => document.addEventListener(ev, schedule, true));
  const start = () => { const s = document.getElementById('screen'); if (s) new MutationObserver(schedule).observe(s, { childList: true, subtree: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
}

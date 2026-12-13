/**
 * App start: routes (by the address, #/...), sign-in, onboarding, and reading the data of each screen.
 * Ported from mambelli-odontec (js/app.js). The history, animation and gesture code there was tuned on a real
 * Android phone over many versions; docs/architecture.md explains each piece. Change it with care and test on the
 * phone (gestures, Android back and the share sheet only show their real behavior there).
 */
import * as data from './data.js';
import { onLateError, setWrapper } from './actions.js';
import { db, signIn, signOutUser, onUserChanged } from './firebase.js';
import {
  esc, LOADING_ICON, TABS, showError, closePopups, afterPopups, handlePopupBack, guardScreen, hasChanges, askDiscard,
  leaveWithoutAsking, entryCreated, hasActivation, forwardReusable, forwardReusing, darkenStatusBar, setOfflineBar,
  showLoading, hideLoading,
} from './ui.js';
import { setupKeyboard } from './keyboard.js';
import { setupNumericKeyboard } from './numeric-keyboard.js';
import { signInScreen } from './screens/sign-in.js';
import { onboardingScreen } from './screens/onboarding.js';
import { studentsScreen, resetStudents } from './screens/students.js';
import { studentScreen, graduateScreen } from './screens/student.js';
import { studentFormScreen } from './screens/student-form.js';
import { gymsScreen, gymFormScreen } from './screens/gyms.js';
import { settingsScreen } from './screens/settings.js';

const ROUTES = [
  [/^students$/, studentsScreen],
  [/^students\/new$/, (p) => studentFormScreen({ ...p, mode: 'new' })],
  [/^student\/(\d{11})$/, studentScreen],
  [/^student\/(\d{11})\/edit$/, (p) => studentFormScreen({ ...p, mode: 'edit' })],
  [/^student\/(\d{11})\/graduate$/, graduateScreen],
  [/^gyms$/, gymsScreen],
  [/^gyms\/new$/, gymFormScreen],
  [/^settings$/, settingsScreen],
];
const HOME = 'students';

const root = () => document.getElementById('screen');
// Signed in, allowed, with a profile: the listeners answered and the screens can be drawn.
let ready = false;

function currentRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, search = ''] = h.split('?');
  return { path: path || HOME, params: new URLSearchParams(search) };
}

// ---------- Main screens (bottom bar) ----------
const TAB_IDS = TABS.map((t) => t.id);
const tabIndex = (path) => TAB_IDS.indexOf(path);
/** Animation between two different main screens: 'tab-right' (towards the right of the bar) or 'tab-left'. */
function tabAnimation(from, to) {
  const a = tabIndex(from);
  const b = tabIndex(to);
  if (a < 0 || b < 0 || a === b) return null;
  return b > a ? 'tab-right' : 'tab-left';
}
const pathOfHash = (h) => (h.replace(/^#\/?/, '').split('?')[0] || HOME);
// How each main screen was when left (route, scroll), to come back the same way.
const tabMemory = new Map(); // tab index → { route, tops }
const RESET = [resetStudents, () => {}, () => {}];

// ---------- History: position of each screen, saved scroll and animation ----------
// Each history entry carries its position (pos). Comparing positions tells whether the user went forward or back,
// and the scroll of each screen is saved to give it back when coming back.
let currentPos = (history.state && history.state.pos) || 0;
let noAnimCurrent = !!(history.state && history.state.noAnim);
let currentHash = location.hash;
const SCROLLERS = ['main'];
const scrolls = new Map(); // pos → { hash, tops }
// Address of each entry of this session (pos → hash): go() returns to a screen right behind in the history instead
// of creating another equal one (e.g. save an edit and return to the student).
const hashByPos = new Map([[currentPos, location.hash]]);

function saveScroll() {
  const el = root();
  const saved = { hash: currentHash, tops: SCROLLERS.map((sel) => { const x = el.querySelector(':scope > .screen ' + sel); return x ? x.scrollTop : 0; }) };
  scrolls.set(currentPos, saved);
  const t = tabIndex(pathOfHash(currentHash));
  if (t >= 0) tabMemory.set(t, { ...saved, route: currentHash.replace(/^#\/?/, '') || HOME });
}

function goToTab(index, offset = 0, opts = {}) {
  const m = tabMemory.get(index);
  go(m ? m.route : TAB_IDS[index], { offset, memory: m || { tops: [] }, ...opts });
}

// ---------- Android back on the main screens ----------
// On a main screen with an app screen behind it, back goes through a CloseWatcher and the app itself changes the
// screen, sliding sideways in bar order. Without it, the back gesture would show Chrome's own "back to the left"
// animation even when the previous tab is to the right. Tabs changed by swiping (no tap, so no new entry) are kept in
// a stack per entry, so back still returns to them.
const swipedTabs = new Map(); // pos → [tab indexes]
let tabWatcher = null;

function rememberSwipedTab(from, to) {
  const stack = swipedTabs.get(currentPos) || [];
  if (stack[stack.length - 1] === to) stack.pop();
  else stack.push(from);
  if (stack.length) swipedTabs.set(currentPos, stack);
  else swipedTabs.delete(currentPos);
}

function screenBehind() {
  const n = window.navigation;
  if (n && n.currentEntry && typeof n.entries === 'function') {
    const prev = n.entries()[n.currentEntry.index - 1];
    return !!(prev && prev.sameDocument);
  }
  return hashByPos.has(currentPos - 1);
}

function updateTabWatcher() {
  const stack = swipedTabs.get(currentPos);
  const on = (stack && stack.length) || (tabIndex(currentRoute().path) >= 0 && screenBehind());
  if (!on) {
    if (tabWatcher) { tabWatcher.destroy(); tabWatcher = null; }
    return;
  }
  if (tabWatcher || typeof window.CloseWatcher !== 'function') return;
  try { tabWatcher = new window.CloseWatcher(); } catch (e) { return; }
  const w = tabWatcher;
  w.addEventListener('close', () => {
    if (tabWatcher !== w) return;
    tabWatcher = null;
    const s = swipedTabs.get(currentPos);
    if (s && s.length) {
      const previous = s.pop();
      if (!s.length) swipedTabs.delete(currentPos);
      goToTab(previous, 0, { replace: true, backToExisting: false });
      return;
    }
    if (screenBehind()) history.back();
    else updateTabWatcher();
  });
}

/** Tapping the tab you are on: the screen goes back to its start (no search, no scroll). */
function resetTab(index) {
  RESET[index]();
  tabMemory.delete(index);
  go(TAB_IDS[index], { replace: true, animation: null, backToExisting: false });
}

/**
 * Goes to another screen. replace: replaces the current screen in the history (after saving, for example).
 * animation: 'forward' (default when opening), 'back' or null (default when replacing).
 */
export function go(route, { replace = false, animation, offset = 0, memory = null, backToExisting = true } = {}) {
  // With a popup open, close it and wait for the history to undo its entry before changing screens.
  leaveWithoutAsking();
  closePopups();
  let waited = false;
  afterPopups(() => { waited = true; });
  if (!waited) {
    afterPopups(() => go(route, { replace, animation, offset, memory, backToExisting }));
    return;
  }
  const url = '#/' + route;
  // Replacing the current screen with one that is already behind in the history: go back to it. Otherwise the
  // history would have the same screen twice and back would need two gestures to leave it.
  if (replace && backToExisting) {
    for (let k = currentPos - 1; k >= 0 && hashByPos.has(k); k--) {
      if (hashByPos.get(k) === url) {
        saveScroll();
        history.go(k - currentPos);
        return;
      }
    }
  }
  const anim = tabAnimation(currentRoute().path, route.split('?')[0]) || (animation === undefined ? (replace ? null : 'forward') : animation);
  saveScroll();
  // Without a tap (e.g. swiping between tabs) a new entry would make Chrome skip the whole app on back: reuse the
  // entry ahead or, without one, replace the current one.
  if (!replace && !hasActivation()) {
    if (forwardReusable()) {
      currentPos += 1;
      for (const k of [...scrolls.keys()]) if (k >= currentPos) scrolls.delete(k);
      for (const k of [...hashByPos.keys()]) if (k > currentPos) hashByPos.delete(k);
      for (const k of [...swipedTabs.keys()]) if (k >= currentPos) swipedTabs.delete(k);
      hashByPos.set(currentPos, url);
      noAnimCurrent = !anim;
      forwardReusing({ app: true, pos: currentPos, noAnim: !anim }, url, () => { draw({ animation: anim, offset, memory }); updateTabWatcher(); });
      return;
    }
    replace = true;
    const from = tabIndex(currentRoute().path);
    const to = tabIndex(route.split('?')[0]);
    if (from >= 0 && to >= 0 && from !== to) rememberSwipedTab(from, to);
  }
  if (replace) {
    history.replaceState({ app: true, pos: currentPos, noAnim: !anim }, '', url);
    scrolls.delete(currentPos);
    hashByPos.set(currentPos, url);
    if (tabIndex(route.split('?')[0]) < 0) swipedTabs.delete(currentPos);
  } else {
    currentPos += 1;
    history.pushState({ app: true, pos: currentPos, noAnim: !anim }, '', url);
    entryCreated();
    for (const k of [...scrolls.keys()]) if (k >= currentPos) scrolls.delete(k);
    for (const k of [...hashByPos.keys()]) if (k > currentPos) hashByPos.delete(k);
    for (const k of [...swipedTabs.keys()]) if (k >= currentPos) swipedTabs.delete(k);
    hashByPos.set(currentPos, url);
  }
  noAnimCurrent = !anim;
  draw({ animation: anim, offset, memory });
  updateTabWatcher();
}

/** Header back button: back in the history when we came from inside the app, else to the parent screen. */
export function back(parent) {
  leaveWithoutAsking();
  closePopups();
  afterPopups(() => {
    if (history.state && history.state.app) history.back();
    else go(parent || HOME, { replace: true, animation: 'back' });
  });
}

function onPopState() {
  if (handlePopupBack()) return;
  const state = history.state || {};
  const next = state.pos || 0;
  if (next === currentPos && location.hash === currentHash) return; // a closed popup's entry
  saveScroll();
  const direction = next < currentPos ? 'back' : 'forward';
  const noAnim = direction === 'back' ? noAnimCurrent : !!state.noAnim;
  const tabs = tabAnimation(pathOfHash(currentHash), currentRoute().path);
  currentPos = next;
  hashByPos.set(currentPos, location.hash);
  noAnimCurrent = !!state.noAnim;
  draw({ animation: tabs || (noAnim ? null : direction), restore: true });
  updateTabWatcher();
}

const DURATION = 280;
const EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

function applyScroll(screen, tops) {
  SCROLLERS.forEach((sel, i) => { const x = screen.querySelector(sel); if (x && tops[i]) x.scrollTop = tops[i]; });
}

/** Slides the new screen over the old one (forward) or takes the current one out to the right (back). */
function animateChange(el, oldScreen, newScreen, direction, oldTops, offset = 0) {
  if (!oldScreen || !newScreen || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  oldScreen.classList.add('screen-leaving');
  el.appendChild(oldScreen);
  applyScroll(oldScreen, oldTops);
  if (direction === 'tab-right' || direction === 'tab-left') return animateTabs(oldScreen, newScreen, direction, el.clientWidth, offset);
  const forward = direction === 'forward';
  const top = forward ? newScreen : oldScreen;
  const bottom = forward ? oldScreen : newScreen;
  top.style.zIndex = '2';
  bottom.style.zIndex = '1';
  top.classList.add('screen-shadow');
  const opts = { duration: DURATION, easing: EASING };
  const out = 'translateX(100%)';
  const behind = 'translateX(-25%)';
  const a = top.animate(forward ? [{ transform: out }, { transform: 'none' }] : [{ transform: 'none' }, { transform: out }], opts);
  bottom.animate(forward ? [{ transform: 'none' }, { transform: behind }] : [{ transform: behind }, { transform: 'none' }], opts);
  const end = () => { oldScreen.remove(); newScreen.style.zIndex = ''; newScreen.classList.remove('screen-shadow'); };
  a.onfinish = end;
  a.oncancel = end;
}

/** Between main screens both slide sideways together like neighbor pages; the bottom bar stays still. */
function animateTabs(oldScreen, newScreen, direction, width, offset) {
  const sign = direction === 'tab-right' ? -1 : 1;
  const newStart = offset - sign * width;
  const left = Math.abs(newStart) / width;
  const opts = { duration: Math.max(140, Math.round(320 * left)), easing: EASING };
  const oldBar = oldScreen.querySelector('.bar');
  if (oldBar) oldBar.style.visibility = 'hidden';
  oldScreen.style.transform = '';
  oldScreen.classList.add('screen-side');
  newScreen.classList.add('screen-side');
  newScreen.style.zIndex = '2';
  const a = newScreen.animate([{ transform: `translateX(${newStart}px)` }, { transform: 'none' }], opts);
  oldScreen.animate([{ transform: `translateX(${offset}px)` }, { transform: `translateX(${sign * width}px)` }], opts);
  // The new screen's bar moves against the screen: added up, it stays still.
  const bar = newScreen.querySelector('.bar');
  if (bar) bar.animate([{ transform: `translateX(${-newStart}px)` }, { transform: 'none' }], opts);
  const mark = bar && bar.querySelector('.bar-mark');
  if (mark && oldBar) {
    const from = Number(oldBar.dataset.tab);
    const to = Number(bar.dataset.tab);
    const start = from - offset / width;
    mark.animate([{ transform: `translateX(${start * 100}%)` }, { transform: `translateX(${to * 100}%)` }], opts);
  }
  const end = () => { oldScreen.remove(); newScreen.style.zIndex = ''; newScreen.classList.remove('screen-side'); };
  a.onfinish = end;
  a.oncancel = end;
}

/** Error text for the user (Firestore sends technical messages). */
export function errorText(error) {
  if (data.noAccess(error)) return 'This account has no access to this data.';
  if (error && error.code === 'unavailable') return 'No connection to the server. Try again in a moment.';
  return (error && error.message) || String(error);
}

/** Runs fn with the default error handling. Returns true when it worked. */
export async function attempt(fn) {
  try {
    await fn();
    return true;
  } catch (error) {
    console.error(error);
    showError(errorText(error));
    return false;
  }
}

function offlineBanner() {
  const banner = document.getElementById('banner');
  const off = ready && !data.online();
  banner.hidden = !off;
  banner.textContent = off ? 'No internet. What you save will be sent when the connection comes back.' : '';
  setOfflineBar(off);
}

let drawing = 0;

/**
 * Draws the screen of the current address. First it reads the data the screen shows (data.loadRoute); if that
 * takes long, "Loading" covers the screen. cover: false when the caller already handles "Loading" (pull).
 */
export async function draw({ animation = null, restore = false, offset = 0, memory = null, cover = true } = {}) {
  if (!ready) return;
  if (!data.profile()) { showOnboarding(); return; }
  const { path, params } = currentRoute();
  const mine = ++drawing;
  let covered = false;
  const slow = cover ? setTimeout(() => { covered = true; showLoading(); }, 250) : null;
  let failure = null;
  try {
    await data.loadRoute(path, params);
  } catch (error) {
    failure = error;
  } finally {
    clearTimeout(slow);
    if (covered) hideLoading();
  }
  if (mine !== drawing) return;
  if (failure) {
    console.error(failure);
    if (data.noAccess(failure)) return noAccess();
    return failureScreen(errorText(failure));
  }
  for (const [pattern, screen] of ROUTES) {
    const m = path.match(pattern);
    if (!m) continue;
    const el = root();
    const previous = el.querySelector(':scope > .screen:not(.screen-leaving)');
    const oldScreen = animation && previous ? previous : null;
    const oldTops = oldScreen ? SCROLLERS.map((sel) => { const x = oldScreen.querySelector(sel); return x ? x.scrollTop : 0; }) : [];
    el.innerHTML = '';
    const saved = memory || (restore && scrolls.get(currentPos));
    const giveBack = !!memory || (saved && saved.hash === location.hash);
    const result = screen({ id: m[1], params, root: el }) || {};
    currentHash = location.hash;
    const newScreen = el.querySelector(':scope > .screen');
    if (newScreen && giveBack) applyScroll(newScreen, saved.tops);
    animateChange(el, oldScreen, newScreen, animation, oldTops, offset);
    el.dataset.parent = result.parent || HOME;
    guardScreen(result.changed, () => back(result.parent || HOME));
    offlineBanner();
    const title = el.querySelector('h1');
    document.title = (title ? title.textContent.trim() + ' · ' : '') + 'Mamba BJJ';
    return;
  }
  go(HOME, { replace: true });
}

// ---------- Sign-in, access and onboarding ----------

let user = null;
let signInMessage = '';

function showSignIn(wrongAccount = '') {
  ready = false;
  offlineBanner();
  signInScreen(root(), {
    wrongAccount,
    message: signInMessage,
    onSignIn: async (switchAccount) => {
      signInMessage = '';
      try {
        if (switchAccount) await signOutUser();
        await signIn({ switchAccount });
      } catch (error) {
        if (error && /popup-closed|cancelled-popup/.test(error.code || '')) return;
        console.error(error);
        signInMessage = error && error.code === 'auth/network-request-failed'
          ? 'No internet. Connect to sign in for the first time.'
          : 'Could not sign in: ' + errorText(error);
        showSignIn();
      }
    },
  });
}

/** The signed-in account is not on the allowlist (access/{email}). */
function noAccess() {
  data.reset();
  showSignIn(user && user.email ? user.email : 'this one');
}

function failureScreen(text) {
  root().innerHTML = `<div class="screen screen-center">
    <h1 class="center-title">Could not load</h1>
    <p class="center-text">${esc(text)}</p>
    <button type="button" class="btn btn-primary" data-retry>Try again</button>
  </div>`;
  root().querySelector('[data-retry]').addEventListener('click', () => (ready ? draw() : start()));
}

function showOnboarding() {
  onboardingScreen(root(), { email: user ? user.email : '', onDone: () => go(HOME, { replace: true }), onSignOut: signOutUser });
}

async function start() {
  try {
    await data.start(db, user, (error) => { if (data.noAccess(error)) noAccess(); });
  } catch (error) {
    if (data.noAccess(error)) return noAccess();
    console.error(error);
    return failureScreen(errorText(error));
  }
  ready = true;
  offlineBanner();
  draw();
}

/** Half a second: the minimum time "Loading" stays on screen (writes and pull-to-refresh). */
const MIN_LOADING = 500;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function reloadData() {
  data.markForReload();
  showLoading();
  try {
    await Promise.all([draw({ restore: true, cover: false }), wait(MIN_LOADING)]);
  } finally {
    hideLoading();
  }
}

function init() {
  onUserChanged((u) => {
    const same = user && u && user.uid === u.uid;
    user = u;
    if (same) return;
    data.reset();
    if (!u) return showSignIn();
    start();
  });
  // Each write shows "Loading" for at least half a second: that is the sign it saved (there are no "saved"
  // messages, and Firestore writes are usually instant).
  setWrapper(async (f) => {
    showLoading();
    const t0 = Date.now();
    try {
      return await f();
    } finally {
      const left = MIN_LOADING - (Date.now() - t0);
      if (left > 0) await wait(left);
      hideLoading();
    }
  });
  onLateError((error) => showError('A change made offline was refused by the server and undone: ' + errorText(error)));
  // Live changes (profile created, gym added by another device): redraw without animation.
  data.onDataChange((origin) => { if (origin === 'live' && ready && !document.querySelector('.sheet-bg, .loading, .viewer')) draw({ restore: true, cover: false }); });
  const connection = () => { data.setConnection(navigator.onLine); offlineBanner(); };
  window.addEventListener('online', connection);
  window.addEventListener('offline', connection);
}

// Internal links (#/...) go through the app's history; the header back button uses the parent screen.
document.addEventListener('click', (e) => {
  const backBtn = e.target.closest('[data-back]');
  if (backBtn) {
    e.preventDefault();
    if (hasChanges()) askDiscard();
    else back(root().dataset.parent);
    return;
  }
  const link = e.target.closest('a[href^="#/"]');
  if (link && !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const route = link.getAttribute('href').slice(2);
    if (link.matches('.tab')) {
      const target = tabIndex(route);
      const change = () => (target === tabIndex(currentRoute().path) ? resetTab(target) : goToTab(target));
      if (hasChanges()) askDiscard(change);
      else change();
      return;
    }
    if (route !== currentRoute().path || link.hasAttribute('data-force')) go(route);
  }
});
window.addEventListener('popstate', onPopState);

// Safety lock: the document and the app frame never stay scrolled (only inner areas scroll). If something (focus,
// keyboard, window resize) shifts the screen, it goes back into place.
function undoScroll() {
  if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
  ['app', 'screen'].forEach((id) => { const el = document.getElementById(id); if (el && el.scrollTop) el.scrollTop = 0; });
}
window.addEventListener('scroll', undoScroll, { passive: true });
window.addEventListener('resize', undoScroll);
if (window.visualViewport) window.visualViewport.addEventListener('resize', undoScroll);

setupKeyboard();
setupNumericKeyboard();

// Long text grows with its content (the user does not resize).
function fitHeight(t) {
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + (t.offsetHeight - t.clientHeight) + 'px';
}
document.addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA') fitHeight(e.target); });

// Long press does not open the browser menu (open link in new tab, download image...), except in text fields,
// where the menu is for copy and paste.
document.addEventListener('contextmenu', (e) => {
  if (!e.target.closest('input, textarea, [contenteditable="true"]')) e.preventDefault();
});

// Pull-to-refresh: the document does not scroll, so Chrome's gesture does not exist; this one replaces it. It works
// when the touched scroll area is at the top and no sheet or "Loading" is open.
(function pullToRefresh() {
  // Progressive resistance: each pixel of finger is worth less than the previous one (1 - e^(-d/RESISTANCE)); it
  // refreshes from READY on (~290 px of finger), so it does not refresh by accident.
  const RESISTANCE = 180;
  const READY = 0.8;
  const progress = (d) => 1 - Math.exp(-d / RESISTANCE);
  const ind = document.createElement('div');
  ind.className = 'pull';
  ind.setAttribute('aria-hidden', 'true');
  ind.innerHTML = LOADING_ICON;
  const frame = document.createElement('div');
  frame.className = 'pull-frame';
  frame.setAttribute('aria-hidden', 'true');
  frame.appendChild(ind);
  document.body.appendChild(frame);
  const bg = document.createElement('div');
  bg.className = 'pull-bg';
  bg.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bg);
  let y0 = null;
  let xPull = 0;
  let dy = 0;
  let busy = false;
  let locked = false;
  const scroller = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowY;
      if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
    }
    return null;
  };
  // The symbol comes down from the top and turns with the pull (one full turn up to the refresh point). It only
  // goes 75% of the way; at the end it jumps to the center like a magnet, and only refreshes if released there.
  const place = (d, released) => {
    const p = Math.min(progress(d) / READY, 1);
    const nowLocked = p >= 1 && !released ? true : released ? locked && d > 0 : false;
    if (nowLocked !== locked) {
      ind.classList.add('jumping');
      clearTimeout(ind.jumpTimer);
      ind.jumpTimer = setTimeout(() => ind.classList.remove('jumping'), 280);
      if (nowLocked && navigator.vibrate) navigator.vibrate(12);
    }
    locked = nowLocked;
    ind.classList.toggle('released', released);
    const h = ind.offsetHeight;
    const center = window.innerHeight / 2 - h / 2;
    const top = -h - 8;
    ind.style.transform = `translateY(${locked ? center : top + (center - top) * 0.75 * p}px)`;
    ind.style.opacity = d > 8 ? '1' : '0';
    bg.classList.toggle('released', released);
    bg.style.opacity = String(locked ? 1 : p * 0.85);
    if (!document.querySelector('.loading')) darkenStatusBar(locked ? 1 : p * 0.85);
    const spin = ind.querySelector('.spin');
    if (spin) spin.style.transform = `rotate(${360 * (locked ? 1 : p)}deg)`;
  };
  const FINGER_READY = -RESISTANCE * Math.log(1 - READY);
  // Only on main screens whose data changes.
  const SCREENS = /^(students|gyms)$/;

  document.addEventListener('touchstart', (e) => {
    y0 = null;
    if (busy || e.touches.length !== 1) return;
    if (document.querySelector('.sheet-bg:not(.closing), .loading, .viewer')) return;
    if (!SCREENS.test(currentRoute().path)) return;
    const area = scroller(e.target);
    if (area && area.scrollTop > 0) return;
    y0 = e.touches[0].clientY;
    xPull = e.touches[0].clientX;
    dy = 0;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    // More sideways than down: it is the tab swipe, not the pull.
    const side = Math.abs(e.touches[0].clientX - xPull);
    if (side > 10 && side > e.touches[0].clientY - y0) { y0 = null; place(0, true); return; }
    dy = Math.max(0, e.touches[0].clientY - y0);
    place(dy, false);
  }, { passive: true });
  document.addEventListener('touchend', async () => {
    if (y0 === null) return;
    y0 = null;
    if (!locked) { place(0, true); return; }
    busy = true;
    place(FINGER_READY, true);
    ind.classList.add('refreshing');
    bg.classList.add('refreshing'); // "Loading" takes over with the same background
    try {
      await reloadData();
    } finally {
      locked = false;
      place(0, false);
      ind.classList.remove('refreshing');
      bg.classList.remove('refreshing');
      busy = false;
    }
  });
})();

// Swiping sideways on the main screens goes to the neighbor tab. The screen follows the finger, with the neighbor
// (as it was when left) appearing beside it; released after 1/4 of the width (or a fast flick) it changes screens,
// else it goes back. On the first and last tab the swipe has resistance.
(function swipeBetweenTabs() {
  const EDGE = 24; // near the edges lives Android's back gesture
  let x0 = null;
  let y0 = 0;
  let t0 = 0;
  let dx = 0;
  let mode = null; // null: deciding; 'side': swiping; 'none': it is a scroll
  let screen = null;
  let bar = null;
  let index = -1;
  let width = 0;
  let previews = new Map();

  const scrollsSideways = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowX;
      if ((o === 'auto' || o === 'scroll') && n.scrollWidth > n.clientWidth + 1) return true;
    }
    return false;
  };
  /** Draws the neighbor (as it was when left) beside the current screen, without touching the history. */
  function preview(i) {
    if (previews.has(i)) return previews.get(i);
    const m = tabMemory.get(i);
    const [path, q = ''] = (m ? m.route : TAB_IDS[i]).split('?');
    const div = document.createElement('div');
    div.className = 'tab-preview';
    div.setAttribute('aria-hidden', 'true');
    root().appendChild(div);
    for (const [pattern, s] of ROUTES) {
      const match = path.match(pattern);
      if (match) { s({ id: match[1], params: new URLSearchParams(q), root: div }); break; }
    }
    const t = div.querySelector(':scope > .screen');
    if (t && m) applyScroll(t, m.tops);
    previews.set(i, div);
    return div;
  }
  function clearPreviews() { previews.forEach((d) => d.remove()); previews = new Map(); }

  const move = (x) => {
    screen.classList.toggle('screen-side', !!x);
    screen.style.transform = x ? `translateX(${x}px)` : '';
    if (bar) {
      bar.style.transform = x ? `translateX(${-x}px)` : '';
      bar.style.setProperty('--tab', String(Math.min(TAB_IDS.length - 1, Math.max(0, index - x / width))));
    }
    const neighbor = x < 0 ? index + 1 : x > 0 ? index - 1 : -1;
    previews.forEach((d, i) => { if (i !== neighbor) d.style.visibility = 'hidden'; });
    if (neighbor >= 0 && neighbor < TAB_IDS.length) {
      const d = preview(neighbor);
      d.style.visibility = '';
      d.style.transform = `translateX(${x < 0 ? x + width : x - width}px)`;
    }
  };

  document.addEventListener('touchstart', (e) => {
    x0 = null;
    if (e.touches.length !== 1) return;
    index = tabIndex(currentRoute().path);
    if (index < 0) return;
    if (document.querySelector('.sheet-bg:not(.closing), .loading, .viewer, .screen-leaving, .tab-preview')) return;
    const t = e.touches[0];
    if (t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return;
    if (e.target.closest('input, textarea, select, .bar') || scrollsSideways(e.target)) return;
    if (hasChanges()) return;
    screen = root().querySelector(':scope > .screen');
    if (!screen) return;
    bar = screen.querySelector('.bar');
    width = root().clientWidth;
    x0 = t.clientX;
    y0 = t.clientY;
    t0 = performance.now();
    dx = 0;
    mode = null;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (x0 === null) return;
    const t = e.touches[0];
    const mx = t.clientX - x0;
    const my = t.clientY - y0;
    if (mode === null) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      mode = Math.abs(mx) > Math.abs(my) * 1.2 ? 'side' : 'none';
      if (mode === 'none') { x0 = null; return; }
      x0 = t.clientX; // starts from where the gesture was recognized (no jump)
      saveScroll();
    }
    e.preventDefault();
    dx = t.clientX - x0;
    const noNeighbor = (dx > 0 && index === 0) || (dx < 0 && index === TAB_IDS.length - 1);
    move(noNeighbor ? dx * 0.25 : dx);
  }, { passive: false });

  const release = () => {
    if (x0 === null || mode !== 'side') { x0 = null; return; }
    x0 = null;
    const fast = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, performance.now() - t0) > 0.35;
    const target = dx < 0 ? index + 1 : index - 1;
    if ((Math.abs(dx) > width / 4 || fast) && target >= 0 && target < TAB_IDS.length) {
      clearPreviews();
      goToTab(target, dx);
      return;
    }
    const now = Number((screen.style.transform.match(/-?[\d.]+/) || [0])[0]);
    const neighbor = previews.get(now < 0 ? index + 1 : index - 1);
    move(0);
    if (!now || matchMedia('(prefers-reduced-motion: reduce)').matches) { clearPreviews(); return; }
    const op = { duration: 200, easing: EASING };
    const s = screen;
    s.classList.add('screen-side');
    const a = s.animate([{ transform: `translateX(${now}px)` }, { transform: 'none' }], op);
    if (bar) {
      bar.animate([{ transform: `translateX(${-now}px)` }, { transform: 'none' }], op);
      const mark = bar.querySelector('.bar-mark');
      const from = Math.min(TAB_IDS.length - 1, Math.max(0, index - now / width));
      if (mark) mark.animate([{ transform: `translateX(${from * 100}%)` }, { transform: `translateX(${index * 100}%)` }], op);
    }
    if (neighbor) {
      const out = now < 0 ? width : -width;
      neighbor.style.visibility = '';
      neighbor.style.transform = `translateX(${out}px)`;
      neighbor.animate([{ transform: `translateX(${now + out}px)` }, { transform: `translateX(${out}px)` }], op);
    }
    a.onfinish = a.oncancel = () => { s.classList.remove('screen-side'); clearPreviews(); };
  };
  document.addEventListener('touchend', release, { passive: true });
  document.addEventListener('touchcancel', release, { passive: true });
})();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  // When a new version takes over (new service worker), reload once to use it now instead of on the next opening.
  // On the first install there is no previous version: no reload.
  const hadVersion = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadVersion || reloaded) return;
    reloaded = true;
    location.reload();
  });
}

init();

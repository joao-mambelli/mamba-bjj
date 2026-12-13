/**
 * Reads. Before drawing a screen the app calls loadRoute(path), which puts in memory the documents the screen
 * shows; the screens then use the synchronous getters below. The teacher's profile and gyms have live listeners.
 * Firestore keeps a copy on the device: offline, reads come from it.
 */
import {
  doc, collection, getDoc, getDocFromCache, getDocs, getDocsFromCache, query, where, orderBy, limit, startAfter,
  onSnapshot,
} from './vendor/firebase.js';
import { normalize } from './rules.js';

let db = null;
let user = null; // { uid, email }
export const database = () => db;
export const uid = () => (user ? user.uid : '');

// ---------- Connection ----------

let offline = typeof navigator !== 'undefined' && navigator.onLine === false;
const connectionListeners = new Set();
export const online = () => !offline;
/** Called by the app when the connection drops or comes back (and by the tests). */
export function setConnection(connected) {
  const changed = offline === !!connected;
  offline = !connected;
  if (changed) connectionListeners.forEach((f) => f(connected));
}
export function onConnectionChange(f) { connectionListeners.add(f); }

/** Read refused by the rules (account not on the allowlist). */
export const noAccess = (error) => !!error && error.code === 'permission-denied';

export class Offline extends Error {
  constructor(msg = 'No internet, and this data is not saved on the device yet. Connect and try again.') {
    super(msg);
    this.code = 'OFFLINE';
  }
}

const record = (snap) => ({ ...snap.data(), id: snap.id });

/** Reads a document: from the server when online (device copy as fallback), else only from the copy. */
export async function readDoc(ref) {
  if (!online()) {
    try { return await getDocFromCache(ref); } catch (e) { throw new Offline(); }
  }
  try {
    return await getDoc(ref);
  } catch (error) {
    if (noAccess(error)) throw error;
    try { return await getDocFromCache(ref); } catch (e) { throw new Offline(); }
  }
}

/** Reads a query: from the server when online, else whatever is in the device copy. */
export async function readQuery(q) {
  if (!online()) return getDocsFromCache(q);
  try {
    return await getDocs(q);
  } catch (error) {
    if (noAccess(error)) throw error;
    return getDocsFromCache(q);
  }
}

// ---------- Memory ----------

let me = null; // users/{uid}, or null before the onboarding
let gyms = []; // gyms the teacher is a member of
const people = new Map(); // cpf → person
const graduations = new Map(); // cpf → [graduation], newest first
const enrollments = new Map(); // 'gymId/cpf' → enrollment
let list = { key: '', items: [], last: null, done: false }; // current students list (paged)

let version = 0; // bumped by writes and pull-to-refresh: the next loadRoute reads again
export const markForReload = () => { version += 1; };
const changeListeners = new Set();
export function onDataChange(f) { changeListeners.add(f); }
const changed = (origin) => changeListeners.forEach((f) => f(origin));

export function reset() {
  stopListeners();
  me = null;
  gyms = [];
  people.clear();
  graduations.clear();
  enrollments.clear();
  list = { key: '', items: [], last: null, done: false };
}

// ---------- Live listeners (profile and gyms) ----------

let listeners = [];
function stopListeners() { listeners.forEach((stop) => stop()); listeners = []; }

/**
 * Starts the listeners of the signed-in teacher. Resolves when both answered once (from the device copy when
 * offline). Rejects with permission-denied when the account is not allowlisted.
 */
export function start(database, signedUser, onError = () => {}) {
  reset();
  db = database;
  user = signedUser ? { uid: signedUser.uid, email: signedUser.email || '' } : null;
  return new Promise((resolve, reject) => {
    let pending = 2;
    let first = true;
    const ready = () => { if (--pending === 0 && first) { first = false; resolve(); } };
    const fail = (error) => { if (first) { first = false; reject(error); } else onError(error); };
    let gotMe = false;
    listeners.push(onSnapshot(doc(db, 'users', user.uid), (snap) => {
      me = snap.exists() ? record(snap) : null;
      if (!gotMe) { gotMe = true; ready(); } else changed('live');
    }, fail));
    let gotGyms = false;
    const q = query(collection(db, 'gyms'), where('memberUids', 'array-contains', user.uid));
    listeners.push(onSnapshot(q, (snap) => {
      gyms = snap.docs.map(record).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      if (!gotGyms) { gotGyms = true; ready(); } else changed('live');
    }, fail));
  });
}

// ---------- Getters ----------

export const profile = () => me;
export const myGyms = () => gyms;
export const gym = (id) => gyms.find((g) => g.id === id) || null;
export const myRole = (g) => (g && g.members ? g.members[uid()] || '' : '');

const GYM_KEY = 'mamba-bjj:gym';
/** The gym the Students tab shows (remembered on the device). */
export function currentGym() {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(GYM_KEY) : '';
  return gym(saved) || gyms[0] || null;
}
export function setCurrentGym(id) { if (typeof localStorage !== 'undefined') localStorage.setItem(GYM_KEY, id); }

export const person = (cpf) => people.get(cpf) || null;
export const history = (cpf) => graduations.get(cpf) || [];
export const enrollment = (gymId, cpf) => enrollments.get(gymId + '/' + cpf) || null;
export const studentList = () => list;

/** Puts a document written by an action in memory (the screen redraws without reading again). */
export function remember(kind, rec) {
  if (kind === 'person') people.set(rec.cpf, rec);
  if (kind === 'enrollment') enrollments.set(rec.gymId + '/' + rec.cpf, rec);
  if (kind === 'graduation') graduations.set(rec.cpf, [rec, ...history(rec.cpf).filter((g) => g.id !== rec.id)]);
  changed('action');
}

// ---------- Loading per screen ----------

const PAGE = 20;

/** Looks a person up by CPF (exact): null when not registered. */
export async function lookupPerson(cpf) {
  const snap = await readDoc(doc(db, 'people', cpf));
  if (!snap.exists()) return null;
  const p = record(snap);
  people.set(cpf, p);
  return p;
}

/** First page (or the next one, with more) of the students of a gym; search: start of any word of the name. */
export async function loadStudents(gymId, { search = '', more = false } = {}) {
  const term = normalize(search).split(/\s+/)[0] || '';
  const key = `${gymId}|${term}|${version}`;
  if (!more && list.key === key) return list;
  if (more && (list.key !== key || list.done)) return list;
  const base = collection(db, 'gyms', gymId, 'enrollments');
  const filters = [where('active', '==', true)];
  if (term) filters.push(where('search', 'array-contains', term));
  const parts = [...filters, orderBy('name'), limit(PAGE)];
  if (more && list.last) parts.push(startAfter(list.last));
  const snap = await readQuery(query(base, ...parts));
  const items = snap.docs.map((d) => ({ ...record(d), gymId }));
  items.forEach((e) => enrollments.set(gymId + '/' + e.cpf, e));
  list = {
    key,
    items: more ? [...list.items, ...items] : items,
    last: snap.docs[snap.docs.length - 1] || list.last,
    done: snap.docs.length < PAGE,
  };
  return list;
}

/** A student: the person, the graduation history and the enrollment in the gym. */
async function loadStudent(gymId, cpf) {
  const [p, hist, enr] = await Promise.all([
    readDoc(doc(db, 'people', cpf)),
    readQuery(query(collection(db, 'people', cpf, 'graduations'), orderBy('date', 'desc'))),
    gymId ? readDoc(doc(db, 'gyms', gymId, 'enrollments', cpf)) : null,
  ]);
  if (p.exists()) people.set(cpf, record(p));
  graduations.set(cpf, hist.docs.map((d) => ({ ...record(d), cpf })));
  if (enr && enr.exists()) enrollments.set(gymId + '/' + cpf, { ...record(enr), gymId });
}

/** Called by the router before drawing the screen of path (e.g. 'student/12345678909'). */
export async function loadRoute(path, params) {
  const g = currentGym();
  if (path === 'students' && g) await loadStudents(g.id, { search: params.get('q') || '' });
  const m = path.match(/^student\/(\d{11})/);
  if (m) await loadStudent(params.get('gym') || (g && g.id) || '', m[1]);
}

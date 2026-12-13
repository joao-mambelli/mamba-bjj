/**
 * Writes. Each action validates its input (js/model.js), builds ONE batch with everything that changes together
 * and sends it. Batches work offline: the write stays in the device copy and goes to the server when the
 * connection comes back, and the screen moves on right away. The security rules (firestore.rules) re-check the
 * invariants on the server (CPF claimed once, belt only changes with a graduation record...).
 */
import { doc, collection, writeBatch } from './vendor/firebase.js';
import * as data from './data.js';
import {
  validateTeacher, validatePerson, validateGym, validateGraduation, enrollmentFields, ValidationError,
} from './model.js';
import { searchTerms, upper } from './rules.js';

const SERVER_WAIT = 4000;
let reportLateError = (error) => console.error(error);
/** How to show the error of a write the server refused later (the screen had already moved on). */
export function onLateError(f) { reportLateError = f; }

const nowIso = () => new Date().toISOString();

/**
 * Commits a batch. Online, waits a few seconds for the server (so an error shows right away); after that, or
 * offline, the screen moves on and an error that comes later is reported through onLateError.
 */
export async function commit(batch) {
  let answered = false;
  let movedOn = false;
  const p = batch.commit().then(() => { answered = true; }, (error) => {
    answered = true;
    if (movedOn) reportLateError(error);
    throw error;
  });
  if (!data.online()) { movedOn = true; p.catch(() => {}); return; }
  await Promise.race([p, new Promise((ok) => setTimeout(ok, SERVER_WAIT))]);
  if (!answered) { movedOn = true; p.catch(() => {}); }
}

function needsInternet(what) {
  if (!data.online()) throw new ValidationError(what + ' needs the internet. Connect and try again.');
}

// ---------- Teacher profile (onboarding) ----------

/** Creates users/{uid} and claims people/{cpf} for this account, in one batch. */
async function createProfile({ name, cpf }) {
  needsInternet('Creating your profile'); // the CPF claim must be checked against the server
  const t = validateTeacher({ name, cpf });
  const uid = data.uid();
  const existing = await data.lookupPerson(t.cpf);
  if (existing && existing.userUid && existing.userUid !== uid) throw new ValidationError('This CPF already belongs to another account.');
  const db = data.database();
  const b = writeBatch(db);
  b.set(doc(db, 'users', uid), { name: t.name, cpf: t.cpf, createdAt: nowIso() });
  if (existing) {
    // Already registered (e.g. as a student by their own teacher): link it to this account.
    b.update(doc(db, 'people', t.cpf), { userUid: uid });
  } else {
    b.set(doc(db, 'people', t.cpf), {
      cpf: t.cpf, name: t.name, birthDate: '', belt: 'white', stripes: 0, userUid: uid, createdBy: uid, createdAt: nowIso(),
    });
  }
  await commit(b);
  return { cpf: t.cpf };
}

// ---------- Gyms ----------

async function createGym({ name, city }) {
  const g = validateGym({ name, city });
  const uid = data.uid();
  const db = data.database();
  const ref = doc(collection(db, 'gyms'));
  const b = writeBatch(db);
  b.set(ref, { ...g, members: { [uid]: 'owner' }, memberUids: [uid], createdBy: uid, createdAt: nowIso() });
  await commit(b);
  data.setCurrentGym(ref.id);
  return { id: ref.id };
}

// ---------- Students ----------

/**
 * Enrolls a student in a gym. If the CPF is already registered (another gym, or the teacher themself), the
 * shared person is reused as it is; otherwise the person is created. Both go in the same batch.
 */
async function enrollStudent({ gymId, student }) {
  const p = validatePerson(student);
  const existing = data.person(p.cpf) || await data.lookupPerson(p.cpf);
  if (data.enrollment(gymId, p.cpf) && data.enrollment(gymId, p.cpf).active) throw new ValidationError('This student is already in this gym.');
  const uid = data.uid();
  const db = data.database();
  const b = writeBatch(db);
  const person = existing || {
    cpf: p.cpf, name: p.name, birthDate: p.birthDate, belt: p.belt, stripes: p.stripes, userUid: null, createdBy: uid, createdAt: nowIso(),
  };
  if (!existing) b.set(doc(db, 'people', p.cpf), person);
  const enr = { ...enrollmentFields(person), since: nowIso().slice(0, 10), active: true, addedBy: uid };
  b.set(doc(db, 'gyms', gymId, 'enrollments', p.cpf), enr);
  await commit(b);
  data.remember('person', person);
  data.remember('enrollment', { ...enr, gymId });
  data.markForReload();
  return { cpf: p.cpf };
}

/** Edits the shared data of a person (name, birth date) and the copy in this gym's enrollment. */
async function updateStudent({ gymId, cpf, name, birthDate }) {
  const current = data.person(cpf);
  const p = validatePerson({ ...current, name, birthDate });
  const db = data.database();
  const b = writeBatch(db);
  b.update(doc(db, 'people', cpf), { name: p.name, birthDate: p.birthDate });
  // Other gyms keep their copy of the name until they reload it (see docs/data-model.md, "Copies").
  if (data.enrollment(gymId, cpf)) b.update(doc(db, 'gyms', gymId, 'enrollments', cpf), { name: p.name, search: searchTerms(p.name) });
  await commit(b);
  data.remember('person', { ...current, name: p.name, birthDate: p.birthDate });
  data.markForReload();
  return { cpf };
}

/** New belt or stripe: the graduation record, the person's rank and this gym's copy, in one batch. */
async function graduate({ gymId, cpf, belt, stripes, date }) {
  const current = data.person(cpf);
  const g = validateGraduation(current, { belt, stripes, date });
  const uid = data.uid();
  const me = data.profile();
  const db = data.database();
  const ref = doc(collection(db, 'people', cpf, 'graduations'));
  const gym = data.gym(gymId);
  const rec = {
    ...g, from: { belt: current.belt, stripes: current.stripes }, gymId, gymName: gym ? gym.name : '',
    teacherUid: uid, teacherName: me ? me.name : '', createdAt: nowIso(),
  };
  const b = writeBatch(db);
  b.set(ref, rec);
  b.update(doc(db, 'people', cpf), { belt: g.belt, stripes: g.stripes, lastGraduation: ref.id });
  b.update(doc(db, 'gyms', gymId, 'enrollments', cpf), { belt: g.belt, stripes: g.stripes });
  await commit(b);
  data.remember('graduation', { ...rec, id: ref.id, cpf });
  data.remember('person', { ...current, belt: g.belt, stripes: g.stripes, lastGraduation: ref.id });
  data.markForReload();
  return { id: ref.id };
}

/** Takes the student out of the gym's list (active: false). Nothing is deleted; enrolling again restores it. */
async function leaveGym({ gymId, cpf }) {
  const db = data.database();
  const b = writeBatch(db);
  b.update(doc(db, 'gyms', gymId, 'enrollments', cpf), { active: false, leftAt: nowIso() });
  await commit(b);
  data.markForReload();
  return { cpf };
}

async function updateProfileName({ name }) {
  const n = upper(name).trim();
  if (!n) throw new ValidationError('Enter your name.');
  const db = data.database();
  const b = writeBatch(db);
  b.update(doc(db, 'users', data.uid()), { name: n });
  await commit(b);
  return {};
}

// ---------- Running actions from the screens ----------

const ACTIONS = {
  createProfile, updateProfileName, createGym, enrollStudent, updateStudent, graduate, leaveGym,
};

// The app wraps each action to show "Loading" for at least MIN_LOADING (the tests run without the wrapper).
let wrapper = null;
export function setWrapper(f) { wrapper = f; }

/** Runs an action by name. Returns { id | cpf, ... }. */
export async function run(action, params = {}) {
  const fn = ACTIONS[action];
  if (!fn) throw new Error('Unknown action: ' + action);
  return wrapper ? wrapper(() => fn(params)) : fn(params);
}

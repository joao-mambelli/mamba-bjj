/**
 * Security rules and actions against the Firestore emulator (npm test starts it). Uses fictitious data only.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, getDocs, collection, query, where, writeBatch } from 'firebase/firestore';
import * as data from '../js/data.js';
import { run } from '../js/actions.js';
import { fakeCpf } from '../tools/fake-cpf.mjs';

let env;
const A = { uid: 'uid-a', email: 'a.test@example.com' };
const B = { uid: 'uid-b', email: 'b.test@example.com' };
const X = { uid: 'uid-x', email: 'x.test@example.com' }; // not allowlisted
const CPF_A = fakeCpf(1);
const CPF_B = fakeCpf(2);
const CPF_S = fakeCpf(3);
const now = '2026-12-13T12:00:00.000Z';

const ctx = (u) => env.authenticatedContext(u.uid, { email: u.email, email_verified: true }).firestore();

async function admin(f) { await env.withSecurityRulesDisabled((c) => f(c.firestore())); }

before(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-mamba-bjj',
    firestore: { host, port: Number(port), rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { data.reset(); await env.cleanup(); });
beforeEach(async () => {
  data.reset();
  await env.clearFirestore();
  await admin(async (db) => {
    await setDoc(doc(db, 'access', A.email), { note: 'A' });
    await setDoc(doc(db, 'access', B.email), { note: 'B' });
  });
});

/** Teacher A with profile and a gym, created through the actions (like the app). */
async function teacherWithGym(u = A, cpf = CPF_A) {
  await data.start(ctx(u), u);
  await run('createProfile', { name: 'prof ' + u.uid, cpf });
  const { id } = await run('createGym', { name: 'academia teste', city: '' });
  await new Promise((r) => setTimeout(r, 50)); // the gyms listener receives the new gym
  return id;
}

test('allowlist: only listed, verified accounts read', async () => {
  await admin((db) => setDoc(doc(db, 'people', CPF_S), { cpf: CPF_S, name: 'S' }));
  await assertSucceeds(getDoc(doc(ctx(A), 'people', CPF_S)));
  await assertFails(getDoc(doc(ctx(X), 'people', CPF_S)));
  const unverified = env.authenticatedContext(A.uid, { email: A.email, email_verified: false }).firestore();
  await assertFails(getDoc(doc(unverified, 'people', CPF_S)));
  await assertSucceeds(getDoc(doc(ctx(X), 'access', X.email))); // own entry (tells "not allowed" apart)
  await assertFails(getDocs(collection(ctx(A), 'access')));
  await assertFails(setDoc(doc(ctx(A), 'access', X.email), {}));
});

test('people registry cannot be listed, only looked up by CPF', async () => {
  await assertFails(getDocs(collection(ctx(A), 'people')));
});

test('profile: claims the CPF once; another account cannot claim it', async () => {
  await data.start(ctx(A), A);
  await run('createProfile', { name: 'prof a', cpf: CPF_A });
  const p = (await getDoc(doc(ctx(A), 'people', CPF_A))).data();
  assert.equal(p.userUid, A.uid);
  data.reset();
  await data.start(ctx(B), B);
  await assert.rejects(run('createProfile', { name: 'prof b', cpf: CPF_A }), /another account/);
  // Straight to the database, skipping the app's check: the rules refuse it too.
  const db = ctx(B);
  const b = writeBatch(db);
  b.set(doc(db, 'users', B.uid), { name: 'X', cpf: CPF_A, createdAt: now });
  b.update(doc(db, 'people', CPF_A), { userUid: B.uid });
  await assertFails(b.commit());
});

test('profile links to a person already registered as a student', async () => {
  await admin((db) => setDoc(doc(db, 'people', CPF_B), {
    cpf: CPF_B, name: 'B', birthDate: '', belt: 'blue', stripes: 1, userUid: null, createdBy: A.uid, createdAt: now,
  }));
  await data.start(ctx(B), B);
  await run('createProfile', { name: 'prof b', cpf: CPF_B });
  const p = (await getDoc(doc(ctx(B), 'people', CPF_B))).data();
  assert.equal(p.userUid, B.uid);
  assert.equal(p.belt, 'blue');
});

test('users: cannot be created without the CPF claim, nor change CPF', async () => {
  await assertFails(setDoc(doc(ctx(A), 'users', A.uid), { name: 'A', cpf: CPF_A, createdAt: now }));
  await data.start(ctx(A), A);
  await run('createProfile', { name: 'prof a', cpf: CPF_A });
  await assertFails(updateDoc(doc(ctx(A), 'users', A.uid), { cpf: CPF_B }));
  await assertSucceeds(updateDoc(doc(ctx(A), 'users', A.uid), { name: 'NEW' }));
});

test('gyms: visible to members only; created with the creator as the only owner', async () => {
  const gymId = await teacherWithGym();
  await assertSucceeds(getDoc(doc(ctx(A), 'gyms', gymId)));
  await assertFails(getDoc(doc(ctx(B), 'gyms', gymId)));
  await assertSucceeds(getDocs(query(collection(ctx(A), 'gyms'), where('memberUids', 'array-contains', A.uid))));
  await assertFails(setDoc(doc(ctx(B), 'gyms', 'g2'), { name: 'X', members: { [B.uid]: 'owner', [A.uid]: 'owner' }, memberUids: [B.uid, A.uid], createdBy: B.uid }));
  await assertFails(updateDoc(doc(ctx(B), 'gyms', gymId), { name: 'MINE' }));
  // The owner adds B as a teacher: B now sees the gym.
  await assertSucceeds(updateDoc(doc(ctx(A), 'gyms', gymId), { members: { [A.uid]: 'owner', [B.uid]: 'teacher' }, memberUids: [A.uid, B.uid] }));
  await assertSucceeds(getDoc(doc(ctx(B), 'gyms', gymId)));
  await assertFails(updateDoc(doc(ctx(B), 'gyms', gymId), { name: 'MINE' })); // teacher is not owner
});

test('students: enrolled with a shared person; another gym reuses it', async () => {
  const gymA = await teacherWithGym();
  await run('enrollStudent', { gymId: gymA, student: { name: 'aluno teste', cpf: CPF_S, belt: 'blue', stripes: 1 } });
  data.reset();
  const gymB = await teacherWithGym(B, CPF_B);
  const found = await data.lookupPerson(CPF_S);
  assert.equal(found.name, 'ALUNO TESTE');
  await run('enrollStudent', { gymId: gymB, student: found });
  // One person, two enrollments; each gym only reads its own.
  await assertSucceeds(getDoc(doc(ctx(B), 'gyms', gymB, 'enrollments', CPF_S)));
  await assertFails(getDoc(doc(ctx(B), 'gyms', gymA, 'enrollments', CPF_S)));
  const list = await data.loadStudents(gymB);
  assert.deepEqual(list.items.map((e) => e.name), ['ALUNO TESTE']);
});

test('graduation: record + rank in one batch; the belt cannot change without it', async () => {
  const gymId = await teacherWithGym();
  await run('enrollStudent', { gymId, student: { name: 'aluno', cpf: CPF_S } });
  await assertFails(updateDoc(doc(ctx(A), 'people', CPF_S), { belt: 'black' }));
  await run('graduate', { gymId, cpf: CPF_S, belt: 'white', stripes: 1, date: '2026-12-13' });
  const p = (await getDoc(doc(ctx(A), 'people', CPF_S))).data();
  assert.equal(p.stripes, 1);
  const hist = await getDocs(collection(ctx(A), 'people', CPF_S, 'graduations'));
  assert.equal(hist.size, 1);
  assert.equal(hist.docs[0].data().teacherUid, A.uid);
  assert.equal((await getDoc(doc(ctx(A), 'gyms', gymId, 'enrollments', CPF_S))).data().stripes, 1);
  // History never changes, and a teacher outside the gym cannot graduate the student.
  await assertFails(updateDoc(hist.docs[0].ref, { belt: 'black' }));
  data.reset();
  const otherGym = await teacherWithGym(B, CPF_B);
  await assert.rejects(run('graduate', { gymId: otherGym, cpf: CPF_S, belt: 'blue', stripes: 0, date: '2026-12-13' }));
});

test('leaving a gym keeps the record (active: false), nothing is deleted', async () => {
  const gymId = await teacherWithGym();
  await run('enrollStudent', { gymId, student: { name: 'aluno', cpf: CPF_S } });
  await run('leaveGym', { gymId, cpf: CPF_S });
  const e = (await getDoc(doc(ctx(A), 'gyms', gymId, 'enrollments', CPF_S))).data();
  assert.equal(e.active, false);
  data.markForReload();
  assert.equal((await data.loadStudents(gymId)).items.length, 0);
});

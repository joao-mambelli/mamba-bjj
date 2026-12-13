/**
 * Fictitious data in the EMULATOR (project demo-mamba-bjj), to check the app in the browser without touching any
 * real project. Usage, with the emulators running (npm run emulators): npm run seed
 *
 * Accounts (they show up in the emulator's Google sign-in window):
 * - "Teacher (test)": allowlisted, with profile, owner of a gym with students and graduations.
 * - "New teacher (test)": allowlisted, without profile (shows the onboarding).
 * - "Blocked (test)": not allowlisted (shows "not allowed").
 */
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { fakeCpf } from './fake-cpf.mjs';
import { searchTerms } from '../js/rules.js';

const PROJECT = 'demo-mamba-bjj';
export const ACCOUNTS = [
  { uid: 'uid-teacher', email: 'teacher.test@example.com', name: 'Teacher (test)', allowed: true },
  { uid: 'uid-new', email: 'new.test@example.com', name: 'New teacher (test)', allowed: true },
  { uid: 'uid-blocked', email: 'blocked.test@example.com', name: 'Blocked (test)', allowed: false },
];

const env = await initializeTestEnvironment({
  projectId: PROJECT,
  firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
});

const STUDENTS = [
  ['ANA SOUZA TESTE', 'blue', 2], ['BRUNO LIMA TESTE', 'white', 3], ['CARLA DIAS TESTE', 'purple', 0],
  ['DIEGO ROCHA TESTE', 'white', 0], ['ELISA MOURA TESTE', 'brown', 1], ['FABIO NUNES TESTE', 'blue', 0],
];

await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  const now = new Date().toISOString();
  for (const a of ACCOUNTS.filter((x) => x.allowed)) await setDoc(doc(db, 'access', a.email), { note: a.name, addedAt: now });
  const teacherCpf = fakeCpf(1);
  await setDoc(doc(db, 'users', 'uid-teacher'), { name: 'PROFESSOR TESTE', cpf: teacherCpf, createdAt: now });
  await setDoc(doc(db, 'people', teacherCpf), {
    cpf: teacherCpf, name: 'PROFESSOR TESTE', birthDate: '', belt: 'black', stripes: 2, userUid: 'uid-teacher', createdBy: 'uid-teacher', createdAt: now,
  });
  const gymId = 'gym-test';
  await setDoc(doc(db, 'gyms', gymId), {
    name: 'ACADEMIA TESTE', city: 'CIDADE', members: { 'uid-teacher': 'owner' }, memberUids: ['uid-teacher'], createdBy: 'uid-teacher', createdAt: now,
  });
  for (const [i, [name, belt, stripes]] of STUDENTS.entries()) {
    const cpf = fakeCpf(10 + i);
    const gradId = 'g' + i;
    await setDoc(doc(db, 'people', cpf), {
      cpf, name, birthDate: '2000-01-15', belt, stripes, userUid: null, createdBy: 'uid-teacher', createdAt: now, lastGraduation: gradId,
    });
    await setDoc(doc(db, 'people', cpf, 'graduations', gradId), {
      belt, stripes, date: '2026-06-1' + i, from: { belt: 'white', stripes: 0 }, gymId, gymName: 'ACADEMIA TESTE',
      teacherUid: 'uid-teacher', teacherName: 'PROFESSOR TESTE', createdAt: now,
    });
    await setDoc(doc(db, 'gyms', gymId, 'enrollments', cpf), {
      cpf, name, belt, stripes, search: searchTerms(name), since: '2025-03-01', active: true, addedBy: 'uid-teacher',
    });
  }
});
await env.cleanup();

// Accounts in the Authentication emulator (simulated Google sign-in).
const r = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:batchCreate`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
  body: JSON.stringify({
    users: ACCOUNTS.map((a) => ({
      localId: a.uid, email: a.email, displayName: a.name, emailVerified: true,
      providerUserInfo: [{ providerId: 'google.com', rawId: 'google-' + a.uid, email: a.email, displayName: a.name }],
    })),
  }),
});
console.log('Accounts:', r.status);
console.log('Emulator ready. Fictitious CPF of a seeded student, to try "Add student" with an existing person:', fakeCpf(10));
console.log('A new fictitious CPF, for a new person:', fakeCpf(99));

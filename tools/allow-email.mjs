/**
 * Adds (or removes) a Google account on the allowlist of the REAL project: access/{email}.
 * The emails stay in Firestore, never in this public repository.
 *
 * Needs a service account key of the project in secrets/firebase-admin.json (outside git).
 * Usage: node tools/allow-email.mjs someone@gmail.com ["note"]
 *        node tools/allow-email.mjs --remove someone@gmail.com
 * The same can be done by hand in the Firebase console: Firestore > access > add document with the email as ID.
 */
import { readFileSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const args = process.argv.slice(2);
const remove = args[0] === '--remove';
const email = String((remove ? args[1] : args[0]) || '').trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+$/.test(email)) {
  console.error('Usage: node tools/allow-email.mjs [--remove] email [note]');
  process.exit(1);
}
const key = JSON.parse(readFileSync(new URL('../secrets/firebase-admin.json', import.meta.url), 'utf8'));
initializeApp({ credential: cert(key) });
const ref = getFirestore().doc('access/' + email);
if (remove) await ref.delete();
else await ref.set({ note: args[1] || '', addedAt: new Date().toISOString() });
console.log((remove ? 'Removed: ' : 'Allowed: ') + email);

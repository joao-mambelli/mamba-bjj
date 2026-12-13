/**
 * Firebase web app configuration. It is NOT a secret: it only names the project. Who reads and writes is decided by
 * the Firestore rules (firestore.rules), which only accept allowlisted accounts.
 *
 * TODO(setup): the real Firebase project does not exist yet. Create it (see README, "First setup"), then paste its
 * web app config here. Until then the app only works against the emulators (localhost).
 *
 * On localhost the app always uses the emulators (Firestore and Authentication) instead of the real project; to use
 * the real project from the computer, open it with ?production in the address.
 */
export const FIREBASE = {
  apiKey: 'TODO',
  authDomain: 'TODO.firebaseapp.com',
  projectId: 'TODO',
  appId: 'TODO',
};

export const EMULATOR_PROJECT = 'demo-mamba-bjj';
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
export const USE_EMULATORS = local && !new URLSearchParams(location.search).has('production');

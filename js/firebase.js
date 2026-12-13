/**
 * Firebase in the browser: the app, Google sign-in and Firestore with the on-device copy (works offline).
 */
import {
  initializeApp, initializeAuth, indexedDBLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider,
  signInWithPopup, signInWithCredential, signOut, onAuthStateChanged, connectAuthEmulator, initializeFirestore,
  persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
} from './vendor/firebase.js';
import { FIREBASE, USE_EMULATORS, EMULATOR_PROJECT } from './config.js';

const app = initializeApp(USE_EMULATORS ? { ...FIREBASE, apiKey: 'demo-key', projectId: EMULATOR_PROJECT } : FIREBASE);

// indexedDB persistence: signing in happens once per device. popupRedirectResolver is required by signInWithPopup
// when using initializeAuth (getAuth adds it by itself, but also pulls code the app does not need).
export const auth = initializeAuth(app, {
  persistence: indexedDBLocalPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});

// Persistent local cache: reads come from the device when offline, and writes are queued and sent when the
// connection comes back. The multi-tab manager lets two tabs (or the installed app and a tab) share it.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (USE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  // Emulators only: sign in without the Google window (the emulator accepts an unsigned token). Used by the
  // browser checks (see README).
  window.signInOnEmulator = (sub, email) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub, email, email_verified: true })));
}

/** Sign in with a Google account (Google window). switchAccount: asks to choose the account even if there is one. */
export function signIn({ switchAccount = false } = {}) {
  const provider = new GoogleAuthProvider();
  if (switchAccount) provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provider);
}

export const signOutUser = () => signOut(auth);

/** f(user): called with the signed-in user, or null, whenever that changes. */
export const onUserChanged = (f) => onAuthStateChanged(auth, f);

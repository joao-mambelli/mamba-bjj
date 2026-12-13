/**
 * Entry of the Firebase bundle used by the app (js/vendor/firebase.js). The app has no build step: this file is
 * bundled only when the SDK version changes or an export is added (npm run vendor). Keep it in sync with
 * tests/firebase-node.mjs, which gives the tests the same exports from the SDK installed in Node.
 */
export { initializeApp } from 'firebase/app';
export {
  initializeAuth, indexedDBLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut,
  onAuthStateChanged, connectAuthEmulator,
} from 'firebase/auth';
export {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, doc, collection,
  getDoc, getDocFromCache, getDocs, getDocsFromCache, query, where, orderBy, limit, startAfter, writeBatch,
  increment, deleteField, onSnapshot, documentId, setDoc, waitForPendingWrites,
} from 'firebase/firestore';

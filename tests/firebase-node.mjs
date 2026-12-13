/** In the tests (Node), the same exports as js/vendor/firebase.js, from the installed SDK (see tests/loader.mjs). */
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

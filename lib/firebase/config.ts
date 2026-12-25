import {
  getFirestore,
  initializeFirestore,
  connectFirestoreEmulator,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { app, auth, USES_EMULATOR } from './auth';

/**
 * Firestore, on the app of ./auth. Whoever imports this module loads the Firestore SDK: the root layout,
 * the public pages and the Panoramica reach it only through an `import()`
 * (__tests__/firestoreOffTheRoot.test.ts). `auth` is re-exported for scripts/exercisePension*.mts,
 * and because the tests' mock of this module is where they say who is signed in (__tests__/firebaseAuthSetup.ts).
 */

function createFirestoreInstance() {
  if (typeof window === 'undefined') {
    return getFirestore(app);
  }

  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (error) {
    console.warn('[firebase] Persistent Firestore cache unavailable, falling back to memory cache:', error);

    try {
      return initializeFirestore(app, {
        localCache: memoryLocalCache(),
      });
    } catch (fallbackError) {
      console.warn('[firebase] Memory Firestore cache fallback unavailable, using default instance:', fallbackError);
      return getFirestore(app);
    }
  }
}

export { auth };
export const db = createFirestoreInstance();

// ── Local Emulator Suite: Firestore ─────────────────────────────────────────────
// The other half of ./auth's block, with a flag of its own (the two modules load at different moments).
if (USES_EMULATOR) {
  const globalWithFlag = globalThis as typeof globalThis & { __firebaseFirestoreEmulatorConnected?: boolean };
  if (!globalWithFlag.__firebaseFirestoreEmulatorConnected) {
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    globalWithFlag.__firebaseFirestoreEmulatorConnected = true;
    console.info('[firebase] Connected to LOCAL emulators (Auth :9099, Firestore :8080).');
  }
}

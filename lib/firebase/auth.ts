import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { clientProjectId } from './emulatorProject';

/**
 * The Firebase app and Auth, WITHOUT Firestore: what the root layout, the public pages and
 * `authenticatedFetch` load. The Firestore instance lives in ./config, which imports this module — never
 * the other way round —, and nothing on those pages' static graph imports `firebase/firestore`
 * (__tests__/firestoreOffTheRoot.test.ts). Since 2026-12: Firestore and re2js were 145 KB gz in front of
 * every page, `/login` included.
 */

// On the emulators a page served on :3100+N belongs to Playwright worker N and reads that worker's
// Firestore project (lib/firebase/emulatorProject.ts). The flag is compared HERE, as a literal the
// bundler inlines: a production build keeps the baked project whatever port serves it.
export const USES_EMULATOR = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === 'true';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: clientProjectId(
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    USES_EMULATOR,
    typeof window === 'undefined' ? undefined : window.location.port,
  ),
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase only if it hasn't been initialized yet
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);

// ── Local Emulator Suite: Auth ──────────────────────────────────────────────────
// When NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true (set by the `dev:emulator` npm script), route Auth to
// the local emulator instead of the cloud project; Firestore's half is in ./config. This keeps
// development and manual testing entirely off production data. The port matches firebase.json. The
// globalThis guard prevents a double-connect on Fast Refresh (connect* throws once the SDK has issued
// a request). A flag per SDK: the two modules load at different moments, and one shared flag would
// make the second connect be skipped.
if (USES_EMULATOR) {
  const globalWithFlag = globalThis as typeof globalThis & { __firebaseAuthEmulatorConnected?: boolean };
  if (!globalWithFlag.__firebaseAuthEmulatorConnected) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    globalWithFlag.__firebaseAuthEmulatorConnected = true;
  }
}

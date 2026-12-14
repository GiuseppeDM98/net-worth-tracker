# ESP-23 — The Firestore SDK leaves the root layout: `/login`, `/register`, the landing and Panoramica open without it

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-22 (a green base). Written on
> 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2 (Velocità), move 1 «less code at open»;
> decision 64 (the first of the two sessions that do not touch identity). The «before» is the photograph
> `perf/misure/2026-12-05-a17ae44d/` (`budget.txt`, `composizione.txt`, `tempi-4g-lento.json`).

## 1. The problem today (evidence on the code)

- **Every route downloads the Firestore SDK before it hydrates, `/login` included, which never asks Firestore
  anything.** `composizione.txt`: `@firebase/firestore` 103.5 KB gz and `re2js` 41.2 KB gz (a dependency of
  `@firebase/firestore` 4.17.2, inseparable from it) sit in the chunks every route loads; with the services
  they drag, 156.6 KB gz of `/login`'s 479.1. On the `4g-lento` profile every KB gz of initial JS costs 6.61 ms
  of hydration (r 0.996 over 18 surfaces): about a second, on a page that makes zero Firestore requests
  (`tempi-4g-lento.json`, `login`: `firestoreReqs` 0).
- **The static chains that pin it to the root** (a walk of the static imports from `app/layout.tsx`,
  `app/page.tsx`, `app/login/page.tsx`, `app/register/page.tsx`, `app/dashboard/layout.tsx` and
  `app/dashboard/page.tsx`; with these cut, no route to `firebase/firestore` is left on any of the six):
  1. `contexts/AuthContext.tsx` — `firebase/firestore` (49), `db` from `lib/firebase/config.ts` (50),
     `getDefaultTargets`/`setSettings` from `assetAllocationService` (52). Used in `completeDisplayName` (101),
     `registerGoogleUser` (152–154, 179, 188–190), `signUp` (313–325), `signInWithGoogle` (348–349).
  2. `contexts/ActiveAccountContext.tsx` (28) → `lib/services/accountAccessService.ts`; called once, in the
     effect at 137–164, behind `if (!viewerId) return`.
  3. `contexts/ColorThemeContext.tsx` (5) → `lib/services/userPreferencesService.ts`; called in the effect at
     100–111 (behind `if (!uid …) return`) and in `setColorTheme` (113–120, behind `if (user &&
     !isDemoUid(user.uid))` since 2026-12-07: the demo writes no `userPreferences`).
  4. `lib/utils/authFetch.ts` (1) → `lib/firebase/config.ts`, which builds `auth` AND `db` (60–61).
  5. `formatPercentage` taken from `lib/services/chartService.ts` (320–324, a delegate of `formatPercentageIt`
     in `lib/utils/formatters.ts`, 155–161) by seven modules on the landing's and Panoramica's first load:
     `lib/utils/overviewNarrative.ts` (19), `components/ui/composition-bar.tsx` (14),
     `components/dashboard/overview/CashflowTile.tsx` (5), `ComposizioneTile.tsx` (6), `SintesiTile.tsx` (3),
     `CostiTile.tsx` (3), `AssetPrincipaliTile.tsx` (4). `chartService` imports `assetService` (26) and
     `assetAllocationService` (27).
  6. `app/dashboard/page.tsx` (10) → `hallOfFameService` (`updateHallOfFame`, used once, at 352, after «Crea
     snapshot»); (15) → `lib/hooks/useSnapshots.ts`, whose line 17 imports `snapshotService` for `useSnapshots`,
     while the page takes only `useCreateSnapshot` (77–124), which calls an API route.
  7. `import { Timestamp } from 'firebase/firestore'` as a value import used only as a type:
     `lib/utils/dateHelpers.ts` (1), `types/performance.ts` (1).
- **Panoramica reads one API route** (`/api/dashboard/overview`): of the dashboard pages it is the only one
  whose first screen needs no Firestore read of its own.
- **`doc/guide/velocita.md` (52–56)** records the module as «lasciato stare, senza una spec che lo prenda».

## 2. Goal and acceptance criteria

The Firebase app and Auth live in a module of their own; `firebase/firestore` is reached only through
`lib/firebase/config.ts`, and no module the root layout, the public pages or Panoramica load statically
imports it. What needs Firestore at the root loads it with `import()` at the moment it runs.

| Route | Initial JS today (KB gz) | Expected | Ceiling today → after `--write` |
| --- | --- | --- | --- |
| `/login` | 479.1 | ≈ 322 | 480 → ≈ 329 |
| `/register` | 480.4 | ≈ 324 | 481 → ≈ 331 |
| `/` | 526.9 | ≈ 384 | 527 → ≈ 392 |
| `/dashboard` | 639.7 | ≈ 500 | 641 → ≈ 510 |
| shared | 538.5 | ≈ 385–395 | 539 → ≈ 400 |
| every other `/dashboard/*` | — | unchanged ± 1 | never above today's |

On `4g-lento` (390, first visit, medians of 3): `/login` hydrated 3762 ms → ≈ 2730; Panoramica Auth 4879 → ≈
3950, figure 5262 → ≈ 4340.

1. `lib/firebase/auth.ts` exports `app`, `auth` and `USES_EMULATOR`; `lib/firebase/config.ts` imports them, keeps
   `db` and re-exports `auth`. Proof: U1 (`emulatorProject.test.ts`, extended), U3.
2. No static route to `firebase/firestore` from the six entries of § 1. Proof: U3.
3. Sign-up, Google registration, the displayName fallback, the shared-accounts discovery, the theme sync and
   `setColorTheme` behave as today. Proof: U2, U4, the four `costumeScope*`/`resourceBar` tests unchanged;
   phase B; phase C.
4. `/login`, `/register` and `/` lose at least 140 KB gz, `/dashboard` at least 120; no other route rises above
   its ceiling. Proof: phase A (`perf:budget`, then `--write`).
5. The times are re-measured with the photograph's script on the same machine and recorded. Proof: phase A.
6. The whole Vitest suite is green with ONE new setup file and no change to the 172 files that mock
   `@/lib/firebase/config`. Proof: phase A.

## 3. Decisions

**Owner's.** 64 — identity is not touched here: the SDK stays, Auth resolves in the browser as today.

**Adopted, reversible.**
(a) Two modules, not three: `lib/firebase/auth.ts` (app + Auth) and `lib/firebase/config.ts` (Firestore, importing
the first). Thirty services keep `import { db } from '@/lib/firebase/config'`.
(b) The tests keep mocking `@/lib/firebase/config`: one setup file mocks `@/lib/firebase/auth` by handing back the
`auth` of the test's own config mock. Tried on the code on 2026-12-05: 485 files, 9 157 tests green.
(c) The Firestore half of the user's record becomes a service, `lib/services/userRecordService.ts`, loaded with
`import()` from `AuthContext`.
(d) Only the seven importers of `formatPercentage` on the two first loads change their import; the other 71 keep
`chartService` (their pages load Firestore anyway). `chartService.formatPercentage` stays.
(e) `useCreateSnapshot` moves to its own file; `useSnapshots.ts` keeps the read.
(f) On Panoramica the discovery of the shared accounts and the theme sync arrive when the Firestore chunk has
loaded (after Auth, off the hydration path): `ownerId` is synchronous (`ActiveAccountContext.tsx`, 111–116), so
the page's one read does not wait for them.
(g) A structural test walks the static imports (U3): the rule holds without a build.

**Overturned.** `doc/guide/velocita.md` (52–56), «il modulo di Firestore resta nel grafo del root layout».

## 4. Solution

### 4.1 `lib/firebase/auth.ts` (new) and `lib/firebase/config.ts`

```ts
// lib/firebase/auth.ts
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { clientProjectId } from './emulatorProject';

/**
 * The Firebase app and Auth, WITHOUT Firestore: what the root layout, the public pages and
 * `authenticatedFetch` load. `firebase/firestore` is reached only through ./config, which imports this
 * module — never the other way round (__tests__/firestoreOffTheRoot.test.ts). Since 2026-12:
 * Firestore and re2js were 145 KB gz in front of every page, `/login` included.
 */

// [the comment of config.ts 13–15, moved here verbatim]
export const USES_EMULATOR = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === 'true';

const firebaseConfig = { /* config.ts 18–29, verbatim */ };

// Initialize Firebase only if it hasn't been initialized yet
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);

// ── Local Emulator Suite: Auth ──────────────────────────────────────────────────
// [the comment of config.ts 64–67, kept for Auth; Firestore's half stays in ./config.] A flag per SDK:
// the two modules load at different moments, and connect* throws once the SDK has issued a request.
if (USES_EMULATOR) {
  const globalWithFlag = globalThis as typeof globalThis & { __firebaseAuthEmulatorConnected?: boolean };
  if (!globalWithFlag.__firebaseAuthEmulatorConnected) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    globalWithFlag.__firebaseAuthEmulatorConnected = true;
  }
}
```

```ts
// lib/firebase/config.ts — after
import { getFirestore, initializeFirestore, connectFirestoreEmulator, memoryLocalCache, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { app, auth, USES_EMULATOR } from './auth';

function createFirestoreInstance() { /* 34–57, verbatim */ }

export { auth };
export const db = createFirestoreInstance();

if (USES_EMULATOR) {
  const globalWithFlag = globalThis as typeof globalThis & { __firebaseFirestoreEmulatorConnected?: boolean };
  if (!globalWithFlag.__firebaseFirestoreEmulatorConnected) {
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    globalWithFlag.__firebaseFirestoreEmulatorConnected = true;
    console.info('[firebase] Connected to LOCAL emulators (Auth :9099, Firestore :8080).');
  }
}
```

`lib/utils/authFetch.ts` (1): `import { auth } from '@/lib/firebase/auth';`. The two scripts that take `auth`
with `await import('@/lib/firebase/config')` (`scripts/exercisePensionContributions.mts`, 43;
`scripts/exercisePensionPerformanceAndFire.mts`, 46) stay as they are.

### 4.2 The tests' setup

New file `__tests__/firebaseAuthSetup.ts`, in the `setupFiles` of BOTH projects of `vitest.config.ts` (13–14;
before `domSetup.ts` in `dom`):

```ts
import { vi } from 'vitest';

/**
 * `@/lib/firebase/auth` holds the real Firebase app: no test may load it. 172 test files mock
 * `@/lib/firebase/config`, some with the `auth` their case needs: this hands the same `auth` to the
 * modules that import it from the auth module (lib/utils/authFetch.ts, contexts/AuthContext.tsx), so
 * those mocks stay the one place a test says who is signed in. `'auth' in config`, not `config.auth`:
 * reading an export a mock does not define throws. A test that wants the real module says
 * `vi.unmock('@/lib/firebase/auth')` (__tests__/emulatorProject.test.ts).
 */
vi.mock('@/lib/firebase/auth', async () => {
  const config: Record<string, unknown> = await import('@/lib/firebase/config');
  return { auth: 'auth' in config ? config.auth : { currentUser: null }, app: {}, USES_EMULATOR: false };
});
```

`__tests__/emulatorProject.test.ts`: `vi.unmock('@/lib/firebase/auth');` after its `vi.mock('firebase/auth', …)`
(70); its four browser tests keep their assertions (`initializeApp` once, the project id).

### 4.3 `lib/services/userRecordService.ts` (new) and `AuthContext`

```ts
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { getDefaultTargets, setSettings } from '@/lib/services/assetAllocationService';
import { retryFirestoreOperation } from '@/lib/utils/authHelpers';
import type { UserDocumentName } from '@/lib/utils/authProfile';

/**
 * The Firestore half of a user's record (`users/{uid}` and the default allocation), apart from
 * contexts/AuthContext.tsx so the root layout does not load the Firestore SDK: AuthContext reaches
 * this module with `import()` at the moment it signs somebody up or needs the stored name.
 */
const userRef = (uid: string) => doc(db, 'users', uid);

/** The name fields of `users/{uid}`, or null when the document does not exist. */
export async function readUserDocumentName(uid: string): Promise<UserDocumentName | null> {
  const snapshot = await getDoc(userRef(uid));
  return snapshot.exists() ? (snapshot.data() as UserDocumentName) : null;
}

export async function userRecordExists(uid: string): Promise<boolean> {
  return (await getDoc(userRef(uid))).exists();
}

/** Deletes `users/{uid}` if a refused registration left one behind; says whether it did. */
export async function deleteOrphanUserRecord(uid: string): Promise<boolean> {
  if (!(await userRecordExists(uid))) return false;
  await deleteDoc(userRef(uid));
  return true;
}

/** `users/{uid}` and the default allocation (60% equity, 40% bonds), the second with the retry. */
export async function createUserRecord(uid: string, profile: { email: string | null; displayName: string }): Promise<void> {
  await setDoc(userRef(uid), { email: profile.email, displayName: profile.displayName, createdAt: new Date() });
  await retryFirestoreOperation(async () => {
    await setSettings(uid, { targets: getDefaultTargets() });
  });
}
```

`contexts/AuthContext.tsx`:

- Imports: line 49 goes; line 50 becomes `import { auth } from '@/lib/firebase/auth';`; line 52 goes; line 53
  keeps `waitForAuthTokenRefresh` only. One module-level loader:
  `const loadUserRecords = () => import('@/lib/services/userRecordService');`
- The first statement of `signUp` and of `signInWithGoogle` is `loadUserRecords().catch(() => undefined);`: the
  chunk downloads while the whitelist check, the Auth round trips and the popup run, so the record is written
  as soon as today's (the pages redirect as soon as `user` exists). The later `await loadUserRecords()` reads
  the same module record; a chunk that failed is asked again there, inside the function's own `try`.
- `completeDisplayName` (99–104): inside the same `try`,
  `userDocument = await (await loadUserRecords()).readUserDocumentName(firebaseUser.uid);` — a chunk that
  fails to load lands in the same `catch` and returns, as a failed read does.
- `registerGoogleUser(googleUser)` loses its second parameter. On a refusal (149–156):
  `if (await (await loadUserRecords()).deleteOrphanUserRecord(googleUser.uid)) console.log(…)` with the
  message of line 155, inside the same inner `try`, before `googleUser.delete()`. On success (178–191):
  `await (await loadUserRecords()).createUserRecord(googleUser.uid, { email: googleUser.email, displayName: googleUser.displayName || '' });`
- `signUp` (312–325): steps 5 and 6 become
  `await (await loadUserRecords()).createUserRecord(firebaseUser.uid, { email: firebaseUser.email, displayName: displayName || '' });`
- `signInWithGoogle` (346–354):
  `if (!(await (await loadUserRecords()).userRecordExists(result.user.uid)) && result.user.email) await registerGoogleUser(result.user);`
- The comments of each step stay with the step.

### 4.4 The two contexts

Each `import()` of this section and of § 4.6 lives in a module-level loader called inside the effect or the
handler: an `import()` written inside a component makes the React Compiler skip it whole and turns
`__tests__/reactCompilerCoverage.test.ts` red (AGENTS.md § React Compiler).

`contexts/ActiveAccountContext.tsx`: line 28 goes; the module gains
`const loadAccountAccess = () => import('@/lib/services/accountAccessService');` and the effect (143) reads
`loadAccountAccess().then(({ getSharedAccounts }) => getSharedAccounts(viewerId))`
in place of `getSharedAccounts(viewerId)` — the `.then`/`.catch` that follow are unchanged, so a chunk that
fails to load falls back to the viewer's own account as a failed read does.

`contexts/ColorThemeContext.tsx`: line 5 goes (the file uses neither name as a type); the module gains
`const loadUserPreferences = () => import('@/lib/services/userPreferencesService');` and the effect (104) reads

```ts
void loadUserPreferences()
  .then(({ getUserPreferences }) => getUserPreferences(uid))
  .then((prefs) => {
    // [the comment of 105–108, verbatim]
    if (isColorTheme(prefs.colorTheme)) writeStoredTheme(prefs.colorTheme);
  });
```

and `setColorTheme` (118), inside its demo gate, which stays as it is (`if (user && !isDemoUid(user.uid))`, 117,
with its comment 115–116: the demo's theme stays in the browser, the rules refuse its write since 2026-12-07):
`void loadUserPreferences().then(({ setUserPreferences }) => setUserPreferences(user.uid, { colorTheme: theme }));`

### 4.5 The seven imports of `formatPercentage`

In the seven files of § 1 point 5 the import line becomes
`import { formatPercentageIt as formatPercentage } from '@/lib/utils/formatters';` (merged with the file's
existing import from `formatters` where it has one). The output is the same function. In
`lib/utils/overviewNarrative.ts` the header's sentence at line 12 names `formatters`.
`__tests__/compositionBar.test.ts` (17–18): the mock of `chartService` goes — the bar no longer imports it.

### 4.6 Panoramica's two chains

- New file `lib/hooks/useCreateSnapshot.ts`: the types and the hook of `lib/hooks/useSnapshots.ts` (43–124)
  moved verbatim with the imports they use (`useMutation`, `useQueryClient`, `queryKeys`,
  `authenticatedFetch`); `useSnapshots.ts` keeps `useSnapshots` and `snapshotsQueryOptions`, and its header
  points at the new file. `app/dashboard/page.tsx` (15) and `__tests__/useSnapshots.test.tsx` (20) import from
  the new module; the test's header names `lib/hooks/useCreateSnapshot.ts`, and its mock of `snapshotService`
  (18), which the new module does not import, goes.
- `app/dashboard/page.tsx`: line 10 goes; the module gains
  `const loadHallOfFame = () => import('@/lib/services/hallOfFameService');` and at 352
  `await (await loadHallOfFame()).updateHallOfFame(ownerId);` inside the same
  non-critical `try`.

### 4.7 The two type imports

`lib/utils/dateHelpers.ts` (1) and `types/performance.ts` (1): `import type { Timestamp } from 'firebase/firestore';`.

### 4.8 The order

4.1 + 4.2 (the whole Vitest suite green before going on) → 4.3 → 4.4 → 4.5 → 4.6 → 4.7 → U3 → the measure.

## 5. Constraints and traps

- **`./config` imports `./auth`, never the reverse**, and nothing but `lib/firebase/config.ts` imports
  `firebase/firestore` on the six entries' static graph.
- **`connectAuthEmulator` before Auth's first request, `connectFirestoreEmulator` before Firestore's**: each in
  its module's body, each with its own flag — the old single flag (`config.ts`, 69) would skip the second.
- **A dynamic `import()` sits in a module-level loader** (`const loadX = () => import(…)`) called inside an
  effect or a handler: never a bare `import()` evaluated at module level (it starts the download at hydration),
  never an `import()` written inside a component (the compiler skips the component).
- **The React Compiler**: `registerGoogleUser` and `completeDisplayName` stay module-level functions.
- **Turbopack may redistribute chunks**: a `/dashboard/*` route that rises above its ceiling with no code of its
  own is measured against `develop` on the same checkout the same day before anything is raised
  (`doc/guide/velocita.md` § Il ratchet).
- **`perf:budget -- --write` only lowers**; it runs once, at the end, on the build that is committed, and only
  the entries of § 2's table are kept from it: any other entry it lowered is restored by hand from `develop`
  (index § 10: no `--write` outside the cells a spec names).
- **The measure occupies the machine**: detached chain, nothing else running, `perf:serve` stopped by PID before
  every `perf:build`.
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/emulatorProject.test.ts` (extended) | with the flag on, `connectAuthEmulator` and `connectFirestoreEmulator` are each called once when `@/lib/firebase/config` is imported, and once still after a second import in the same realm (`vi.resetModules()` between the two, the `globalThis` flags kept); with the flag off, neither. The two connect spies are `vi.hoisted` and handed to the `firebase/auth` and `firebase/firestore` mocks; a `beforeEach` deletes `globalThis.__firebaseAuthEmulatorConnected` and `globalThis.__firebaseFirestoreEmulatorConnected` (the file's earlier cases with the flag on raise them) | one shared flag for the two connects, set by the auth module |
| U2 | `__tests__/userRecordService.test.ts` (new; `firebase/firestore`, `@/lib/firebase/config`, `assetAllocationService` mocked) | `createUserRecord` writes `users/{uid}` with `email`, `displayName`, `createdAt` and THEN calls `setSettings(uid, { targets })` with `getDefaultTargets()`'s value; a `setSettings` that rejects once with `{ code: 'permission-denied' }` is called a second time and `createUserRecord` resolves (the real `retryFirestoreOperation` retries that code only and waits 200 ms: fake timers advance it); `deleteOrphanUserRecord` deletes and returns `true` only when the document exists; `readUserDocumentName` returns `null` for a missing document | call `setSettings` before `setDoc` |
| U3 | `__tests__/firestoreOffTheRoot.test.ts` (new; the walker below, in `__tests__/staticImportGraph.ts`) | from each of `app/layout.tsx`, `app/page.tsx`, `app/login/page.tsx`, `app/register/page.tsx`, `app/dashboard/layout.tsx`, `app/dashboard/page.tsx` the static imports reach no `firebase/firestore`; from `app/dashboard/history/page.tsx` they DO (the walker is not blind); `lib/firebase/auth.ts` imports neither `firebase/firestore` nor `./config` | put the static import of `accountAccessService` back in `ActiveAccountContext` |
| U4 | `__tests__/useSnapshots.test.tsx` (import path changed, header pointed at `lib/hooks/useCreateSnapshot.ts`) | unchanged assertions on `useCreateSnapshot` | the invalidation of `queryKeys.dailySnapshots.all` removed from `lib/hooks/useCreateSnapshot.ts` |

U3's walker — `__tests__/staticImportGraph.ts`, a helper module later specs reuse (ESP-24, ESP-25, ESP-29); it follows `@/` and relative specifiers, skips `import type` and braces
whose every name is `type`, and does not follow `import()` — which is the point):

```ts
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const EXTENSIONS = ['.ts', '.tsx', '/index.ts', '/index.tsx'];
const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g;

function resolveSpecifier(specifier: string, from: string): string | null {
  const base = specifier.startsWith('@/') ? path.join(ROOT, specifier.slice(2)) : specifier.startsWith('.') ? path.resolve(path.dirname(from), specifier) : null;
  if (!base) return null;
  if (existsSync(base) && statSync(base).isFile()) return base;
  return EXTENSIONS.map((extension) => base + extension).find((candidate) => existsSync(candidate)) ?? null;
}

function staticImports(file: string): string[] {
  const specifiers: string[] = [];
  for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
    if (match[4]) { specifiers.push(match[4]); continue; }
    if (match[1]) continue;
    const braces = match[2].match(/^\{([^}]*)\}$/s);
    if (braces && braces[1].split(',').map((name) => name.trim()).filter(Boolean).every((name) => name.startsWith('type '))) continue;
    specifiers.push(match[3]);
  }
  return specifiers;
}

/**
 * The chain of files from `entry` to the first static import of `target`, or null. `target` is a
 * package specifier ('firebase/firestore') or a file of the repo ('components/assets/AssetDialog.tsx').
 */
export function staticRouteTo(target: string, entry: string): string[] | null {
  const start = path.join(ROOT, entry);
  const cameFrom = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length > 0) {
    const file = queue.shift()!;
    for (const specifier of staticImports(file)) {
      if (specifier === target) {
        const chain: string[] = [target];
        for (let step: string | null = file; step; step = cameFrom.get(step) ?? null) chain.unshift(path.relative(ROOT, step));
        return chain;
      }
      const resolved = resolveSpecifier(specifier, file);
      if (resolved && path.relative(ROOT, resolved).split(path.sep).join('/') === target) {
        const chain: string[] = [target];
        for (let step: string | null = file; step; step = cameFrom.get(step) ?? null) chain.unshift(path.relative(ROOT, step));
        return chain;
      }
      if (resolved && !cameFrom.has(resolved)) { cameFrom.set(resolved, file); queue.push(resolved); }
    }
  }
  return null;
}
```

The test prints the chain in its failure message (`expect(staticRouteTo(…)).toBeNull()` shows it).

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance and measures: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`,
`npm run build`. A trial `npm run perf:build` + `npm run perf:budget -- --dist=.next-perf --top=40` is run right
after §§ 4.1–4.4, before the rest: a `/dashboard/*` route that rises by more than 1 KB gz there is a stop (the
SDK now enters each page through its own services, and the bundler may split it otherwise). Then, detached: `npm run perf:build`, `npm run perf:budget -- --dist=.next-perf --top=40` (the
table of § 2: stop on a route that lost less than § 2 criterion 4 says, or rose);
`npm run perf:budget -- --dist=.next-perf --write`; emulators + `perf:serve` + `e2e:seed:census` +
`perf/misure/2026-12-05-a17ae44d/misura.mjs` copied into the new folder `perf/misure/<date>-<commit>/` (index
§ 7, C27) and the copy run: `node perf/misure/<date>-<commit>/misura.mjs --step=seed`, then
`node perf/misure/<date>-<commit>/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo --surfaces=landing,login,register,panoramica,patrimonio --label=esp-23` (its folder is the default `--out`),
`--step=unseed`; a `README.md` in the new folder with the before → after of § 2 (weights and times;
`patrimonio` is the control: its Auth must not move by more than ±10%). `mobile:census` + `mobile:budget` green
(no first screen changes). B. `npx playwright test e2e/shell.boot e2e/overview e2e/panoramica.snapshot e2e/freshness
e2e/theme.costume e2e/theme.egeo e2e/theme.orbita`, headless, in the app's Terminal panel. C. A throwaway
Playwright script on the emulator, the dev server of this check started with
`NEXT_PUBLIC_REGISTRATIONS_ENABLED=true` and `NEXT_PUBLIC_REGISTRATION_WHITELIST_ENABLED=false` on its command
line (through `cross-env`, for that process only; no `.env*` file is read or edited): (1) sign up a new invented user at `/register` → through the Admin SDK,
`users/{uid}` exists with `email`, `displayName`, `createdAt` and `assetAllocationTargets/{uid}` holds the
default targets; (2) open `/login` with the network panel recorded and sign in as the fixture user: until the press on
«Accedi» there is no request to `:8080` and no loaded script whose body carries the Firestore SDK (a string only
the SDK holds, such as `google.firestore.v1`); after the press the Firestore chunk, the theme read and the
shared-accounts read arrive only once Auth has resolved, and the page ends on `/dashboard`; (3) on Panoramica: «Crea snapshot» ends with
its success toast and the Hall of Fame document is rewritten; (4) a second invented user granted access to the
first (planted through the Admin SDK as SETUP.md → Step 5b describes): the account switcher lists the shared
account after sign-in, and a reload keeps the selection; (5) Impostazioni: choosing a theme writes
`userPreferences/{uid}.colorTheme`, and a fresh browser context signed in as the same user ends on that theme.
D. Nothing to detect (no visual change). E. Nothing new for the keyboard. F. The owner, on the emulator: sign
in, change theme, «Crea snapshot». Google sign-in cannot run on the emulator, and the preview holds the demo
account only: its proof, the refusal of an address that is not allowed included, is the production check of
§ 8. G. Throwaway scripts, users, grants and screenshots deleted; emulators
and servers stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. After the deploy the owner signs in once on production (email and Google),
changes theme once, and tries a Google sign-in with an address that is not allowed: it ends on the same refusal
message as before the deploy. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/velocita.md` — the paragraph «Misurati il 2026-12-05» (written by ESP-22) says the Firestore module
  is now off the root, with the before → after of § 2 and the folder of the new measure; a row on top of the table of «## Le sessioni della velocità (2026-12)», the section after § Registro dei tetti
  alzati that ESP-22 created on 2026-12-09 with the photograph's row — columns `Data | Sessione | Superficie e
  profilo | Prima → dopo (mediana di 3) | Cartella della misura`: the routes and the times of § 2, the folder of
  the measure; the later speed specs add their row on top.
- `doc/guide/e2e-suite.md` (141) — the project a page reads is picked in `lib/firebase/auth.ts`, not in
  `config.ts`; the two modules, who imports which, the two emulator flags.
- `doc/guide/temi.md` (192, 332) — the theme sync loads `userPreferencesService` on demand; the tests' three
  mocks are unchanged.
- AGENTS.md § Dynamic Imports and Module Hygiene — one rule: «`firebase/firestore` never on the static graph of the root layout,
  the public pages or Panoramica: `lib/firebase/auth.ts` for Auth, a module-level `import()` loader for a service the root needs
  (`__tests__/firestoreOffTheRoot.test.ts`); a test mocks `@/lib/firebase/config`, never
  `@/lib/firebase/auth` (`__tests__/firebaseAuthSetup.ts`)».
- `doc/guide/e2e-emulatori.md` — the two flags, where the «Connected to LOCAL emulators» line now comes from.
- `doc/guide/panoramica.md` § Per-page blind spots — «the account switcher and the theme saved on another
  device arrive a moment after the figures on Panoramica (the Firestore chunk loads after Auth)».
- `doc/guide/account-condiviso-demo.md` — the discovery is loaded on demand.
- CLAUDE.md — «Latest» replaced; Known Issues unchanged. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 23 to `implemented`, with the measured after.

## 10. Declared out of scope

- `framer-motion` and `firebase/auth` on the public pages → ESP-24.
- Firestore loaded on demand on the other dashboard pages → measured, discarded (index § «misurate, scartate»:
  30 of 53 services import it statically and every page but Panoramica reads through them).
- The other 71 importers of `chartService.formatPercentage` → not planned.
- The session cookie → ESP-35.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-23-velocita-firestore-fuori-dalla-radice.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/velocita.md (per intero), doc/guide/account-condiviso-demo.md, doc/guide/temi.md
  (la sincronizzazione del tema), doc/guide/panoramica.md, doc/guide/e2e-emulatori.md e il README di
  perf/misure/2026-12-05-a17ae44d/ PRIMA di scrivere codice in quei domini
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì. Mai modificare un file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-22 sia implementata e ritirata (la sua riga non è più nell'indice § 6 e il ritiro è nel
git log di develop) e che
`npm run perf:budget -- --dist=.next-perf` sia verde su develop dopo un `npm run perf:build` (è il tuo
«prima»: tieni l'output). Due: la misura occupa la macchina — dimmi quando stai per lanciarla, niente
altro in esecuzione, le porte libere, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, nell'ordine del § 4.8: i due moduli e il file di setup dei test
(tutta la suite Vitest verde prima di proseguire), il servizio del record utente e AuthContext, i due
contesti, i sette import di formatPercentage, le due catene di Panoramica, i due import di tipo, U3,
poi la misura del § 7 A, `--write` una volta sola alla fine, i documenti del § 9 e la riga 23 di
doc/esperienza/README.md § 6 a `implemented` con il dopo misurato. OGNI test nuovo del § 6 va visto
rosso con la sua mutazione prima di tenerlo. Il codice del § 4 è già scritto nella spec: copialo. Gli
utenti del collaudo sono inventati, sull'emulatore, mai dal mirror.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un file di test fra i 172 che mockano @/lib/firebase/config va cambiato,
o un test oltre a emulatorProject, compositionBar e useSnapshots; U3 trova una catena che il § 1 non nomina; /login,
/register o la landing perdono meno di 140 KB gz, o Panoramica meno di 120; una route di
/dashboard/* sale sopra il suo tetto; l'Auth di Patrimonio (il controllo) si muove di più del 10%;
la registrazione sull'emulatore lascia un utente senza users/{uid} o senza i target di default; il
selettore dell'account condiviso non compare; serve un upgrade di dipendenza.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Chiusa la fase F e con il commit in develop, ricordami la PR develop → main (regola dell'indice § 8) e il
controllo del § 8 in produzione.

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — performance and a shared contract (the Firebase module every service
and 172 tests lean on), sign-up and Google registration moved behind `import()`. Estimated size: L (2 new
modules, 1 new service, 16 files of code and `vitest.config.ts` changed, 3 tests new or extended, one measure chain, 6 guides).

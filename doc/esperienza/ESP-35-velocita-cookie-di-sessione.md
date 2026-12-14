# ESP-35 — The server knows who is signed in: a session cookie beside the Bearer token, that no API route accepts

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-22 (the budgets green again). It is the
> precondition of ESP-36 and changes nothing a user sees. Written on 2026-12-05; every `file:line` is cited
> @ a17ae44d. Owner's point 2 (Velocità), move 2; **decision 64** («A, poi B additivo»: the Bearer token stays
> the identity of every route, the cookie is added beside it).

## 1. The problem today (evidence on the code)

- **The server learns who the user is only from a request the JavaScript makes**: the ID token in an
  `Authorization` header (`lib/utils/authFetch.ts:19-21`), verified by `requireFirebaseAuth`
  (`lib/server/apiAuth.ts:26-47`). The SDK keeps its session in IndexedDB (`e2e/auth.setup.ts:37-40`); the
  document request carries nothing, so the HTML of a dashboard page can only be the shell and the wait «Verifica
  dell'accesso» (`app/dashboard/layout.tsx:107`, the fallback `ProtectedRoute` renders).
- **On a mid-range phone that wait is the code**: Auth resolves 4.6–6.0 s after navigation on `4g-lento`, and
  Panoramica's figure — whose answer the server already holds, 9.5–19.9 ms of server time — arrives at 5262 ms.
- **There is no cookie, no `next/headers`, no `proxy.ts` in the repo.** `firebase-admin` 14 already has
  `createSessionCookie` and `verifySessionCookie`; the Auth emulator mints them
  (`node_modules/firebase-tools/lib/emulator/auth/operations.js:525`).

## 2. Goal and acceptance criteria

1. After a sign-in — and at every later opening of the app — the browser holds `__Host-nwt-session`: HttpOnly,
   Secure, SameSite=Lax, Path=/, no Domain; 14 days for an account, 1 hour for the demo. Proof: U2, X1.
2. The cookie is minted only from a valid, non-revoked ID token posted from the app's own origin. Proof: U2.
3. It is renewed when less than half of its life is left, replaced when it names another uid, and removed when
   the SDK's user goes away (the sign-out button, a session that ends by itself, another tab) and by a
   document that opens signed out (a removal that failed offline is retried there). Proof: U1, U4, U7, X1.
4. **No API route accepts it**: a request with the cookie and no Bearer token is a 401 on every private route.
   Proof: U3.
5. Nothing is added to a page's first load beyond 0.3 KB gz; no page waits for the cookie. Proof: U6, phase A.
6. `NEXT_PUBLIC_SERVER_SESSION=false` at build switches the mint off; the removal stays. Proof: U4.
7. On a Vercel deploy the cookie verifies with the real signature. Proof: phase F.
8. This spec moves no first figure by itself: it is ESP-36's precondition (index § 5), and the threshold of the
   index § 8, rule 15, is read on ESP-36's after, measured there with `misura.mjs` (C27); here the bound is
   criterion 5's weight only.

## 3. Decisions

**Owner's.** 64.

**Adopted, reversible.**
(a) The cookie is identity for a server PAGE (ESP-36), never authority for a route: writes and reads through
`/api/*` keep the Bearer token, so no request the browser sends by itself can change or read anything through
them (no CSRF surface is opened).
(b) No `proxy.ts`: a signed-out visitor is still sent to `/login` by the page (measured gain of a server
redirect ≈ 1–2.3 s on a path the owner never takes; a proxy in front of every navigation is its cost).
(c) The server is the only place that knows the cookie's state: the browser asks `GET /api/auth/session` once
per document, when idle. No companion cookie, nothing in `localStorage`.
(d) No «recent sign-in» test at the mint: the SDK's own session, which never expires, is the long-lived
credential already; the cookie adds the reading of one page's figures.
(e) The revocation is checked at the mint and at the status read, not at a page render.
(f) A build flag as the rollback, like the persisted cache's. It switches the mint off, never the removal: a
cookie minted before the rollback still leaves at the sign-out.
(g) A document that opens signed out sends one `DELETE` when idle: the browser cannot see an HttpOnly cookie, so
it cannot know whether an earlier removal failed (offline). The cost is one idle request per signed-out
document, answered with no Admin call.
(h) The cookie's `name` claim is the one of the mint: a registration mints before `updateProfile` (`null`), a
renamed user reads the old name until the renewal. Nothing is done about it here; it is a blind spot of
doc/guide/server.md, and the page that greets by name (ESP-36) repaints with the SDK's name once Auth resolves.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/utils/serverSession.ts` (new, pure — imported by both sides)

```ts
/** The session cookie. `__Host-`: Secure, Path=/, no Domain — the browser refuses it otherwise. */
export const SESSION_COOKIE_NAME = '__Host-nwt-session';
/** Firebase's ceiling for a session cookie is two weeks. */
export const SESSION_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;
/** The demo is one account for every visitor: an hour, never revoked. */
export const DEMO_SESSION_LIFETIME_MS = 60 * 60 * 1000;

export function sessionLifetimeMs(isDemo: boolean): number {
  return isDemo ? DEMO_SESSION_LIFETIME_MS : SESSION_LIFETIME_MS;
}

/** What `GET /api/auth/session` answers about the cookie the browser holds. */
export interface SessionStatus {
  uid: string;
  issuedAt: number;
  expiresAt: number;
}

/** Whether a request that changes the cookie comes from the app's own pages: `Origin`'s host is the `Host`. */
export function isSameOriginRequest(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Mint when there is no cookie, when it names someone else, or when less than half its life is left. */
export function shouldMintSession(current: SessionStatus | null, uid: string, now: number): boolean {
  if (!current || current.uid !== uid) return true;
  return current.expiresAt - now < (current.expiresAt - current.issuedAt) / 2;
}

/** Only the literal `'false'` switches the browser's half off (the rollback of a deploy). */
export function isServerSessionEnabled(flag: string | undefined = process.env.NEXT_PUBLIC_SERVER_SESSION): boolean {
  return flag !== 'false';
}
```

### 4.2 `lib/server/session.ts` (new, `server-only`)

```ts
import 'server-only';
import { adminAuth } from '@/lib/firebase/admin';
import { isDemoUid } from '@/lib/utils/demoAccount';
import { sessionLifetimeMs } from '@/lib/utils/serverSession';

export interface ServerSession {
  uid: string;
  email: string | null;
  name: string | null;
  issuedAt: number;
  expiresAt: number;
  isDemo: boolean;
}

/** Who the cookie names, or `null`: absent, forged, expired — and, with `checkRevoked`, revoked or disabled. */
export async function readServerSession(cookieValue: string | undefined, options: { checkRevoked?: boolean } = {}): Promise<ServerSession | null> {
  if (!cookieValue) return null;
  try {
    const decoded = await adminAuth.verifySessionCookie(cookieValue, options.checkRevoked ?? false);
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
      name: typeof decoded.name === 'string' ? decoded.name : null,
      issuedAt: decoded.iat * 1000,
      expiresAt: decoded.exp * 1000,
      isDemo: isDemoUid(decoded.uid),
    };
  } catch {
    return null;
  }
}

/** A cookie for the bearer of this ID token; throws when the token is invalid, expired or revoked. */
export async function mintServerSession(idToken: string): Promise<{ cookie: string; uid: string; maxAgeSeconds: number }> {
  const decoded = await adminAuth.verifyIdToken(idToken, true);
  const lifetime = sessionLifetimeMs(isDemoUid(decoded.uid));
  const cookie = await adminAuth.createSessionCookie(idToken, { expiresIn: lifetime });
  return { cookie, uid: decoded.uid, maxAgeSeconds: lifetime / 1000 };
}
```

### 4.3 `app/api/auth/session/route.ts` (new)

One `cookieOptions(maxAge)` → `{ name: SESSION_COOKIE_NAME, httpOnly: true, secure: true, sameSite: 'lax', path:
'/', maxAge }`, and every answer carries `Cache-Control: private, no-store`.

- **`POST`** — `isSameOriginRequest(request.headers.get('origin'), request.headers.get('host'))` false → 403
  `{ error: 'Cross-origin request refused' }`; the body is JSON `{ idToken }`, a string of 1–4096 characters,
  else 400; `mintServerSession` throws → 401 `{ error: 'Invalid or expired Firebase ID token' }` (logged as
  `[session] mint refused`); else 200 `{ uid }` with `response.cookies.set({ ...cookieOptions(maxAgeSeconds),
  value: cookie })`.
- **`GET`** — `const value = request.cookies.get(SESSION_COOKIE_NAME)?.value`; none → 200 `{ session: null }`
  with no Admin call; `readServerSession(value, { checkRevoked: true })` → `{ session: { uid, issuedAt,
  expiresAt } }`, or `{ session: null }` with the cookie cleared (`maxAge: 0`, `value: ''`).
- **`DELETE`** — the same origin test (403); 200 `{ ok: true }` with the cookie cleared.

### 4.4 The browser's half — `lib/utils/serverSessionClient.ts` (new), `contexts/AuthContext.tsx`

```ts
import { isServerSessionEnabled, shouldMintSession, type SessionStatus } from '@/lib/utils/serverSession';

const SESSION_URL = '/api/auth/session';

/** Bring the cookie in line with the SDK's user. Never throws: the app runs the same without it. */
export async function syncServerSession(user: { uid: string; getIdToken: () => Promise<string> }, now: () => number = Date.now): Promise<void> {
  if (!isServerSessionEnabled()) return;
  try {
    const status = await fetch(SESSION_URL, { credentials: 'same-origin', cache: 'no-store' });
    const current = status.ok ? ((await status.json()) as { session: SessionStatus | null }).session : null;
    if (!shouldMintSession(current, user.uid, now())) return;
    await fetch(SESSION_URL, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: await user.getIdToken() }),
    });
  } catch (error) {
    console.warn('[session] Could not sync the server session:', error);
  }
}

/** Remove the cookie: no user in this document. Never throws; the flag does not switch it off. */
export async function clearServerSession(): Promise<void> {
  try {
    await fetch(SESSION_URL, { method: 'DELETE', credentials: 'same-origin', keepalive: true });
  } catch (error) {
    console.warn('[session] Could not clear the server session:', error);
  }
}
```

In `AuthProvider` (226–254), three refs — `hadUser`, `clearedAtBoot` (both `useRef(false)`) and `cancelIdle`
(`useRef<(() => void) | null>(null)`, what `whenIdle` returns) — and, in the `onAuthStateChanged` callback:

```ts
if (!firebaseUser) {
  // A sync scheduled for a user who went away never runs.
  cancelIdle.current?.();
  cancelIdle.current = null;
  const clear = () => void import('@/lib/utils/serverSessionClient').then((session) => session.clearServerSession());
  if (hadUser.current) {
    // The user of this document went away — «Esci» here or in another tab, a session ended by itself.
    clear();
  } else if (!clearedAtBoot.current) {
    // A document that opens signed out: a cookie an earlier sign-out could not remove (offline) goes now.
    clearedAtBoot.current = true;
    cancelIdle.current = whenIdle(clear);
  }
  hadUser.current = false;
  setUser(null);
  setLoading(false);
  return;
}
hadUser.current = true;
// …setUser, setLoading as today…
cancelIdle.current?.();
cancelIdle.current = whenIdle(() => void import('@/lib/utils/serverSessionClient').then((session) => session.syncServerSession(firebaseUser)));
```

The effect's cleanup calls `cancelIdle.current?.()` before `unsubscribe()`.

`whenIdle(run): () => void` (the returned function cancels) is the scheduling of `usePreloadWhenIdle` (`components/ui/lazy-component.tsx:91-97`:
`requestIdleCallback` with `timeout: 4000`, else `setTimeout` 1500) moved to `lib/utils/whenIdle.ts` and used by
both. `serverSessionClient.ts` is reached only through `import()`: it is not in any first load (U6). `signOut` (360–362) is
untouched — the transition clears, wherever the sign-out came from (the path at 164 too).

### 4.5 Configuration

`.env.local.example`: `# NEXT_PUBLIC_SERVER_SESSION=false  — switch the session cookie's browser half off`.
SETUP.md → Step 3: the same commented line in the env block, after `# NEXT_PUBLIC_PERSIST_QUERIES=false` (190),
and a bullet beside 205: «- `NEXT_PUBLIC_SERVER_SESSION` (optional): `false` switches the session cookie's
browser half off. Build-time.»

## 5. Constraints and traps

- **The cookie authorises nothing through `/api/*`.** `requireFirebaseAuth` is not touched; U3 pins it. A
  route that one day reads the cookie owes the origin test, the revocation check and a test of its own — it is
  written as a rule in AGENTS.md › Server Layer and API Authorization (§ 9 of this spec).
- **A GET that writes**: `GET /api/dashboard/overview` persists its summary; it stays Bearer-only like every
  other.
- **`__Host-` on `http://localhost`**: Chromium stores a Secure cookie from localhost; the Playwright servers
  (:3100–3103) and `perf:serve` are that. A browser that refuses it (Safari on a LAN address) has no cookie and
  the app as it is today. The cookie is host-only and ports do not scope cookies: the four workers share it,
  minted by one Auth emulator.
- **The emulators do not check the signature** and always run the revocation lookup
  (`node_modules/firebase-admin/lib/auth/base-auth.js:583-588`): the real key path is proven on a deploy
  (criterion 7), the same blind spot doc/guide/server.md records for ID tokens.
- **`jwks-rsa` stays pinned** (`package.json` `overrides`, `__tests__/vercelConfig.test.ts`): the session
  verifier does not use it, the module that loads it does.
- **The demo is never revoked** (it would sign every visitor out): its control is the hour.
- **The session route stays open to the demo.** The demo's read-only guard (since 2026-12-07) is NOT a rule in
  `requireFirebaseAuth`: it is an explicit `assertNotDemo(decodedToken, ownerUserId?)` call
  (`lib/server/apiAuth.ts:126-130`) in each mutating or model-call handler, and `__tests__/demoGuard.test.ts`
  fails on any `POST`/`PUT`/`PATCH`/`DELETE` of `app/api` that neither calls it nor is listed in its
  `DEMO_OPEN`. The demo must mint and clear its cookie like any account, so `auth/session#POST` and
  `auth/session#DELETE` join `DEMO_OPEN` in this spec's commit, each with its reason (the visitor's own session
  cookie: none of the account's data changes).
- **A parked Playwright session may predate the mint** (the setups save the state right after the sidebar
  appears): a spec that needs the cookie polls `context.cookies()`.
- **No owner data in fixtures. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/serverSession.test.ts` (new) | `isSameOriginRequest`: same host yes, another host, a missing `Origin`, a malformed one no, the port counts; `shouldMintSession`: no cookie, another uid with 10 days left of 14 yes, 6 days left of 14 yes, 8 days left no, 20 minutes left of the demo's hour yes, 40 minutes left of the demo's hour no; the two lifetimes; the flag off only on `'false'` | compare `hostname` in place of `host`; halve on `SESSION_LIFETIME_MS` instead of the cookie's own life |
| U2 | `__tests__/sessionRoute.test.ts` (new; `vi.mock('server-only', () => ({}))`, `@/lib/firebase/admin` mocked as in `apiAuthRoutes.test.ts:67-69`, `vi.stubEnv('NEXT_PUBLIC_DEMO_USER_ID', 'demo-user')`, every request with `host: localhost:3100` and the matching `origin`) | POST: no `Origin` → 403 with no Admin call; a foreign `Origin` → 403; no token → 400; `verifyIdToken` called with `(token, true)`, rejecting → 401 and no cookie; ok → 200, `Set-Cookie` with `__Host-nwt-session`, `HttpOnly`, `Secure`, `SameSite=lax`, `Path=/`, `Max-Age=1209600`, no `Domain`; the demo uid → `Max-Age=3600` and `expiresIn` 3 600 000. GET: no cookie → `{ session: null }` and no Admin call; valid → the uid, `verifySessionCookie` called with `(value, true)`; rejected → `null` and `Max-Age=0`. DELETE: foreign → 403; ok → `Max-Age=0`. Every answer `private, no-store` | drop the origin test; pass `false` to `verifyIdToken`; drop `httpOnly` |
| U3 | `__tests__/apiAuthRoutes.test.ts` (case added; `verifySessionCookie: verifySessionCookieMock` added to the hoisted `adminAuth` mock) | the pair on `GET /api/dashboard/overview?userId=user-1`: with a valid Bearer token → 200 (the positive control); with a `cookie: __Host-nwt-session=…` header and no `Authorization` → 401, `verifySessionCookieMock` never called | read the cookie in `requireFirebaseAuth` |
| U4 | `__tests__/serverSessionClient.test.ts` (new, `fetch` stubbed) | no session → one GET then one POST with the token; the same uid with 10 days left → the GET only; another uid with 10 days left → one GET then one POST; the flag `'false'` → `syncServerSession` sends no request, `clearServerSession` still sends its DELETE; a `fetch` that rejects → resolves, warns; `clearServerSession` → one DELETE | drop the uid comparison; put the flag test back in `clearServerSession` |
| U5 | `__tests__/whenIdle.test.tsx` (new, `dom`: the extension picks the jsdom project) | with `requestIdleCallback` the task runs from it, with `timeout: 4000`; without, after 1500 ms and not before; the returned function cancels it | run the task at once |
| U6 | `__tests__/firestoreOffTheRoot.test.ts` (case added, the walker of `__tests__/staticImportGraph.ts`) | `staticRouteTo('lib/utils/serverSessionClient.ts', 'app/layout.tsx')` is `null` (index § 7, C28) | import `syncServerSession` statically in `AuthContext` |
| U7 | `__tests__/authSessionSync.test.tsx` (new, `dom`; `firebase/auth` mocked so the test holds the `onAuthStateChanged` callback, `@/lib/firebase/config` and `@/lib/utils/serverSessionClient` mocked, fake timers, `requestIdleCallback` absent) | a user, then no user within 1500 ms → `syncServerSession` never called, `clearServerSession` once; a provider whose first callback has no user → `clearServerSession` once after 1500 ms, not before, and not again at a second empty callback; a user after 1500 ms → `syncServerSession` once with that user | drop `cancelIdle.current?.()` from the empty branch; drop the `clearedAtBoot` branch |
| X1 | `e2e/auth.session.spec.ts` (new; `test.use({ storageState: { cookies: [], origins: [] } })`, the base fixture user of `e2e/auth.setup.ts`) | a cookie `__Host-nwt-session` planted with `context.addCookies` is gone after `/login` is opened signed out; after the sign-in through the form, `context.cookies()` comes to hold `__Host-nwt-session` (`httpOnly`, `secure`, `sameSite: 'Lax'`); `document.cookie` does not show it; `GET /api/auth/session` names the uid; a POST with `Origin: https://example.org` → 403; «Esci» → the cookie is gone and `/dashboard` lands on `#email` | answer `DELETE` without clearing the cookie (the planted one and the one after «Esci» both stay) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf` — every route within 0.3 KB gz of its figure
on `develop`; a route that sat within those tenths of its ceiling follows doc/guide/velocita.md § Il ratchet e
il tetto alzato (up to 1 KB gz the ceiling rises with its `raisedBy` and the register's row, beyond that the
session stops); `mobile:census` + `mobile:budget` green. B. `npx playwright test e2e/auth
e2e/shell.boot e2e/freshness`, headless, in the app's Terminal panel. C. A throwaway Playwright script on the
production build: the cookie's attributes as the browser stored them; in the SAME context (two
contexts do not share a cookie jar), «Esci», then a sign-in as another fixture user → the cookie names the
second uid; a build with `NEXT_PUBLIC_DEMO_USER_ID` set to a fixture uid → that user's cookie expires in an
hour; with `NEXT_PUBLIC_SERVER_SESSION=false` built, no `GET` and no `POST` to `/api/auth/session` (the `DELETE` of a signed-out document stays). D. Nothing visual. E.
Nothing to operate. F. **On the Vercel preview of the branch, the demo account** (the preview holds no other;
no model is involved): the owner opens the preview, «Prova la demo», and in the browser's tools reads the
cookie and `GET /api/auth/session` → the demo's uid: the real signature path. G. Throwaway scripts deleted;
processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no new environment variable required. PR `develop` → `main`; after the
deploy the owner opens the app on his phone and on his computer: each device mints its cookie at the first
opening, with no sign-in asked. The rollback is `NEXT_PUBLIC_SERVER_SESSION=false` and a redeploy.

## 9. Documentation

- `doc/guide/server.md` § Server Layer and API Authorization — the session cookie: what mints it, what it is
  for, what it never authorises; the emulators' blind spot; § Per-page blind spots: the `name` claim is the one
  of the mint, «sign out everywhere» does not exist (a cookie lives until its expiry on a device that never
  opens the app again), the Content-Security-Policy is Report-Only (`next.config.ts`).
- AGENTS.md › Server Layer and API Authorization (295) — «A route handler authenticates with the Bearer token, never with the session
  cookie» and the three duties of a route that one day would.
- `doc/guide/account-condiviso-demo.md` — the demo's hour. `doc/guide/e2e-playwright.md` — the cookie in a
  parked session, shared by the workers. `doc/guide/shell.md` — `whenIdle`.
- SETUP.md, `.env.local.example`, README.md (the env table, a row after `NEXT_PUBLIC_PERSIST_QUERIES`) — the
  flag. CLAUDE.md — «Latest» replaced. DESIGN.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 35 to `implemented`.

## 10. Declared out of scope

- Any page rendered with the user's figures (ESP-36).
- A `proxy.ts`, a server redirect of a signed-out visitor («misurata, scartata»: index § 11, and § 3 (b)).
- Cookie authentication for any API route (never: decision 64); «sign out everywhere» and enforcing the
  Content-Security-Policy (today Report-Only, `next.config.ts`) → `doc/guide/server.md` § Per-page blind spots.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-35-velocita-cookie-di-sessione.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/server.md (per intero, § Server Layer and API Authorization due volte),
  doc/guide/account-condiviso-demo.md, doc/guide/shell.md, doc/guide/e2e-playwright.md,
  doc/guide/e2e-emulatori.md e doc/guide/velocita.md PRIMA di scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-22 sia implementata e ritirata (la sua riga non è più
nell'indice § 6 e il ritiro è nel git log di develop); poi
`npm run perf:build` e `npm run perf:budget -- --dist=.next-perf` su develop: è il tuo «prima»,
tieni l'output. Due: questa spec aggiunge una credenziale: rileggi il § 5 e il criterio 4 (nessuna
route accetta il cookie) prima di toccare lib/server.

Implementa la spec così com'è scritta, nell'ordine: il modulo puro con U1 (§ 4.1), il modulo server
e la route con U2 e U3 (§§ 4.2, 4.3), `whenIdle` con U5 e la metà del browser con U4, U6 e U7 (§ 4.4), la
configurazione (§ 4.5), X1; poi `perf:budget`, i documenti del § 9 (la regola in AGENTS.md) e la
riga 35 di doc/esperienza/README.md § 6 a `implemented`. OGNI test nuovo del § 6 va visto rosso con
la sua mutazione prima di tenerlo. Il codice del § 4 è già scritto nella spec: copialo. La fase F la
faccio io sull'anteprima di Vercel con l'account demo: dimmi «pronto» e che cosa devo leggere negli
strumenti del browser.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: Chromium non conserva il cookie su http://localhost; l'emulatore di Auth
rifiuta `createSessionCookie`; una route di /api risponde 200 con il solo cookie; il peso di una
pagina si muove di più di 0,3 KB gz, o un tetto dovrebbe salire di più di 1 KB gz; per far passare un test serve leggere il cookie in
`requireFirebaseAuth`; il mint fallisce sull'anteprima con un errore di permessi; una spec di
e2e/auth o e2e/shell.boot diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Chiusa la fase F e con il commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi B–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — a new credential beside the Bearer token: the security
boundary is the spec.
Estimated size: M (≈ 7 files of code, 7 Vitest files, 1 E2E spec, 6 guides).

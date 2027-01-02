# Server layer — API routes, Admin SDK and Vercel functions

> **When to open this guide** — anyone touching an `app/api/**/route.ts`, `lib/server/*` (the `server-only` modules, `lib/server/validation.ts`, `lib/server/serverTiming.ts`), `lib/firebase/admin.ts`, the cron routes (`app/api/cron/*/route.ts`, `CRON_SECRET`) or `vercel.json` — or anyone taking a server dependency. `AGENTS.md` keeps the stub in § Server Layer and API Authorization; here is the full rule. The environment and the deploy are `SETUP.md`'s.

## Files

- **Server layer**: `app/api/**/route.ts` (the cron routes `app/api/cron/{monthly-snapshot,daily-dividend-processing,periodic-emails,spending-review,month-notes}/route.ts`, `/api/portfolio/snapshot`, `/api/month-notes/[period]`), `lib/server/*` (server-only: `apiAuth.ts` with `assertCanAccessAccount`, `validation.ts` with the reusable schemas, `isoDateSchema` and `parseOr400`, `serverTiming.ts` with `startTiming()` and `ServerTimingRecorder`), `lib/firebase/admin.ts` (the Admin SDK), `vercel.json`, `package.json` (`overrides`, `engines.node`); **the session cookie** (§ below): `lib/utils/serverSession.ts` (the rules, both sides), `lib/server/session.ts`, `app/api/auth/session/route.ts`, `lib/utils/serverSessionClient.ts`, `contexts/AuthContext.tsx`, with `__tests__/{serverSession,sessionRoute,serverSessionClient}.test.ts`, `__tests__/authSessionSync.test.tsx`, `e2e/auth.session.spec.ts`; tests `__tests__/vercelConfig.test.ts`, `__tests__/serverCashSettlement.test.ts`, `__tests__/serverValidation.test.ts`, `__tests__/serverTiming.test.ts`, `__tests__/apiAuthRoutes.test.ts` and the route tests (`__tests__/{performanceYieldsRoute,dividendStatsRoute,instrumentProfilesRoute}.test.ts`), plus the throwaway emulator exercises `scripts/*.tmp.mts` of doc/guide/e2e-emulatori.md

## Server Layer and API Authorization
- **A route that writes, or calls the model, refuses the demo with `assertNotDemo(decodedToken, ownerUserId?)`**
  (2026-12-07), on the line after its access check — never inside `assertCanAccessAccount`, whose body the read routes
  share: the demo READS like any account. 403 `{ error: 'Non disponibile in demo' }`. `__tests__/demoGuard.test.ts` lists
  every exported `POST`/`PUT`/`PATCH`/`DELETE` of `app/api` and fails on one that neither calls it nor is named in
  `DEMO_OPEN` with its reason; a route mock of `@/lib/server/apiAuth` must export `assertNotDemo` too. A branch
  authenticated by `CRON_SECRET` has no token and no guard (`/api/portfolio/snapshot`). The whole rule:
  doc/guide/account-condiviso-demo.md § Demo Mode.
- Route = auth → validate → fetch → ownership check → delegate → return; no Firestore queries or business logic in the
  handler body. Firestore rules do not protect Admin SDK calls, so enforce record-level ownership after loading the doc.
- **`canAccessAccount(uid, ownerUserId)` is the one test of who may see an account** (2026-12-30): `assertCanAccessAccount` throws on its
  no, a page that carries the account's figures renders without them.
- **Owner-scoped routes authorize with `assertCanAccessAccount(decodedToken, ownerUserId)`**, never a fallback to
  `decodedToken.uid`; viewer-scoped routes (sharing management) just read the token uid.
- **`PATCH`/`DELETE`/`POST /api/month-notes/[period]`** (2026-12-21) edit, remove and restore a month's note for an account: the
  body through its zod schema, then `assertCanAccessAccount`, then `assertNotDemo` in each handler; 403 with the AI switched
  off (doc/guide/nota-ai.md § Leggere e cambiare una nota).
- Server-owned materialized docs are mutated only via a private authenticated route; cron routes use `CRON_SECRET`, and
  `/api/portfolio/snapshot` must keep accepting `cronSecret`.
- **Five crons** (`vercel.json`, held by `__tests__/vercelConfig.test.ts`): `/api/cron/monthly-snapshot` and
  `/api/cron/daily-dividend-processing` at `0 18 * * *` UTC, `/api/cron/periodic-emails` at `0 19 * * *` (2026-11-28,
  an hour later, the same Italian day; doc/guide/email-pdf.md), `/api/cron/spending-review` at `0 20 * * *`
  (2026-11-29, one cron per email family in its own hour), `/api/cron/month-notes` at `0 21 * * *` (2026-12-20, the AI's
  note on a month's jolts, no email: doc/guide/nota-ai.md). All but the dividends' routes declare
  `export const maxDuration = 300;`, read from their SOURCE by the test (importing a cron route drags its whole module
  graph); so do the four routes whose model call, on a request of the user's, can take minutes (2026-12-22, the same test). The snapshot cron sends no email since that day. **A new cron is written in four places** (2026-11-29):
  `vercel.json` with its test, README.md § Deployment, SETUP.md § Step 5 (the JSON and its list) and DOCKER.md § Cron
  Jobs (the three options) — no gate reads the last two, and both fell behind twice (2026-11-28, 2026-11-29).
- **Validation**: `lib/server/validation.ts` owns the reusable schemas and `parseOr400` — never cast with `as { … }`
  first, coerce dates with `z.coerce.date()` (behind a string when they come from a request, below), and validate
  **Firestore-originated** inputs at the service entry point too.
  **A date in a request is a STRING first** (2026-10-04, `isoDateSchema` = `z.string().min(1).pipe(z.coerce.date())`):
  alone, `z.coerce.date()` turns `null` into 1970-01-01 and a number into a timestamp, so a missing date answers 200 on
  an epoch instead of 400 — every request date in the file goes through it (yields, dividends, transactions), pinned by
  the «a null date» case of `__tests__/performanceYieldsRoute.test.ts` and the date cases of `serverValidation.test.ts`.
  Tests that touch a `server-only` module need `vi.mock('server-only', () => ({}))`.
  A whole-module `vi.mock` factory hides every export it does not list: once the code under test imports one more
  (2026-11-07, `formatCashflowBlockSection` in `__tests__/allocationAdviceRun.test.ts`), make it partial with
  `importOriginal`, or ten unrelated cases fail on an undefined function.
- **A tool input is the model's output, i.e. untrusted** (2026-11-26, the Assistente's tools,
  doc/guide/assistente-strumenti.md): every input goes through its zod schema, a name is only ever compared, never a
  path or a query, and the account is the route's checked `body.userId`, never an input. The tool loop's deadline
  (200 s from the first request) sits under the stream route's `maxDuration = 300`: one model request can take
  minutes, the round cap alone does not bound the time.
- **A route's latency is a `Server-Timing` header** (`lib/server/serverTiming.ts`; seven routes: overview, the first screens of Storico
  and Analisi (`GET /api/{history,analisi}/summary`, 2026-12-29),
  yields, dividend stats, instrument profiles, assistant threads): `startTiming()` at the handler's top, `mark('auth')`
  after `assertCanAccessAccount`, `mark('db')` after ONE round of reads, `mark('compute')` before the response; a service
  with stages of its own takes the recorder (`timing?: ServerTimingRecorder`) instead of returning times, and a count
  the header carries travels BESIDE the body, never inside it (`resolveInstrumentProfiles` → `{ response, counts }`).
  The route tests read the header's stage names (`__tests__/{dividendStatsRoute,instrumentProfilesRoute}.test.ts`).
- **The trade routes' answers beyond validation** (2026-11-12, doc/guide/registro-operazioni.md § Concurrency): an edit
  and a delete carry `expectedUpdatedAt` (PUT body / DELETE query, ISO, through `tradeVersionSchema`; malformed → 400),
  the version the form or the button was drawn from; a trade changed since is 409, one deleted since 404; a trade on an
  asset that is no longer a ledger type, or settled on an account that is no longer a cash account, at commit is 422.
- **The dividend routes' 422** (2026-11-25, doc/guide/cashflow-dividendi.md § A dividend of a foreign issuer): `POST
  /api/dividends` and `PUT /api/dividends/[dividendId]` answer 422 `{ error }` with the sentence of
  `describeDividendFxRefusal` — a «Netto accreditato in euro» more than 25% away from the payment day's ECB rate, or
  a credit on a net of zero — the `TradeFxError` the service rethrows out of its own `catch` (without the rethrow it
  was a generic 500). The POST refuses with 400 a currency the instrument does not admit (`isCurrencyAllowed`); the
  PUT does not check it. The PUT takes `null` for `foreignTaxAmount` and `settledNetEur` (removes them).
- **`GET /api/fx/rate?currency=USD&date=YYYY-MM-DD` reads no account** (2026-11-23, `app/api/fx/rate/route.ts`): signed in
  only (`requireFirebaseAuth`, no `assertCanAccessAccount` — the demo and a co-owner read it like anyone), the query
  parsed by `fxRateQuerySchema` (`isoDateSchema` stays private to `validation.ts`), the answer `{ rate, isLatest }` from
  `resolveEcbRateToEur` — the rate the trade's save will use — and 503 when no rate can be read. The trade form's
  preview (`useFxRate`) is its only reader; pinned by `__tests__/fxRateRoute.test.ts`.
- **`requireFirebaseAuth` asks for a REGISTERED user** (2026-12-25): the custom claim `registered`, written by
  `lib/server/registration.ts`; without it 403. A route test mocks `verifyIdToken` with `{ uid, registered: true }`. The why:
  accesso-registrazione.md.
- **`REGISTRATION_WHITELIST` has no `NEXT_PUBLIC_` prefix**, and `lib/constants/appConfig.ts` must stay client-safe.
- **A Vercel Function never `require()`s an ESM-only package — whatever the Node version** (2026-10-08): Vercel starts
  Node with `--no-experimental-require-module`, so `firebase-admin@14 → jwks-rsa@4 → jose@6` (pure ESM, loaded by
  `require` in `jwks-rsa/src/utils.js`) answered 500 on every Admin route — `ERR_REQUIRE_ESM` in the runtime log of the
  develop deploy of PR #436, on 22.x AND on 24.x — while the same production build on the dev machine (Node 24, standalone,
  real credentials) answers 401 to a forged token. The cure is `package.json` `overrides` → `jwks-rsa ^3.2.2` (jose 4,
  CommonJS; firebase-admin calls only `jwks({ jwksUri, cache })` and `getSigningKeys()`, identical in 3.x), held by
  `__tests__/vercelConfig.test.ts` with `engines.node` `"24.x"` (local and Lambda on the same major). Before taking
  any server dependency whose chain reaches an ESM-only package, grep its `require(` calls; the emulators cannot see
  this (`verifyIdToken` skips the signature there) and only a real token on a deploy proves it. The same bump pins
  the CLIENT `firebase` to ≥ 12.19 (one `@firebase/app`, CLAUDE.md § Known Issues).
- **A build uses no Turbopack cache of a build before it** (2027-01-02, `turbopackFileSystemCacheForBuild: false` in `next.config.ts`, held by
  `__tests__/vercelConfig.test.ts`): the production deploy of PR #815 served the new JavaScript with the stylesheet of the day before, rule for rule —
  Orbita's bar was in the page and invisible. Vercel restores `.next/cache` between builds, the one way known for yesterday's file to enter (its build log was
  not read), and this cache had already handed this machine an old stylesheet twice (2026-12-07 and 2026-12-31, doc/guide/e2e-suite.md § The suite's speed). It is not
  every time: the same two builds in sequence came out right here that day, and the E2E build drops the cache before it starts, so no gate saw it. The first
  deploy with the cache off (PR #816) served the right stylesheet. A build takes some 15 seconds more (on this machine). After a deploy that changes
  `app/globals.css`, look for a new class in the CSS the site serves, not only for the page that answers.
- **A `server-only` module is not protected by `tsc`**: importing `lib/services/dividendService.ts` (Admin SDK) from a
  client page type-checks and dies in the browser as a Next build error («You're importing a module that depends on
  "server-only"») — the browser is the check (2026-09-06). A client page reads such a registry through a client
  reader: `lib/services/dividendReceiptsService.ts` is the worked example.
- **`lib/firebase/admin.ts` can open a SECOND Admin app, on the emulators only** (2026-11-26): the whole E2E run gives
  each Playwright worker a Firestore project, so `adminDb` is `getFirestore` of an app named `e2e-worker-firestore` on
  `E2E_FIRESTORE_PROJECT` while `adminAuth` stays on the default app (the tokens keep the base project's audience).
  The variable is read only under `FIRESTORE_EMULATOR_HOST` (`adminFirestoreProjectOverride`,
  `lib/firebase/emulatorProject.ts`): with real credentials it is inert, and `__tests__/emulatorProject.test.ts`
  holds it — as it holds the browser's half, the project read from the page's port only with
  `NEXT_PUBLIC_USE_FIREBASE_EMULATOR` on (doc/guide/e2e-suite.md § The suite's speed).

## The session cookie

Since 2026-12-30 the browser of a signed-in user holds `__Host-nwt-session`, a Firebase session cookie: it tells a server
PAGE who is signed in, which the document request could not say before. One page reads it, the
Panoramica (`lib/server/panoramicaSeed.ts`; doc/guide/panoramica.md § The figures in the HTML).

- **It is never the identity of an `/api/*` route.** Those take the Bearer token alone, so no request the browser sends by
  itself can read or change anything through them. Held by `apiAuthRoutes.test.ts` (the cookie alone is a 401) and by the
  scan of `sessionRoute.test.ts`: under `app/api` and `lib` only `/api/auth/session`, `lib/server/session.ts` and `lib/server/panoramicaSeed.ts` read a cookie,
  and no other route reaches them. The next reader is added there by name.
  A route that one day took it would owe the origin test, the revocation check and a test of its own.
- **`/api/auth/session`**: `POST { idToken }` mints it, from a token that is good, not revoked and of a REGISTERED user;
  `GET` says whose it is and until when, and removes one that is refused; `DELETE` removes it. `POST` and `DELETE` ask that
  `Origin` be the app's own host (403). HttpOnly, Secure, SameSite=Lax, no Domain; every answer `private, no-store`.
- **14 days, an hour for the demo** (`isDemoToken`: the claim or the configured uid): the demo is one account for every
  visitor, and a revocation would sign them all out.
- **The browser asks once per document, when idle** (`whenIdle`, after `admitUser`: never for who is still being
  registered). Mint when there is none, when it names somebody else, or below half of its life. It is removed at once when
  the user goes away, wherever the sign-out came from, and once, when idle, by a document that opens signed out: an HttpOnly
  cookie cannot be seen, so a removal that failed offline can only be repeated.
- **The last call wins** (`serverSessionClient.ts`): a removal aborts a sync on its way and leaves at once; a sync waits for
  a removal. In a plain queue a hanging request held the sign-out back; with no order a mint answered late put the cookie of
  who had left back. When the status names somebody
  else and the mint does not follow, refused or never sent, that cookie is removed; a status that could not be read removes nothing, and the
  next document asks again.
- **`NEXT_PUBLIC_SERVER_SESSION=false`** at build, the rollback of a deploy, stops the sync whole: no status, no mint, and so no removal
  of somebody else's cookie while a user is signed in. The removals at the sign-out and of a document that opens signed out stay. The Panoramica goes back to waiting for Auth.

## Per-page blind spots

- **The session cookie** (2026-12-30):
  - **The emulators do not check its signature nor the service account's permissions**: only a deploy shows
    that Google signs it (seen in production on 2026-12-30, on the demo account). A mint refused for a missing permission answers the same 401 as an expired token: the cause is in the
    function's log, `[session] mint refused`. **They always run the revocation lookup** (`checkRevoked || isEmulator` in firebase-admin): in
    production a page (`readServerSession` with no option, on purpose: no round trip at a render) and `requireFirebaseAuth` do not, so a
    disabled user is refused here and still read there until the cookie or the token expires, or the status `GET` removes the cookie.
  - **When Auth does not answer, `GET` removes a good cookie too** (`[session] cookie not read` in the log); the mint that
    follows puts it back, or the next document's.
  - **It says the name of its mint**: a renamed user reads the old one until the renewal.
  - **«Sign out everywhere» does not exist**: on a device that never opens the app again the cookie lives until its expiry.
    The same for a tab closed right after «Esci», before the removal could leave: the next document that opens signed out removes it.
  - **A document kept open past the cookie's life (14 days, an hour for the demo) does not renew it**: it asks once. The next
    document is requested without a session, and mints it again.
  - **Over plain HTTP outside `localhost` the browser refuses it**, and so does a proxy that rewrites `Host` (the origin test):
    the app works as without it, and asks again at every document.
  - **The Content-Security-Policy is Report-Only** (`next.config.ts`): it stops nothing.

- **The snapshot cron also refreshes the shared rate cache, and it cannot fail it** (2026-12-07): after the
  snapshots, `refreshBtpYieldIfStale` (the ten-year BTP's monthly yield, the ECB Data Portal, no key —
  doc/guide/rendimenti.md § the risk-free rate of a period), in its own `try/catch` with a log line. No cron of its own: the series moves once a month. `GET /api/benchmarks/btp-yield`
  reads `ecb-rate-cache/italy-10y` for any signed-in user and never calls the portal; the collection's rule
  (`read: isAuthenticated(); write: false`) already covered the document.
- **The emails' cron walks the accounts one after the other** (2026-11-28): inside 300 s, for the accounts there are;
  only one account's two comments of 1 January run side by side. Parallel per account is out of scope until the
  accounts outgrow the minutes. The spending review's cron (2026-11-29) does the same: one model request per account,
  one after the other, inside its own 300 s. The month notes' cron (2026-12-20) may make two requests per account: it
  stops claiming after 200 s. It reads `NEXT_PUBLIC_ASSISTANT_AI_ENABLED` on the server, as the yearly email's invite (`readBudgetReviewInviteYear`) and `/api/month-notes/[period]` do, and its POST
  (`npm run month-note`) answers a development server only, 404 elsewhere, before the secret is read.
- **The ESM-only trap and the audit count are in `CLAUDE.md` § Known Issues, the Vercel region in § Data & Integrations**: the functions
  in `fra1` beside Firestore in `eur3` (held by `__tests__/vercelConfig.test.ts`), the `ERR_REQUIRE_ESM` of PR #436
  and its `overrides`, and the `npm audit` count; the advisories and their decisions are in `doc/guide/dipendenze.md`.

# Account condiviso e Demo Mode

> **When to open this guide** — whoever touches `contexts/ActiveAccountContext.tsx`, `lib/services/accountAccessService.ts`, `app/api/account/members/route.ts`, `lib/server/apiAuth.ts` (`assertCanAccessAccount`), `firestore.rules`, `components/settings/AccountSharingSection.tsx`, `lib/hooks/useDemoMode.ts`, `app/page.tsx` or `app/dashboard/layout.tsx` (the demo banner). The prerequisites of a shared account (whitelist, guest registers first, rules deployed) are in `SETUP.md` → *Step 5b*. In `AGENTS.md` the stub with the essentials stays; here is the full rule. Files: § *Files* below.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Shared account · Demo**: `contexts/ActiveAccountContext.tsx`, `lib/services/accountAccessService.ts`, `app/api/account/members/route.ts`, `lib/server/apiAuth.ts`, `firestore.rules`, `lib/hooks/useDemoMode.ts`, `lib/utils/demoAccount.ts` (`isDemoUid`), `lib/server/apiAuth.ts` (`assertNotDemo`, `isDemoToken`), `scripts/demoAccount.ts` + `scripts/seedDemoAccount.mts` (the demo's data, 2026-12-07); collection `account-access/{ownerUid}` — doc/guide/account-condiviso-demo.md

## Demo Mode
- **The demo is read-only on the SERVER, not only in the client (2026-12-07).** Its password is in the public bundle, so a
  client gate stops nobody: until then a visitor could rewrite the demo's ledger through the client SDK or the Admin routes,
  or spend the model's credits with the demo's token. Two walls, each with its own name for the demo:
  - **`firestore.rules`** — `isDemo()` reads the custom claim `demo` on the token (`request.auth.token.demo == true`);
    `canWrite(ownerUid)` and `ownerCanWrite(userId)` refuse every write of a claimed token, `userPreferences/{demoUid}`
    included; reads are untouched. The rules know no uid: the CLAIM is the only way they recognise the demo, so an account
    without it is writable through the client SDK even where `NEXT_PUBLIC_DEMO_USER_ID` names it.
  - **`assertNotDemo(decodedToken, ownerUserId?)`** (`lib/server/apiAuth.ts`) — the claim OR the env uid (`isDemoToken`,
    `isDemoUid`), on the caller or on the account acted upon; 403 `{ error: 'Non disponibile in demo' }`
    (`DEMO_REFUSAL_MESSAGE`). A SEPARATE assertion, called after the access check by every mutating handler and every
    model-call route; `assertCanAccessAccount` is untouched and the GET routes read the demo like any account (the
    server-owned Panoramica summary is still written for it, by the Admin SDK). `__tests__/demoGuard.test.ts` is the MAP: a
    new route that writes and forgets the guard turns it red, and the handlers that stay open are named there with
    their reason (`DEMO_OPEN`). `/api/portfolio/snapshot` guards the branch of a visitor's token only: the cron still
    prices and snapshots the demo.
  - **What the client does about it**: `ColorThemeContext.setColorTheme` writes no `userPreferences` for the demo (the
    theme stays in the visitor's browser, and since 2026-12-31 the account's theme is not read over it: the demo opens in whatever theme that browser last wore), `performanceService` skips its cache write, the ledger-migration trigger of
    Patrimonio is gated — a refused write would be an error in every visitor's console.
  - Held by `__tests__/firestoreRulesDemo.test.ts` (the rules' source), `__tests__/demoGuard.test.ts`,
    `e2e/demo.rules.spec.ts` (the emulators: an account of its own takes the claim through the Auth emulator, then is
    refused by the rules and by a route; seen red with `isDemo()` returning false).
- **The demo's session cookie lasts an hour** (2026-12-30; 14 days for an account): it is one account for every visitor, so
  its control is the hour and not a revocation. A visitor mints and removes their own (`DEMO_OPEN`): no data of the
  account changes. server.md § The session cookie. The Panoramica is rendered with its figures for the demo like for any account, and kept by no cache.
- **The claim is set by the seed; the rules are deployed by hand.** `setCustomUserClaims(uid, { registered: true, demo: true })` in
  `scripts/seedDemoAccount.mts`; it reaches a signed-in browser at its next token refresh, within the hour.
  `firebase deploy --only firestore:rules` is the owner's.
- **The demo's data is a script (2026-12-07), never typed by hand.** `scripts/demoAccount.ts` builds it — pure, held by
  `__tests__/demoAccountSeed.test.ts` against the app's own rules: the targets' validation, `readTargetsAsExposure`,
  `compareAllocations`, the ledger's replay, the snapshot's totals — and `scripts/seedDemoAccount.mts` writes it:
  - `npm run demo:seed:emulator` — the local emulators; creates the account when missing. With the three
    `NEXT_PUBLIC_DEMO_*` in the environment of the dev server the amber strip and «Prova la demo» work there.
  - `npm run demo:seed` — PRODUCTION, a dry run: what is there, what would be written, nothing touched.
    `npm run demo:seed -- --write` writes. The uid is `NEXT_PUBLIC_DEMO_USER_ID`, and the script stops unless Firebase Auth
    has that uid with the email `NEXT_PUBLIC_DEMO_EMAIL` (both in `.env.local`): two facts that must agree before a row is
    touched. It never creates a production user and queries nothing but that uid. A local command, never a route.
  - **Two guards of the write** (review of 2026-12-07). The rows have ids of their own (`demo-vall`,
    `demo-exp-2026-11-affitto`), not the uid's, so that a second run overwrites the first: before anything is deleted
    or written — in a dry run too — the seed reads the `userId` field, and that field only, of every document it would
    write, and stops when one exists under ANOTHER account. And the claim `demo` comes FIRST, with **an hour between it
    and the data, in production**: the demo's password is public, a visitor signed in before the claim holds a token
    without it for up to an hour, and the rules read the token. The first `-- --write` only closes the door (the claim,
    `revokeRefreshTokens`, no row) and prints the time to come back; a `-- --write` after it — the script reads
    `tokensValidAfterTime` and refuses earlier — replaces the data, re-reading the account's rows at that moment. On the
    emulators one run does both. A production run also refuses either emulator variable (`FIRESTORE_EMULATOR_HOST`,
    `FIREBASE_AUTH_EMULATOR_HOST`): the Auth one alone would send the claim to the emulator and the rows to production.
  - **What it is**: 200.000 € that belong to nobody — 170.000 in twenty LISTED instruments (real ISINs and tickers, so the
    daily job keeps pricing them; three BTPs as a ladder; a 90/60 fund entered as its legs) and 30.000 on two accounts;
    the targets written as EXPOSURE (the classes sum 104, leverage 1,04, the reserve a fixed 30.000 €); the portfolio
    slightly OFF the plan on purpose (crypto above, single bonds below), so Bilanciamento, Versa and the optimizer have
    something to say; thirteen monthly snapshots and a year of cashflow, the salary on the 1st so the running month never
    opens on «nessuna entrata». Every amount is invented and round; the prices are the day's (Yahoo, Borsa Italiana for the
    BTPs — a quote in another currency stops the seed, a missing one stops a production write).
  - **Its calendar is the ITALIAN one**, as the app's: the running month, the snapshots' ids and «today» come from
    `getItalyDateIso(now)`, and a row is in by its Italian DAY, not by its moment — a seed run at half past midnight of the
    1st in Rome (the day before in UTC) opens the new month with its salary, stamped `now` and never a time still to come.
    The categories are typed by NECESSITY (cashflow.md § Expense Sign Convention): rent, utilities, groceries and transport
    `fixed`, subscriptions, eating out and leisure `variable`.
  - **The BTPs' coupons are rows of the seed**: the daily job only ADVANCES a coupon chain that exists
    (`runNextCouponScheduling`), and the form's `scheduleNextCoupon` never runs for a document written by Admin — with no row
    the bonds would never pay. Each bond has the coupons of the months it was held, cashed (a `dividends` row with its
    `expenseId`, an income row in «Cedole e dividendi», which the settings name as `dividendIncomeCategoryId`), and ONE to
    come, written as `createDividend` writes an automatic coupon — same fields, same deterministic id
    (`{assetId}_{giorno italiano}_coupon`), so the job finds it and goes on from there. `bondDetails.issueDate` is the
    coupon ANCHOR (`BondDetails`: «first coupon = issueDate + 1 period»), a coupon day of the bond and not the day of its
    auction; the test holds it against `getNextCouponDate`.
  - **What it replaces**: every row of the uid in `USER_COLLECTIONS` and every per-account document of
    `scripts/mirrorCollections.ts`, except `users/{uid}` (kept, created when missing: the crons loop on it),
    `userPreferences/{uid}` and `account-access/{uid}`. A new per-account collection is cleared by the seed once it is in
    those lists. The caches are deleted and the app recomputes them; the Hall of Fame is recomputed by the seed, because
    its route refuses the demo. Run it again whenever the demo should start over: it is idempotent.
- The public landing (`app/page.tsx`) auto-logs into the demo account; `useDemoMode()` compares `user.uid` with
  `NEXT_PUBLIC_DEMO_USER_ID` and **gates every mutation** (buttons disabled with a named `aria-label`, handlers return
  early). Two exceptions on Hall of Fame: the «+» on a ranking row is not drawn at all, and the app's month notes are
  not read. The snapshots and notes of that account are shared by every visitor: a write that slips through is visible
  to all of them. The assistant is blocked there outright.
- **«Is this uid the demo?» is ONE pure rule, `isDemoUid(uid, demoUid?)`** (`lib/utils/demoAccount.ts`, 2026-09-29):
  `useDemoMode` asks it about the viewer, `AuthContext` about the profile it would backfill, and the query persister
  about the OWNER segment of every key it is about to write — the demo account's data is shared by every visitor and
  must never land in a visitor's IndexedDB (`isPersistableQuery`, AGENTS.md § Caching). Nothing is persisted for it,
  so the demo never shows «Aggiornato alle…» either. The env value is a parameter, so a test sets it; a fourth
  hand-written `=== process.env.NEXT_PUBLIC_DEMO_USER_ID` is the copy that will drift (the cron route still has six,
  server-side, out of this rule's reach on purpose: a server file must not import a client helper for it).
- **The dashboard's demo banner is the app's cadence on a warning fill** (`app/dashboard/layout.tsx`):
  the label is `TILE_EYEBROW_CLASS` recoloured to `text-warning-foreground` (the eyebrow's geometry is
  shared, its colour is not — `--warning` is near-white in light mode), and the consequence is a 12px
  reading beside it, visible at EVERY width. It used to hide below 640px, which is exactly where a
  reader needs to be told why a button does nothing.

## Shared Account / Delegated Access
- **Viewer vs owner**: `useAuth().user` is the viewer and never changes; `useActiveAccount().ownerId` is whose data is
  displayed. Pass `ownerId` in data-scoped hooks and pages; keep `user.uid` only for theme, profile, PDF author,
  `useDemoMode`, the sharing UI and the choice to hide «Primi passi» — the steps are the owner's (the overview's
  flags), the choice to hide them the viewer's (`userPreferences/{user.uid}`, on every account they see;
  doc/guide/primi-passi.md § La tile).
- **The discovery is loaded on demand** (2026-12-25): `ActiveAccountContext` reaches `accountAccessService` with `import()`, so the
  root layout carries no Firestore; a file that does not arrive falls back on the viewer's own account, as a failed read does.
- **The server learns the active account from a cookie** (2026-12-30, `nwt-active-account`): `ActiveAccountContext` writes `<viewer>:<owner>` — the owner it remembers, also in a document that fell back on the viewer's own account because the list could not be read — at
  every change and deletes it when nobody is signed in, offline too; only the Panoramica's render reads it, for the document and for the router's request at every click (in the document that fell back, the page discards those figures and rereads its own), and authorises the owner half at every render
  (panoramica.md § The figures in the HTML). The choice itself stays in `localStorage`.
- **Grant model**: `account-access/{ownerUid}` with `memberUids` read by the rules and the `array-contains` discovery
  query; the rest is denormalized because a member cannot read `users/{ownerUid}`.
- **Three enforcement layers, kept in sync**: `firestore.rules` (`canAccess(ownerUid)` per collection, `create` uses
  `canAccess(request.resource.data.userId)`, `userPreferences` stays `isOwner`, `account-access` is **write:false**),
  `assertCanAccessAccount` on Admin routes, and the client substituting `ownerId`. **Rules changes are inert until
  deployed.**
- **Switching gotcha**: every React Query key of an account's data carries the owner (the Assistente's thread too since
  2026-12-19: without it «back» after a switch served the first account's conversation), but manual `useEffect` loaders must include `ownerId` in their deps. **What a page holds of an account
  — a form seeded from it, a draft, a conversation, a run, figures computed on demand — lives once per account**:
  `key={ownerId}` on the component that holds it (2026-12-19: Impostazioni, FIRE, Assistente, Consulente, Compravendita,
  Piano di accumulo, Accumulo, Rendimenti). Kept across a switch, the next write took the first account's values to the
  second: a proposed card, a house, a draft. The page's skeleton does NOT protect it: an account already in the cache shows
  none. The Assistente also drops `?thread=` when the reader switches on its page, never when the account resolves at load. Held by
  `e2e/account.switch.spec.ts` and `fire.spec.ts` (on `e2e/secondAccount.ts`) and by `settings.spec.ts`;
  Accumulo's «Questo mese» has no test of its own. The switcher must exist in BOTH the
  Sidebar and the `SecondaryMenuDrawer`, since portrait has no Sidebar.

## Per-page blind spots

- **A Budget amount typed less than 800 ms before a switch is lost** (read on the code, 2026-12-19): the autosave's timer
  is cancelled with the account (`useBudgetConfig`). Nothing of the first account reaches the second.
- **A work in flight at the switch ends on its own account, and says so on the other** (2026-12-19): an answer of the
  Assistente, a run of the Consulente, a «Conferma» of Compravendita, a custom range of Rendimenti keep going with no
  «Interrompi»; a toast, where there is one, appears on the account open by then (the Consulente has none: its document says it).
- **`npm run dev:emulator` sets no demo uid** (2026-12-16): `NEXT_PUBLIC_DEMO_USER_ID` is not among its variables, so
  `assertNotDemo` refuses nobody there; a check of the demo's 403 starts the server with an invented uid in the
  variable and signs in an emulator user created with that uid.
- **`useDemoMode` knows the uid, the rules know the claim** (2026-12-07): the amber strip and the disabled buttons follow
  `NEXT_PUBLIC_DEMO_USER_ID`, the refusals of `firestore.rules` follow the claim `demo`. An account with the claim and
  another uid is refused with no strip to say why; an account with the uid and no claim (a demo never reseeded) shows the
  strip and is still writable through the client SDK. `npm run demo:seed` sets the claim on the uid of the environment,
  so the two agree after a seed.
- **A reseeded demo has no daily archive** (2026-12-07): the seed writes the monthly snapshots only, and the cron adds a
  day at a time. For its first twenty days the «3M» of Panoramica and, on the current year, the line of Patrimonio › Andamento read monthly
  («Mensile · N giorni nell'archivio…»).
- **The demo's history is invented backwards from today's prices** (2026-12-07): each instrument's past month ends are
  today's quote times a factor (`openFactor`, a wobble), not its real history. Rendimenti's comparison with the
  benchmarks is therefore a figure of the seed, not of the market.

- **In demo the banner shortens the first screen of a tablet in landscape** (2026-10-16): it sits above `main` (beside the
  56px icon rail, no bar since the landscape stage), so at 1024×768 the first screen is 768px minus the banner's height; the
  stage measures `main`, so THE tile's fold shrinks with it and the left stack may stop sticking. No criterion holds it — the
  first-screen budget is measured on `census@example.com`, never in demo (doc/guide/prima-schermata.md).
- **That the demo account writes nothing to IndexedDB is proven by a pure test, never seen in a browser**
  (2026-09-30): `isPersistableQuery` refuses every key whose owner segment is the demo uid, and
  `__tests__/persistCache.test.ts` pins both that and the position of the owner in every key builder under a
  persisted prefix. No spec opens the demo and reads the store — the emulators carry no
  `NEXT_PUBLIC_DEMO_USER_ID` — and the tour of 2026-09-29 did not visit it. So a missing browser check here is
  known; a `nwt-query-cache` record holding a key of the demo uid in a visitor's browser would be a real defect.

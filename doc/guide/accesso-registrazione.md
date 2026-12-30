# Accesso e Registrazione

> **Quando aprire questa guida** — chi tocca `app/login/page.tsx`, `app/register/page.tsx`, `components/auth/*`, `lib/utils/authNarrative.ts`, `lib/server/registrationPolicy.ts`, `contexts/AuthContext.tsx`. In `AGENTS.md` resta lo stub con l'essenziale; qui c'è la regola completa. File: § *Files*, sotto.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Accesso e Registrazione**: `app/{login,register}/page.tsx`, `components/auth/*`, pure `lib/utils/authNarrative.ts` and `lib/utils/authProfile.ts` (`resolveDisplayName`), `lib/server/registration.ts` (who is registered, and the write) + `app/api/auth/register/route.ts`, `lib/server/registrationPolicy.ts` (the list) + `app/api/auth/check-registration/route.ts`, `lib/utils/defaultTargets.ts`, `scripts/registerExistingUsers.mts`, `contexts/AuthContext.tsx`, `lib/services/userRecordService.ts` (reads the name back from `users/{uid}`), `components/ProtectedRoute.tsx`, `lib/hooks/useHydrated.ts`, `app/globals.css` (`auth-rise`); tests `__tests__/{authNarrative,registrationPolicy,registrationRoute,authProfile,authPagesOffMotion}.test.ts`, `__tests__/{authContextRegistration,authShell,authBeforeHydration}.test.tsx`, `e2e/registration.rules.spec.ts`
- **Suites to run after a change here — Accesso / Registrazione** (moved from `AGENTS.md` § Commands on 2026-09-30): **Verdetti, letture ed errori** `authNarrative` · **Policy** `registrationPolicy` · **Registrazione** `registrationRoute`, `authContextRegistration`, `e2e/registration.rules.spec.ts` (i primi due devono restare d'accordo sulla precedenza whitelist/flag) · **Entrata e idratazione** `authShell`, `authPagesOffMotion`, `authBeforeHydration`

## Accesso e Registrazione (`app/login/page.tsx`, `app/register/page.tsx`, `components/auth/*`, `lib/utils/authNarrative.ts`)

- **ONE tile, no grid.** A form is a single tile, and a 12-column grid of one cell is a grid pretending. The page is a
  420px column — eyebrow, `PageVerdict`, the `Tile`, the secondary link — inside `AuthShell`, which both pages share.
  `p-5 desktop:p-6` on that tile is deliberate and the only place the 24px padding is still right (DESIGN.md → Cards).
- **The entrance is the stylesheet's, so the form is on screen before the page hydrates** (2026-12-25). Three blocks
  (`auth-rise`, `app/globals.css`) rise 16px over 400ms, ease-out-quart, 50, 130 and 210 ms after the HTML is read;
  the guard for less motion is the media query around the class, not the root `MotionConfig`, and the class alone
  hides nothing. **`animation-fill-mode: backwards`, not `both`**: a filling animation keeps the block on its own
  layer and its text is antialiased unlike the rest of the app (measured: thousands of pixels off). The two pages
  import nothing from `framer-motion` (`__tests__/authPagesOffMotion.test.ts`).
- **On screen is not yet working** (2026-12-25, the owner asked it). Before hydration every button of the form is off — submit,
  Google, the demo, «Mostra» (`frozen = busy || !hydrated`, `lib/hooks/useHydrated.ts`): a press would be lost, and a
  native submit would reload the page. The fields stay open: what is typed, or filled by a password manager, is in the
  DOM and React leaves it there, so `AuthField` hands it to the state through a ref callback. Held by
  `__tests__/authBeforeHydration.test.tsx`. This gate is only the hydration's: the submit-stays-enabled rule below
  still holds once the page works.
- **The verdict is the PRODUCT's promise, but it is still generated.** These pages measure nothing, so the sentence
  cannot be a reading of data — it is a claim about the app. It is nonetheless built by rules over the page's state
  (`buildLoginVerdict`, `buildRegisterVerdict(access)`), never written in JSX, so the whitelist clause can honestly
  disappear and every phrasing is pinned by a test. The tone stays `neutral` in every state: a promise that flipped to
  `negative` on a mistyped password would be the page disowning itself over a typo.
- **The tile's reading IS the form's status line** (The Status-Is-The-Reading Rule, DESIGN.md). `describeLoginStatus` /
  `describeRegisterStatus` return an `AuthReading` — the words plus a tone — for idle · submitting · success · error,
  and `AuthStatusLine` paints the negative tone `text-destructive`. Two traps. The container's role must NOT swap
  between `status` and `alert`: it is a different node to the accessibility tree, and the swap can announce nothing at
  all — it stays one stable `role="status" aria-live="polite" aria-atomic="true"`. And `NarrativeText` colours only
  `mono` segments, so a prose sentence cannot carry its own colour through a `sign`: the tone is applied by the
  component, which is why `AuthReading` exists instead of a bare `Narrative`.
- **`describeAuthError` is the ONE translation of a failure, and an unknown code never falls through to the provider.**
  Firebase throws «Firebase: Error (auth/invalid-credential).» — English, provider-named, code in parentheses: a log
  line, not a sentence. 14 codes are mapped; anything else takes a sentence that claims nothing about the cause
  (Narrative Honesty applied to an error). Adding a case is a line in `AUTH_ERROR_TEXT` plus its test.
- **`AuthContext` unblocks on what Auth knows, and reads Firestore AFTER** (2026-09-28). The
  `onAuthStateChanged` callback sets `user` and `loading` together with nothing awaited — React batches them into
  ONE commit, which the benchmark's auth marker and the six setups count on. The `displayName` fallback for
  email/password users (`completeDisplayName` → `resolveDisplayName`, `lib/utils/authProfile.ts`) runs after: it
  patches `user` only while the same uid is still signed in, and copies the name into the Auth profile once
  (`updateProfile`, best effort, never for `NEXT_PUBLIC_DEMO_USER_ID`), so the next sign-in needs no read. Every
  surface reading `user.displayName` must accept it arriving a frame later — the Panoramica greeting's `useMemo`
  already depends on it. Before this the read stood in front of every page, sidebar included.
- **Existing in Firebase Auth is not being registered** (2026-12-25; the owner asked it). Auth creates a user for whoever asks —
  the Google popup before anyone can check the address, its public endpoint around the app altogether. Registered means carrying the
  custom claim `registered`, which only the server writes; it is read here:
  - **The server decides**: `POST /api/auth/register` → `registerUser` (`lib/server/registration.ts`) reads the address from the Auth
    user, never from the request. Allowed, it writes `users/{uid}` and the 60/40 allocation in one transaction, THEN the claim, so a
    call that died half-way is finished by the next. **The list decides for whoever has no claim, a
    `users/{uid}` of theirs or not**: the old rules let anybody write their own. Refused, the Auth user is deleted only when created
    within 24 hours and with no document: another one may be a real account nobody marked, and is refused without being deleted.
  - **`firestore.rules`** (`isAuthenticated()`, which every rule goes through) **and every private route** (`requireFirebaseAuth`)
    refuse a token without it. `verifyCaller` accepts one, and only the route that registers calls it (`registrationRoute` reads the source of
    `app/api` and `lib/server`). An account is shared only with a registered user.
  - **The browser holds them**: `onAuthStateChanged` hands the pages a user whose token has the claim — already in memory, no
    request — and anybody else after the route has said yes and the token has been minted again. So a refused address never sees the dashboard, whatever
    the way in: Google, the password, a reload, a second tab. The form that started the sign-in says why; a page reloaded meanwhile, or the
    other tab, goes back to the idle form. A failure closes the session and the
    next sign-in starts again. A token that cannot be read (offline) lets them in: the rules decide.
  Every method of the context awaits `ensureRegistered`, or the form stays on «Accesso riuscito» in front of a closed door.
  `check-registration`, asked by the email form before a user exists, is a courtesy. Held by `registrationRoute`,
  `authContextRegistration` and `e2e/registration.rules.spec.ts`.
- **An account of the emulators needs the claim too**: every seed sets it; one made with `accounts:signUp` takes it from
  `setClaims` (`e2e/registeredAccount.ts`) and signs in again, because a token does not learn a claim. In production
  `npm run users:register` marks the accounts of before (SETUP.md → Step 5c).
- **The session cookie follows who is admitted** (2026-12-30): `AuthContext` asks for it after `admitUser`, so never for who is held or
  refused, and removes it when they go away. The server asks for the claim again, at the mint and at every read
  (`lib/server/session.ts`). The rule: server.md § The session cookie.
- **The name typed in the form is the one thing the browser adds** (`namesBySignUp`): the context saves it in the
  Auth profile (best effort) before asking to be registered, and the server writes in `users/{uid}` the name of the request or, for a
  registration finished later, the profile's. `lib/services/userRecordService.ts` only reads it back, loaded on demand: these pages open without the
  Firestore SDK (AGENTS.md § Dynamic Imports).
- **A code must survive the context layer.** `AuthContext` used to rethrow `new Error(error.message)`, which DROPS
  `code` and leaves the page nothing to map. Use `withCode(message, code)` and, in a catch, rethrow an `Error` as is.
  The 403 of `/api/auth/check-registration` carries `code: 'registration/not-allowed'` for the same reason: the words
  live in the pure module, so a copy edit in the route can never change what the reader sees.
- **`resolveRegistrationAccess` MIRRORS `isRegistrationAllowed` — deroga included.** With the whitelist on, a listed
  email registers even while `NEXT_PUBLIC_REGISTRATIONS_ENABLED` is `'false'` (SETUP.md → Step 5b relies on it to
  onboard a shared-account guest). So `whitelistEnabled` wins in BOTH directions and only "registrations off AND no
  whitelist" resolves to `closed`. If the server's precedence ever changes, change it here in the same commit: a page
  promising a closed door the server leaves ajar is worse than no page.
- **The password rows are the two rules the submit actually enforces**, read from the same predicate
  (`evaluatePasswordRequirements` → `arePasswordRequirementsMet`), so the screen and the validation cannot disagree.
  The match rule stays UNMET on two empty fields — they are equal, but nothing was typed. A met row takes the check
  icon and `text-foreground`, **never `text-positive`**: the sign tokens mean money gained and lost, and a satisfied
  requirement is neither.
- **The submit stays enabled with the rules unmet** (as before the redesign) and answers with the reading; a disabled
  submit is a new gate and hides its own reason from the keyboard. On SUCCESS the form freezes instead: the redirect
  lives in the `useEffect` watching `user`/`authLoading`, and an unfrozen form during that beat invites a second
  submit that races it.
- **The demo button is env-gated, Google is not.** `NEXT_PUBLIC_DEMO_EMAIL` + `NEXT_PUBLIC_DEMO_PASSWORD` decide
  whether the demo exists at all; Google renders unconditionally and fails at click time if the provider is off in the
  Firebase console (`auth/operation-not-allowed`, mapped). Do not "fix" that by hiding the button behind a flag that
  does not exist.

## Per-page blind spots

- **Accesso e Registrazione**: no Playwright spec of the two pages themselves (the session's throwaway ones were deleted; `e2e/shell.boot*.spec.ts` cover the redirect of `/dashboard` without a session). `ProtectedRoute` has no spinner since 2026-09-28: it shows the layout's tile-grid skeleton while Auth resolves and keeps it through the redirect, so a signed-out reader sees one frame of empty dashboard chrome before `/login` — accepted (doc/guide/stati.md). The submit button stays ENABLED with the password rules unmet, as before the redesign — the refusal is the reading line, not a dead control. For the second or so before hydration (on a slow phone line) the form's buttons are greyed with no word saying why, and without JavaScript they stay greyed. The theme picker above the form looks live and answers only once hydrated (as before). A password manager that keeps its filled value hidden from the page until the first gesture is not reached by the adoption at hydration (it sends its event afterwards); neither that nor Firefox keeping a control disabled across a reload was tried. A visitor already signed in can type into the form until the redirect. That reading lives in a **polite** `role="status"` even on failure: a node that switched to `role="alert"` would change identity in the accessibility tree and some screen readers announce nothing across the swap. On success the form stays frozen until the redirect (it used to re-enable). The outcome toasts are gone from both pages: the tile says the state. `describeAuthError` covers 14 codes and anything else takes the generic sentence, so a NEW Firebase cause is invisible until it is added. The whitelist stays a DEROGATION from `REGISTRATIONS_ENABLED=false` (SETUP.md → Step 5b depends on it): `resolveRegistrationAccess` mirrors that, it does not correct it.
- **By email the address is not verified** (older than 2026-12-25): whoever knows an address on the list that nobody registered yet can
  register it with a password of theirs. They get an empty account, the owner of the address finds it taken, and an account shared with
  that address is shared with them: ask the guest whether they registered before adding them.
- **A refused user older than 24 hours, or with a document, stays in Auth**: every sign-in answers the refusal, whose sentence («Non è
  stato creato nessun profilo») is untrue for an account of before that nobody marked: their data are there. The scheduled jobs go
  through the `users` collection and do not read the claim: a stranger's document is deleted by hand (SETUP.md → Step 5c).
- **The app’s earlier name may still show outside the repo** (declared 2026-11-12, when every surface of the repo took «Net Worth Tracker»): the Firebase project’s public name, its consent screen and the email sender in Vercel’s environment are the owner’s consoles, not code — `__tests__/productName.test.ts` holds the sources and SETUP.md only. The page’s meta description stays as it was, by the same decision.

# Workflow — standing instructions

> **Standing instructions for any AI agent working on this repo.** They are not suggestions and not
> per-session: they hold until this file says otherwise.
>
> **They live in the repo, not in agent memory**: memory is per machine and per install, so the
> rules drift apart; a tracked file travels with the clone. An agent with persistent memory saves
> one pointer to this file, not the rules. If the owner states a new rule, it is added *here*, in that session's commit: to section 3 if it holds
> for this repo only; if it holds for every repo, ask the owner, because it enters the standard
> first (`claude-config/prompts/WORKFLOW_STANDARD.md`) and reaches the repos from there.
>
> Sections 1-2 are the portable standard, identical across every repo that adopts it. Section 3 is
> the only project-specific part: it says what "automate it yourself" and "show the
> before and the after" concretely mean *here*.

---

## 1. Session and collaboration rules

1. **Never commit without explicit approval.** Do not run `git commit` (nor `--amend`) until the
   owner gives the OK for that session's work. Finish it, show the artifact of section 2 (or, for a
   change of documents alone, summarise the diff), then ask. Branches and edits need no approval.
   **That one OK closes the session** (2026-12-17): commit, push, pull request, merge into the
   integration branch, session branch deleted, as far as section 3 goes. «Ok, solo commit» stops
   at the commit. Production is not part of it: it starts only on a yes of the owner that names it
   (2026-12-23), also given beforehand or by naming the production branch. The session then does it,
   following section 3: it waits for the deploy, looks at the live site and records it in the
   documents with a docs-only commit of its own, as is a fix asked or found after the OK: rule 3
   holds up to the OK. Only the steps that need a secret of the owner, or that the machine's
   permissions reserve to the owner, stay the owner's.

2. **One branch per session.** Before starting implementation work, create a new branch from the
   branch that is active at the start of the session, or from the integration branch (section 3) if that
   one belongs to an earlier session. Check which one it is; never assume `master`/`main`.

3. **One commit per session.** Everything from a session is squashed into a single commit.

4. **Always answer in Italian** when working on this repo. This applies to the conversational
   channel; code, identifiers and comments stay in English. **Every tracked document is written in
   the repo's documentation language** (2026-11-01): English in the open repos, Italian where the
   repo's documentation is Italian (its WORKFLOW.md says which). In an English-language repo, Italian
   is reserved for the UI text a document quotes, page and feature names and the owner's own words, quoted as such. A guide still in the
   other language is rewritten when a session rewrites it anyway, never in a session of its own.

5. **Questions and proposals are asked interactively** (2026-09-11). A decision that is the owner's —
   which layers to build, on which surfaces, a wording — goes through the agent's interactive
   question tool, in groups of four, one topic at a time, multi-select where the options are not
   exclusive, the recommended option first; never a numbered list of questions in prose. Each option
   says what it entails: a step left to the owner, a cost, what will be seen.

6. **Figures in tests are invented and round, never the owner's** (2026-10-12). A unit-test
   fixture, an E2E decoy or a seed carries amounts like 2500, 1120, 50: the owner's real data never
   enters the repo, not even as an expected value. A copy of real data that § 3 provides for the
   captures serves them only, and phase G removes it.
   **Nothing of the owner's real data in a tracked file or a commit message** (2026-09-20, 2026-10-15; code comments
   too since 2026-11-15): a draft, comment, critique, screenshot, fixture or example sentence takes
   invented figures and generic names, never an amount, holding, account, start date or family
   detail from the real data. A public repo has no exception; a private one may waive or narrow it
   only in § 3, with the owner's decision and its date. Public data that is not the owner's (a
   listed company's published accounts) is not the owner's data.

7. **After an audit or an analysis, stop and wait for the owner's go-ahead** (2026-10-19). An audit,
   a review or an analysis ends with the findings; no file changes until the owner has chosen which
   fixes to apply and in what order (through rule 5). The independent reading of section 2 is not
   such an audit: its fixes belong to the session.

8. **Dependencies: compare at session start, upgrade in a session of their own** (2026-10-26). If
   the repo has a lockfile, a session first installs from it with every server stopped (`npm ci`,
   `pnpm install --frozen-lockfile`; 2026-11-17: the audit reads the lock),
   then runs the package manager's audit and compares it with
   `doc/guide/dipendenze.md`, which records the date of the last audit, the framework version and
   every open advisory with the owner's decision. The answer is one line: «dipendenze: invariate
   dal <data>» or «N avvisi nuovi: …». A new advisory is written into the guide with its decision,
   asked through rule 5; nothing is upgraded in that session. An upgrade is a session on its own
   branch with its own verification; never `audit fix --force` or the command an advisory suggests:
   the version is chosen and installed by hand, preferring a release at least a few days old. A
   missing guide is created by the session that notices it (`TEMPLATES.md`). A repo without a
   lockfile skips this rule.

9. **`SESSION_NOTES.md` is the session's temporary container** (2026-10-26). A working file in the
   repo root, created at the start of the session and never committed. Before the documents step it
   ends with one block per thing learned: *Cosa* (what was done), *Perché* (the decision behind
   it), *Nota* (traps and measurements, dated), *Dove va a fine sessione* (`AGENTS.md`
   if it holds for the whole repo · `doc/guide/<tema>.md` if a domain lesson · `WORKFLOW.md` if a
   session rule · `CLAUDE.md` if project state · a comment at the right line if it is the why of one
   line). The documents step, which comes before the gates, writes every entry into its
   destination and deletes the file; a note that names no destination is lost. A `SESSION_NOTES.md` still on the
   remote means a session was not closed.

10. **The commit's «Model: … · effort …» line is never asked** (2026-11-18, 2026-12-17). A session
    that implements a spec writes its own model and the effort the spec names; without a spec it writes its
    own model, and the effort only if it knows it. The owner says so if they changed either.

---

## 2. Verification (*collaudo*)

The session that writes a change verifies it whole, before its single commit (2026-12-17). **Every
phase, A to G, is the agent's.** The owner reads one artifact at the end and answers: OK, or what to
change. This section says what must be true; the `collaudo` skill (`~/.claude/skills/collaudo/`)
holds the scripts and the page. Where the skill is missing (a cloud session), say so and follow this
section by hand.

### Five obligations

1. **You prepare the test data.** A throwaway script, never tracked, plants **decoy words** that
   exist nowhere else in the data (*fenicottero*, *ornitorinco*). Where a list changes: zero, one
   and many rows.

2. **Run the phases in a row**, without waiting for a go between them. Stop only for a step of the
   closed list in obligation 4: one step per message, with the exact command or page and its
   expected outcome.

3. **State the expected outcome before running, not after**: otherwise the reading bends to fit what
   happened.

4. **Automate every check.** Drive a real browser with a test identity, and verify against the
   database or the HTTP response, never the look of the page alone. See a new check fail once before
   you trust it. A guard takes the pair: one's own resource accepted, someone else's refused, same
   shape. **Only these steps are the owner's**: the yes to production, and those of its steps that
   need a secret of the owner · a real login (OAuth, MFA, a protected preview) · a real phone or
   device · a call to a paid model or service · paper · hardware or secrets. A spec names the step
   and its reason. A text that asks more of the owner is out of date: this list wins, and the
   session corrects it in the files it edits anyway.

5. **Show the before and the after in one artifact, then ask for the OK.** Before the first
   edit, capture on the starting code every screen that will change. At the end, capture them again
   with the same script, data, clock and widths. Use the copy of real data § 3 names, or fixtures
   when that copy lacks the state to show. With nothing visible, the pair is a measure or an answer,
   before and after. Captures of real data live only in the scratchpad and in the private artifact,
   never in a tracked file.

### The phases

| | Phase | What it establishes |
| --- | --- | --- |
| **A** | Invarianza | What worked before still works |
| **B** | Cambio di contesto | The new role or state is really active |
| **C** | Comportamento nuovo | It does what it must, and not what it must not |
| **D** | Sotto la UI | The same rules hold when the route is called directly |
| **E** | Casi negativi | Someone without rights is refused, with the right error |
| **F** | Prima e dopo | It looks, answers and reads right to the person who uses it |
| **G** | Ripristino | Configuration restored, fixtures and scripts removed |

Skip a phase that has no object, and say so. What a phase finds becomes a test. Phase F is three
checks:
- **Look**: open every pair yourself, beside probes for overflow, widths and console errors.
- **Use**: real clicks and keys on every control that changed. It answers, or says beside itself why
  it is off; a field keeps a long and a decimal value; the page holds still while content arrives;
  the time from click to answer is compared with the before.
- **Read**: list every new word, label and figure with what it counts. Recalculate each new figure
  from the raw data, not with the app's code. An agent that has not read the spec says what it
  understands. A rule of the owner's that the spec does not state becomes a question in the artifact,
  with the figure beside it: two at most.

**An anomaly blocks the commit**, even seen once: a wrong figure, a lost write, a control that does
not answer. Explain it and fix it, or put it at the top of the artifact for the owner to decide.
Never file it as a blind spot.

**A real defect that is not the spec's is fixed in the same session** (2026-12-28), without asking
the owner and even when it is long: it was already there, it is in another area, it is a gate already
red. Real: a test shows it and an agent cannot refute it. It gets its test and its own line in the
commit; in the artifact it sits among the defects found, marked "outside the spec", never in chat
alone. Ask only when there is more than one remedy, or before a step that cannot be undone.
Dependencies stay with rule 8.

### The independent reading

After the last change to the code, read-only agents that have not seen the conversation compare the
diff with every criterion, decision and shared contract of the spec, and look for who else reads the
data it changes. Another agent tries to refute each finding. Fix what stands, with its test, and have
the fixes read again, until a round finds no runtime defect; after three rounds, what is left goes to
the owner. The same commit moves what is still true into the guides and deletes the spec: no later
session retires it. A step left to production stays in the series index until it is done.

### The suite and every long run

**Documents first, suite last** (2026-11-22). Finish every edit, documents included, before the
gates. Change nothing in the repo while the suite runs; if a file changes after, run it again.
**One launcher, one waiter** (2026-12-17): the skill's `corsa.mjs` runs it in view in the Terminal
panel, output not redirected; its wait, in the background, ends when the run ends, dies, goes silent
or loses a service. Write no other wait. Reds that follow a dead service are not results.
**A browser suite on a shared backend gives each worker its own data** (2026-11-26): a database,
project or tenant picked by the worker's index and seeded alike. Specs name no backend or session by
literal (one helper does), read nothing another file wrote, wait on conditions and not on time; the
trace is kept only on a retry; the whole run uses a production build. The worker count is measured,
and a test green only at its retry is read like a red. § 3 carries the line `Browser tests: workers <N> ·
isolation <mechanism> · whole run <wall> on <date> (<tests> tests)`; `workers 1` gives its reason.
Nothing else runs on the machine while the suite is measured or gated.

### The artifact

One private page in plain words, checked at 1280 and 390 before it is shown, its link in the last
message. **On top the one part to read, within 450 words** (2026-12-28): what changes, what is asked
of the owner, what the session fixed or chose alone, what could go wrong. Then the pairs, most
important first, identical ones counted in one line. Below, closed: for whom and from when · words and
figures for the owner's eye · the defects found · the phases · **what was not covered, and who covers
it** · the steps left to the owner. If the owner asks for a change, capture again the pairs it
touches and update the same page: the capture and seeding scripts stay in the scratchpad until the commit.

### Closing

`node ~/.claude/processi-collaudo.mjs` is the first gate (2026-11-09): zero, or none starts. Close
only what this session started; another session's processes are never touched, unknown ones only on
the owner's yes. The outcome is one line in `CLAUDE.md`; the signals, with one line on the defects
found and by whom, go in the commit message. *A verification that was not recorded counts as not
done.*

---

## 3. What this means in THIS repo

The rules above are the standard. This section is the local translation of obligations 4 and 5 — it
changes from repo to repo and is the only part to rewrite when the tooling changes.

### The commands that exist

| Purpose | Command |
| --- | --- |
| Collaudo count (first gate) | `node ~/.claude/processi-collaudo.mjs` — zero collaudo trees and forgotten services (the Firebase emulators, the Next `dev`/`start` server), or the gates do not start (§ 2) |
| Types | `npx tsc --noEmit` |
| Unit tests | `TZ=Europe/Rome npx vitest run`, then `TZ=UTC npx vitest run` (one area: `npm test -- <file>`). Vitest runs twice, under `TZ=Europe/Rome` and under `TZ=UTC`, and both must be green (owner, 2026-12-22) |
| Lint | `npm run lint` (flat ESLint config, `eslint.config.mjs`) |
| Build | `npm run build` |
| Weight | `npm run perf:build`, `npm run perf:serve` in the background, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` (`doc/guide/velocita.md`) |
| Browser tests | `npm run test:e2e` (Playwright; needs Java ≥ 21 and the emulators up) — the whole suite once, last, with the documents done, on a production build it makes first when the code changed (since 2026-11-16), on four workers (since 2026-11-26); while working, the touched area's specs on `next dev`, one worker: `npx playwright test e2e/<area>` (Obligation 4, below) |

Browser tests: workers 4 · isolation one Firestore emulator project, one server and one set of parked sessions per worker (Auth shared) · whole run 6,8 min on 2026-11-27 (587 tests)

The suite and the whole Vitest runs go through `corsa.mjs` (§ 2), the suite with `--porte 8080,9099`. It wants
:3100–3103 free and NOTHING else running on the machine (a contended run's reds are not the code's); a test green only
at its one retry — «flaky» in the report — is named and read like a red. The wiring and the measures:
`doc/guide/e2e-suite.md` § The suite's speed.

npm is the package manager (`package-lock.json`; there is no Makefile, no pnpm/yarn lockfile).
**Phantom `tsc` errors** after a branch switch mean stale artifacts: `npm install` first (AGENTS.md → *Commands*).

### The isolated environment (there is one — never verify against production Firebase)

Firebase Emulator Suite, three steps; the two services start with `run_in_background`:

```bash
npm run emulators        # Auth :9099 · Firestore :8080 · UI :4000 — leave it running
npm run emulators:seed   # once: creates test-user-1 and its data (scripts/seedEmulator.ts)
npm run dev:emulator     # the app on :3000 pointed at the emulators
```

Prerequisites (a JDK) and the full guide: SETUP.md → Step 6. Ports :3100–3103 are Playwright's (SETUP.md → Step 7):
`npm run dev:e2e` on :3100 for an area run; for the whole run the `.next-e2e-build` production build (since
2026-11-16), one server per worker, each on its own Firestore project (`demo-net-worth-wN`, since 2026-11-26). Keep
them apart from the app on :3000. Port 3200 (`npm run perf:serve`) is the speed benchmark's and the
first-screen census's (`npm run mobile:census`, `doc/guide/prima-schermata.md`).

### Obligation 5 — how to photograph the before and the after

The app **is** locally runnable; there is no fallback to declare. Every rule below has its why, its history and its
measures in `doc/guide/collaudo.md` (moved there whole on 2026-11-18).

- **The server**: `npm run dev:emulator` → `http://localhost:3000`, on the emulators: nothing seen there touches
  production data. One `next dev` at a time (2026-09-07): the emulators plus ONE server, with :3100 stopped.
- **The owner's REAL data, in a copy** (the standard since 2026-09-07): `npm run mirror:seed -- <production email>` seeds
  `mirror@example.com` / `test1234` (uid `prod-mirror`), `npm run mirror:remove` in phase G. It reads production: when
  the session may not run it, it is the one line asked of the owner in the first message. It serves the captures only,
  and they stay in the scratchpad and in the private page: none of its figures enters a tracked file (this repo is
  public, rule 6 has no exception here).
- **What the mirror lacks is planted on it first**, invented, and the page says so (owner, 2026-11-25).
- **Getting in**: email/password on `/login` (no OAuth, no MFA). In the plan, `accesso` is the form itself, for the
  mirror and for every fixture below (the password is always `test1234`): `{ "url": "/login", "passi": [["scrivi",
  "css=#email", "mirror@example.com"], ["scrivi", "css=#password", "test1234"], ["clic", "Accedi"]] }`

  | Account | UID | What it is for |
  | --- | --- | --- |
  | `test@example.com` | `test-user-1` | The base seed: assets, expenses, snapshots — the account most captures use |
  | `analisi@example.com` | `test-user-analisi` | Everything dated to January, so year-to-date windows contain it |
  | `centri@example.com` | `test-user-centri` | Centri di Costo ON — `npm run e2e:seed:centri` |
  | `degraded@example.com` | `test-user-degraded` | The states in which a return is *not* a measure |
  | `split@example.com` | `test-user-split` | Cashflow › Divisione ON — `npm run e2e:seed:split` |
  | `hof@example.com` | `hof-user` | Hall of Fame, 47 monthly snapshots, two month notes, no rankings document — `npm run e2e:seed:hof` |
  | `census@example.com` | `census-user` | The first-screen budget's fixture (2026-10-10) — `npm run mobile:census` re-seeds it and its Hall of Fame (`npm run e2e:seed:census` alone does not) |

  What each fixture plants: the guide, § Obligation 5, «Getting in».
- **So the screen is not empty**: `npm run emulators:seed`, plus `npm run e2e:seed` (Previdenza),
  `npm run e2e:seed:analisi` (Analisi), `npm run e2e:seed:coast` (Coast FIRE).
- **The routes**: `/dashboard` plus `assets · cashflow · analisi · performance · history · allocation · pension ·
  fire-simulations · hall-of-fame · assistant · settings` (`perf/routes.json` = `lib/constants/navigation.ts`, held by a
  test); Dividendi is `/dashboard/cashflow?tab=dividends`.
- **A delegated view**: seed a grant in `account-access/{ownerUid}` and log in as the second identity (SETUP.md →
  Step 5b).
- **Out of reach of a capture**: a fresh answer of a model (a paid call: obligation 4) and email/PDF, which have no DOM:
  a throwaway spec renders them, before and after. **The PR's Vercel preview shows no AI surface** (owner, 2026-11-07):
  it holds the demo account alone.
- **A window for the owner, only if they ask to see something live**: `scripts/collaudo-finestre.mts` (the guide).
- **A drawing is judged before it is kept** (owner, 2027-01-02): emblems and icons go on one sheet at their smallest
  size (16px, 12px), light and dark; what reads badly is shown to the owner with two alternatives, before the gates.

### Obligation 4 — automate it here

The why and the measures of each rule: `doc/guide/collaudo.md` § Obligation 4.

- **No Claude-in-Chrome** (2026-09-13): live evidence from Playwright: `cattura.mjs` (§ 2) for the pairs, a throwaway
  `.tmp-*.mjs` in the repo root for the rest, waiting on `h1`; of a detector, only the surface's hits (2026-09-18).
- **A probe opens a control that SPENDS only with the owner's yes, asked before, each time** (2026-09-20; 2026-11-23):
  the real model, a real email, a paid service; read what a control does before scripting a click. A committed test
  never spends.
- **Services**: `run_in_background`, one task each, checked with a `curl` on `localhost` after the ready line, stopped by
  PID in phase G. Keep up only what the step needs.
- **Throwaway fixtures** follow the seed pattern (`scripts/seedEmulator.ts`, `scripts/seed*E2E.mts`) or live as an
  untracked `scripts/*.tmp.mts` inside the repo — never in the scratchpad; `.mts`, never `.ts`.
- **The authenticated browser already exists**: `e2e/.auth/<account>.json` (a whole run's other workers:
  `e2e/.auth/wN/`), minted by the six `auth*.setup.ts`;
  `npx playwright test --project=<name>`, one of the fourteen projects (doc/guide/e2e-playwright.md); a throwaway spec
  matches its project's `testMatch` and is deleted at the end.
- **Automated suites are yours to run, always**, in two levels (2026-11-13): while working, the specs of the area
  touched in every project that collects them (each guide's § *Files*); the WHOLE suite once, last, with the
  documents done — and again if a file changes after it. A change with no area runs the whole suite.
- **Assert on data, not on pixels**: `curl -H "Authorization: Bearer owner"
  "http://127.0.0.1:8080/v1/projects/demo-net-worth/databases/(default)/documents/<collection>"` — without the header
  the answer is silently empty —, the route's own response, or the emulator UI on `http://127.0.0.1:4000`.
- **Prove the check can fail**: break the thing under test once and watch it go red; when it stays green, the sentence
  was wrong (2026-09-07): rewrite it everywhere and say so in the test's header.
- **Phase E here is the delegation boundary**: `assertCanAccessAccount`, `firestore.rules`, `REGISTRATION_WHITELIST`;
  the pair is the owner's document against another account's, same collection, same shape.
- **Phase G**: delete the few documents you created (`curl -X DELETE`, same header) rather than `.emulator-data/`; a
  transaction or trade is deleted BY THE APP (its replay).
- **A mock page for an Artifact sets `background` AND `color` on `body`** (2026-11-06).
- **A probe page for `impeccable detect` goes in the repo root as `.tmp-*.html`**, deleted before the commit (2026-11-06).

### Where things are recorded

- **Branches**: `develop` is the integration branch, `main` the default; a session branches off
  whatever is active (usually `develop`). **The owner's «ok» goes as far as `develop`** (2026-12-17): commit, push, PR,
  merge commit, session branch deleted. `develop` → `main` is production: **the session opens that PR and merges it,
  after a yes of the owner that names `main`** (owner, 2026-12-22; a yes given beforehand, with the «ok», counts); after
  the merge it waits for the deploy on Vercel and looks at the real site. When: after the last spec of a series
  (2026-10-12), or spec by spec where its index says so, as `doc/esperienza/` does.
- **The session that implements a spec deletes it**, in the same commit (2026-12-17): the lessons home, every pointer
  rewritten; **the LAST spec of a series takes its whole folder**. The full rule: the guide § Where things are recorded.
- **The outcome of a verification**: `SESSION_NOTES.md` during the session (untracked, deleted by the documents step);
  its outcome one line of `CLAUDE.md` «Latest», the signals in the commit message and the guide.
- **`Draft Release Temp.md`** carries user-visible changes only (owner, 2026-10-10), never that a spec was done (owner,
  2026-10-08) and no private data (owner, 2026-09-20). It **ACCUMULATES until a release is tagged**: a session PREPENDS
  its entries to the existing sections and never rewrites the file from scratch (2026-09-11); **the owner DELETES the
  file when cutting the tag** (2026-09-26). A missing file is recreated from the template in
  `doc/guide/collaudo.md` § Where things are recorded.
- **Impeccable critiques are committed** (since 2026-09-12), written on the fixture, never on the mirror (2026-10-15);
  a snapshot closes only through `polish` (2026-09-13), with `critique-storage close <target> <snapshot-file>` on the
  Windows machine (owner, 2026-10-17). The machines never named (2026-10-19) and the traps of `latest` and `close`:
  `doc/guide/collaudo.md` § Where things are recorded.
- **Do not duplicate project conventions here.** Code and comment conventions live in
  `DEVELOPMENT_GUIDELINES.md` and `COMMENTS.md`, repo-wide patterns and traps in `AGENTS.md`, the
  per-area rules in `doc/guide/<tema>.md`, the aesthetic in `DESIGN.md`, environment and emulators
  in `SETUP.md`. This file holds only the portable standard and its local translation.

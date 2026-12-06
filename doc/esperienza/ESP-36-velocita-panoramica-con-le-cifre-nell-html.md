# ESP-36 — Panoramica arrives with its verdict and its figures in the HTML

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-35 (`implemented`, its cookie seen
> on production) and on ESP-32 (`VerdictStrip` without `onOpen`). Written on 2026-12-05; every `file:line` is
> cited @ a17ae44d. Owner's point 2 (Velocità), move 2; **decisions 64 and 70** (figures in the HTML: Panoramica
> only). The «before» is the photograph `perf/misure/2026-12-05-a17ae44d/` (`tempi-*.json`).

## 1. The problem today (evidence on the code)

- **Panoramica's first figure arrives at 5262 ms on `4g-lento`**, 383 ms after Auth (4879): the answer is a
  summary the server already holds (9.5–19.9 ms of server time), asked only when the code has arrived and Auth
  has resolved (`lib/hooks/useDashboardOverview.ts:30-38`, `enabled: !!userId`). The first paint is at 924 ms.
- **The page cannot run on the server as it is**: it is a client component (`app/dashboard/page.tsx:1,178`)
  under a gate that renders only its fallback there (`components/ProtectedRoute.tsx:47`,
  `app/dashboard/layout.tsx:103-112`), inside a template that starts at `opacity: 0`
  (`app/dashboard/template.tsx:44-56`); its tiles enter from `hidden` (529, 542), its rows are closed by a media
  query that is `false` on the server (`lib/hooks/useMediaQuery.ts:5-6`), its reads take `ownerId` from the SDK
  (180, 207, 273).
- **What does not need any of that is the top of the page**: the header's greeting and date (198–205), the
  verdict (296–314) and the strip (447) are pure functions of the payload and the clock; `PageVerdict` has no
  hook, `VerdictStrip` no media query.
- **The owner an account is looking at lives in `localStorage`** (`contexts/ActiveAccountContext.tsx:62-84`):
  the server cannot know it.

## 2. Goal and acceptance criteria

| Panoramica | Today | Expected | Bound |
| --- | --- | --- | --- |
| First figure, first access, `4g-lento` | 5262 ms | ≈ 1000–1300 ms | ≤ 1500 ms |
| First figure, second access, `4g-lento` | 1005 ms | ≈ 450–650 ms | ≤ 800 ms |
| First figure, first access, `4g-buono` | 1547 ms | ≈ 400–550 ms | ≤ 700 ms |
| First figure, desktop first / second | 183 / 182 ms | ≈ 80–150 ms | ≤ 183 ms |
| First paint (the shell), `4g-lento` first | 924 ms | the same | ≤ 1000 ms |
| The whole page ready, `4g-lento` first | 5262 ms | ≈ Auth (4879): no call left to make | ≤ 5262 ms |

1. With the two cookies of a signed-in browser, the HTML of `/dashboard` holds the header, the verdict and the
   strip of the account being looked at, over the skeleton of the rest. Proof: X1.
2. Without them — no session, a session of someone else, an account the viewer has no grant on, the flag off —
   the HTML is today's wait, and no figure. Proof: U3, X1.
3. The response is `private, no-store`. Proof: X1.
4. When Auth resolves the page takes the place of the stage with the same payload, without a request to
   `/api/dashboard/overview` and without the verdict's first line moving. Proof: U5, X1, phase C.
5. If the SDK has no user, or another one, the stage gives way to the wait and the server session is cleared.
   Proof: U5.
6. Signing out — offline too — leaves a browser to which the server renders nothing. Proof: U7, X1.
7. The verdict, the strip and the header are computed by ONE function for the stage and for the page. Proof: U1.
8. The bounds of the table; `mobile:census` and `mobile:budget` green. Proof: phase A.

## 3. Decisions

**Owner's.** 64, 70.

**Adopted, reversible.**
(a) The HTML carries the TOP of the page — header, verdict, strip — not the page: the tiles need the viewport,
the theme's colours and the SDK. The whole payload travels with it, so the page needs no call when it mounts.
(b) The server renders only for a browser that says, with a cookie it can delete by itself, who is looking at
which account; the server verifies both halves at every request.
(c) The stage shows the verdict whole on a phone (the cut and «Il resto della pagina» arrive with the page).
(d) `/dashboard` becomes a dynamic route; the others stay prerendered. The shell is flushed before the server
reads (a `Suspense` boundary), so its first paint does not wait for the figures.
(e) No fade on the first document render of this route.
(f) The demo is rendered like any account, never cached.

**Overturned.** «A page under `ProtectedRoute` never runs on the server» (doc/guide/shell.md:24-28, 82-88): true
for every route but this one.

## 4. Solution

### 4.1 The first screen as one function — `lib/utils/overviewFirstScreen.ts` (new, pure)

```ts
export function composeOverviewHeader(now: Date, displayName: string | null | undefined): { title: string; date: string };
/* page.tsx 198–204, verbatim, on `getItalyDate(now)` */

export interface OverviewFirstScreen {
  header: { title: string; date: string };
  today: { month: number; year: number; dayOfMonth: number; daysInMonth: number };
  verdictInput: OverviewVerdictInput;
  verdict: ReturnType<typeof buildOverviewVerdict>;
  strip: ReturnType<typeof selectOverviewStrip>;
}

export function composeOverviewFirstScreen(overview: DashboardOverviewPayload, now: Date, displayName: string | null | undefined): OverviewFirstScreen;
/* `today` (238–246, on `getItalyMonthYear(now)` and `getItalyDate(now)`), `savingsRate` (250), `verdictInput`
   (296–313), `verdict` (314), `strip` (447): verbatim. */
```

The page reads its clock once — `const [openedAt] = useState(() => new Date())` — and takes `header`, `today`,
`verdictInput`, `verdict`, `strip` from one memo over this function (the header alone, from
`composeOverviewHeader`, while there is no payload).

### 4.2 The two cookies — `lib/utils/panoramicaSeed.ts` (new, pure), `contexts/ActiveAccountContext.tsx`

```ts
/** Who is looking at which account, said by the browser: `<viewerUid>:<ownerUid>`. A request, never authority. */
export const ACTIVE_ACCOUNT_COOKIE_NAME = 'nwt-active-account';

export function serializeActiveAccount(viewerUid: string, ownerUid: string): string {
  return `${encodeURIComponent(viewerUid)}:${encodeURIComponent(ownerUid)}`;
}

export function parseActiveAccount(value: string | undefined): { viewerUid: string; ownerUid: string } | null {
  if (!value || value.length > 600) return null;
  const parts = value.split(':');
  if (parts.length !== 2) return null;
  try {
    const [viewerUid, ownerUid] = parts.map(decodeURIComponent);
    return viewerUid && ownerUid ? { viewerUid, ownerUid } : null;
  } catch {
    return null;
  }
}

/** What the server hands the page: plain JSON. */
export interface PanoramicaSeed {
  viewerUid: string;
  ownerId: string;
  viewerName: string | null;
  isDemo: boolean;
  /** The server's clock at the render: the stage's «now». */
  renderedAt: number;
  overview: DashboardOverviewPayload;
}

export type SeedStage = 'page' | 'seed' | 'wait';

export function resolveSeedStage(input: {
  seed: PanoramicaSeed | null;
  authSettled: boolean;
  viewerUid: string | null;
  ownerId: string | null;
  /** Auth resolved with a user and the persisted cache restored: what `ProtectedRoute` waits for. */
  gateOpen: boolean;
  /** The seed is in the query cache. */
  seeded: boolean;
}): SeedStage {
  const { seed } = input;
  const matches = !!seed && (!input.authSettled || (seed.viewerUid === input.viewerUid && (input.ownerId === null || input.ownerId === seed.ownerId)));
  if (input.gateOpen && (!matches || input.seeded)) return 'page';
  return matches ? 'seed' : 'wait';
}
```

`ActiveAccountProvider` writes the cookie in an effect on `[authLoading, viewerId, ownerId]` (it reads `loading`
from `useAuth()` beside the user): with both ids, `document.cookie = \`${ACTIVE_ACCOUNT_COOKIE_NAME}=${
serializeActiveAccount(viewerId, ownerId)}; Path=/; Max-Age=1209600; SameSite=Lax${location.protocol ===
'https:' ? '; Secure' : ''}\``; with Auth settled and no viewer, the same name with `Max-Age=0`. Nothing while
Auth is loading. Skipped when `isServerSessionEnabled()` is false.

### 4.3 The server — `lib/server/apiAuth.ts`, `lib/server/panoramicaSeed.ts` (new, `server-only`)

- `apiAuth.ts`: `export async function canAccessAccount(uid: string, ownerUserId: string): Promise<boolean>` — the
  body of `assertCanAccessAccount` from the owner test to `isMember` (72–88); `assertCanAccessAccount` keeps its
  400 and throws its 403 on `false`.

```ts
export async function readPanoramicaSeed(): Promise<PanoramicaSeed | null> {
  if (!isServerSessionEnabled()) return null;
  const jar = await cookies();
  // The browser's own word first: without it nothing is verified and nothing is read.
  const active = parseActiveAccount(jar.get(ACTIVE_ACCOUNT_COOKIE_NAME)?.value);
  if (!active) return null;
  const session = await readServerSession(jar.get(SESSION_COOKIE_NAME)?.value);
  if (!session || session.uid !== active.viewerUid) return null;
  try {
    if (!(await canAccessAccount(session.uid, active.ownerUid))) return null;
    const now = new Date();
    const overview = await getDashboardOverview(active.ownerUid, { now });
    return {
      viewerUid: session.uid,
      ownerId: active.ownerUid,
      viewerName: session.name,
      isDemo: session.isDemo,
      renderedAt: now.getTime(),
      // What the API route sends: JSON, so a date is a string here as it is there.
      overview: JSON.parse(JSON.stringify(overview)) as DashboardOverviewPayload,
    };
  } catch (error) {
    console.error('[panoramicaSeed] The seed could not be read:', error instanceof Error ? error.message : error);
    return null;
  }
}
```

### 4.4 The route — `app/dashboard/page.tsx`, `components/dashboard/overview/PanoramicaPage.tsx`, `PanoramicaClient.tsx`

- Today's page — the whole file, `'use client'` included — moves to
  `components/dashboard/overview/PanoramicaPage.tsx` as `export function PanoramicaPage()`, with § 4.1 applied.
  The same file exports the stage, which shares its class constants:

```tsx
export function PanoramicaSeedStage({ seed }: { seed: PanoramicaSeed }) {
  const first = composeOverviewFirstScreen(seed.overview, new Date(seed.renderedAt), seed.viewerName);
  return (
    <PageContainer>
      <div className="space-y-4">
        <PageHeader label="Panoramica" emblem="panoramica" title={first.header.title} description={first.header.date} />
        <div className={STAGE_WRAPPER_CLASS}>
          <div className={STAGE_CLASS}>
            <div data-stage="verdict" className={cn('pt-1', VERDICT_CELL_CLASS)}>
              <OverviewVerdict verdict={first.verdict} strip={<VerdictStrip figures={first.strip} />} />
            </div>
            <div className={COMPACT_GRID_WRAPPER_CLASS}>
              <TileGridSkeleton verdict={false} />
            </div>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
```

- `components/layout/AuthWaitFallback.tsx` (new): the fallback of `app/dashboard/layout.tsx:104-109`, which the
  layout now imports.
- `components/dashboard/overview/PanoramicaClient.tsx` (new, `'use client'`):

```tsx
export function PanoramicaClient({ seed }: { seed: PanoramicaSeed | null }) {
  const { user, loading } = useAuth();
  const { ownerId } = useActiveAccount();
  const isRestoring = useIsRestoring();
  const queryClient = useQueryClient();
  const [seeded, setSeeded] = useState(false);
  const gateOpen = !loading && !isRestoring && !!user;
  const viewerUid = user?.uid ?? null;
  const stage = resolveSeedStage({ seed, authSettled: !loading, viewerUid, ownerId: ownerId ?? null, gateOpen, seeded });

  // The seed enters the cache BEFORE the page mounts: the page finds it fresh and asks for nothing.
  useEffect(() => {
    if (!seed || seeded || !gateOpen || viewerUid !== seed.viewerUid || ownerId !== seed.ownerId) return;
    queryClient.setQueryData(queryKeys.dashboard.overview(seed.ownerId), seed.overview);
    setSeeded(true);
  }, [seed, seeded, gateOpen, viewerUid, ownerId, queryClient]);

  // The server rendered for someone the SDK does not have: its session goes.
  useEffect(() => {
    if (!seed || loading || viewerUid === seed.viewerUid) return;
    void import('@/lib/utils/serverSessionClient').then((session) => session.clearServerSession());
  }, [seed, loading, viewerUid]);

  if (stage === 'page') return <PanoramicaPage />;
  if (stage === 'seed') return <PanoramicaSeedStage seed={seed!} />;
  return <AuthWaitFallback />;
}
```

- `app/dashboard/page.tsx` (a server component now):

```tsx
import { Suspense } from 'react';
import { AuthWaitFallback } from '@/components/layout/AuthWaitFallback';
import { PanoramicaClient } from '@/components/dashboard/overview/PanoramicaClient';
import { readPanoramicaSeed } from '@/lib/server/panoramicaSeed';

async function SeededPanoramica() {
  return <PanoramicaClient seed={await readPanoramicaSeed()} />;
}

/** The shell and the wait are flushed first; the stage follows in the same response. */
export default function DashboardPage() {
  return (
    <Suspense fallback={<AuthWaitFallback />}>
      <SeededPanoramica />
    </Suspense>
  );
}
```

### 4.5 The gate and the template

- `lib/utils/seededRoutes.ts` (new): `export function isSeededRoute(pathname: string | null): boolean { return
  pathname === '/dashboard'; }`.
- `ProtectedRoute` gains `passThrough?: boolean`: with it the children are rendered whatever the Auth state (the
  route gates itself); the redirect to `/login` is untouched. The layout passes
  `passThrough={isSeededRoute(usePathname())}`.
- `app/dashboard/template.tsx`: a module flag `let documentHydrated = false`, set in an effect; the state read
  once becomes `useState(() => isInsidePageScene() || (!documentHydrated && isSeededRoute(pathname)))` — plain
  children on the document's first render of this route, the fade on every later arrival.

### 4.6 `perf:budget` for a route with no prerendered HTML

`perf/budget.json` gains `"served": ["/dashboard"]`; `scripts/perfBudget.mts` takes `--serve-url=<base>`: for each
served route it fetches `<base><route>` without a session and measures that HTML as it measures a file
(`extractInitialChunks`, gzip of the chunks on disk); a served route with no `--serve-url` is the error «servi
la build (`npm run perf:serve`) e passa `--serve-url=http://localhost:3200`». `compareRoutesToBudget` is
unchanged. The shared figure («(condivisi)») includes the served routes.

## 5. Constraints and traps

- **The gravest failure this spec makes possible is one user's figures served to another.** Three things hold
  it: the response is never cached (X1 reads the header on the production build); the server renders only when
  the session's uid equals the viewer half the browser itself wrote; the owner half is authorised at every
  request by the same test the API routes use.
- **The cookies are never logged**; the error log carries a message, never a payload.
- **`JSON.parse(JSON.stringify(...))`**: a server component hands a `Date` over as a `Date`; the API hands a
  string. The page reads `Date.parse(overview.freshness.updatedAt)` (216).
- **The stage is the only thing rendered on the server.** `PanoramicaPage` still mounts only with the gate
  open: its media queries, its motion and its reads never run before the SDK has a user.
- **`setQueryData` without `updatedAt`**: the seed is of this document; the browser's clock dates it, so a
  server clock ahead or behind cannot make it fresh for longer.
- **No `loading.tsx`** for the route: the boundary in the page is the one that flushes.
- **The emulators answer the server read in a millisecond and never start cold**: the measure proves the
  mechanism; the function's cold start on Vercel is read in phase F.
- **The measure's `auth` mark** («Verifica dell'accesso» left `main`) fires at the stage on this route: the
  figure is `data`, the whole page `ready`.
- **`e2e/shell.boot*.spec.ts`** read `/dashboard` without a session: the same shell, the same wait.
- **A change to what a composed page shows first**: the settled first screen is the same; `mobile:census` and
  `mobile:budget` green.
- **No owner data in fixtures. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/overviewFirstScreen.test.ts` (new) | on an invented payload: the verdict's headline, the strip's figures, `today` at 00:30 Rome of the 1st (the new month), the greeting at 06:59 and 13:00 Rome, a name longer than 20 characters left out | read `new Date()` in place of `now` |
| U2 | `__tests__/panoramicaSeed.test.ts` (new) | `parseActiveAccount`: `a:b` yes; no colon, three parts, an empty half, a bad escape, 601 characters no; the round trip with a uid holding `:`; `resolveSeedStage`: the table — seed and Auth loading → `seed`; settled, same viewer, owner unknown yet → `seed`; another viewer → `wait`, then `page` when the gate opens; another owner → the same; matching and the gate open but not seeded → `seed`; seeded → `page`; no seed → `wait` / `page` | treat an unknown owner as a mismatch |
| U3 | `__tests__/panoramicaSeedServer.test.ts` (new; `next/headers`, the Admin and `getDashboardOverview` mocked) | no active cookie → `null` and no Admin call; a session of another uid → `null`, no overview read; a delegate without a grant → `null`; with it → the owner's payload; the overview throws → `null`; the flag `'false'` → `null`; a `Date` in the payload arrives a string | drop the uid comparison |
| U4 | `__tests__/assertCanAccessAccount.test.ts` (unchanged) + cases on `canAccessAccount` | the owner without a read; a member yes; a stranger no | — |
| U5 | `__tests__/panoramicaClient.test.tsx` (new, `dom`; `PanoramicaPage` stubbed) | a seed and Auth loading → the headline and the strip, no «Verifica dell'accesso»; Auth settles with no user → the wait and one `clearServerSession`; with another uid → the wait, then the page, the cache untouched; with the seed's → `setQueryData` once and the page only after it | mount the page before seeding |
| U6 | `__tests__/protectedRoute.test.tsx` (new, `dom`) | `passThrough` renders the children while Auth loads and still pushes `/login` when it settles with no user; without it, today's fallback | redirect only when not `passThrough` |
| U7 | `__tests__/activeAccountCookie.test.tsx` (new, `dom`) | the cookie is written when viewer and owner are known, rewritten on a switch, removed when Auth settles with no user, untouched while Auth loads | remove it while loading |
| U8 | `__tests__/perfBudget.test.ts` (case added) | a served route's row is compared like a prerendered one; a served route without its HTML is `not-in-build` | — |
| X1 | `e2e/overview.seeded.spec.ts` (new) | signed in, the session cookie awaited: `request.get('/dashboard')` answers `cache-control` with `private` and `no-store`, the fixture's verdict headline and a euro figure; without cookies, with the session alone, with the active cookie of another uid → no euro figure, the wait; in the page with the Auth lookup held: the headline over the skeleton, no hydration error (`expectCleanHydration`), no request to `/api/dashboard/overview`; released → the tiles, the same headline at the same `y`; «Esci» → `request.get('/dashboard')` has no figure | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build` (the route list
shows `/dashboard` as `ƒ`, every other dashboard route as before). Detached: `npm run perf:build`, `perf:serve`,
`npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`; the measure's script, on `develop`
first and on the branch after, `--step=times --runs=3 --profiles=desktop,4g-lento,4g-buono
--scenarios=primo,secondo --surfaces=panoramica,patrimonio --label=esp-36-prima|esp-36-dopo` (the `primo`
scenario signs in, waits for the session cookie, then measures the navigation): the table of § 2 in the folder's
`README.md`. `mobile:census` + `mobile:budget` green. B. `npx playwright test e2e/overview e2e/panoramica
e2e/shell.boot e2e/auth e2e/freshness`, headless, in the app's Terminal panel (`e2e/overview` covers the phone
and the tablet specs and the new `overview.seeded`). C.
A throwaway Playwright script on the production build with JavaScript OFF: screenshots of `/dashboard` at 390,
768, 1024 landscape and 1440, in two themes and one costume — the header, the verdict and the strip are
readable; with JavaScript on, `4g-lento`: a film of the stage giving way to the page (the headline does not
move); a grant written with the Admin SDK: the delegate's HTML holds the owner's verdict, and the wait once the
grant is removed; the browser offline, «Esci», online again: the HTML has no figure. D. The impeccable detector
on the stage at the four widths. E. Keyboard: before Auth the stage holds no control that does nothing — the
strip's cells are text. F. **The owner, on the Vercel preview with the demo account**, then after the merge
with his own: the figures are on screen before the menu answers; in the browser's tools the document's «waiting
for server response», warm and after fifteen idle minutes, written in the measure's `README.md`. G. Throwaway
scripts deleted; processes stopped by PID; the grant removed.

## 8. Putting it into service

No rules, no index, no migration. PR `develop` → `main` only after ESP-35 has been on production long enough
for the owner's devices to hold the cookie. The rollback is `NEXT_PUBLIC_SERVER_SESSION=false` and a redeploy:
the route stays dynamic and renders the wait, as today.

## 9. Documentation

- `doc/guide/panoramica.md` — the stage, the seed, the two cookies, what the server verifies; § Files; § Per-page
  blind spots: the verdict whole on a phone until the page lands; the function's cold start.
- `doc/guide/shell.md` — the seeded route: the gate's `passThrough`, the template, «a page never runs on the
  server» with its one exception. `doc/guide/server.md` — `readPanoramicaSeed`, `canAccessAccount`.
- `doc/guide/account-condiviso-demo.md` — the active-account cookie; the demo rendered, never cached.
- `doc/guide/velocita.md` — the served routes of `perf:budget`, the row, the Registro (`/dashboard` leaves the
  prerendered list). `doc/guide/prima-schermata.md` — nothing moves; said.
- AGENTS.md — «A page with the user's figures in its HTML»: the three guards of § 5, one sentence each.
- CLAUDE.md — «Latest» replaced; the Shell line («prerendered, before Firebase Auth resolves») gains the
  exception. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 36 to `implemented`, with the measured afters.

## 10. Declared out of scope

- Any other page in the HTML (decision 70); the tiles of Panoramica in the HTML.
- `cacheComponents` / partial prerendering; a `proxy.ts`.
- Cookie authentication for an API route (ESP-35 § 5).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-36-velocita-panoramica-con-le-cifre-nell-html.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/panoramica.md e doc/guide/shell.md (per intero), doc/guide/server.md,
  doc/guide/account-condiviso-demo.md, doc/guide/stati.md, doc/guide/prima-schermata.md,
  doc/guide/velocita.md, doc/guide/e2e-playwright.md, la spec ESP-35 e il README di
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

Tre cose PRIMA di scrivere codice. Uno: controlla che ESP-35 e ESP-32 siano `implemented`
nell'indice § 6 e chiedimi se ho visto il cookie in produzione. Due: `npm run perf:build` e `npm run
perf:budget -- --dist=.next-perf` su develop, e la misura del «prima» con lo script della
fotografia: tieni l'output. Tre: di' che giorno del mese è oggi in Italia (il censimento gira dal 5
al penultimo giorno) e ricordati che la misura occupa la macchina: dimmi quando stai per lanciarla,
niente altro in esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, un pezzo alla volta, con `npx tsc --noEmit` dopo ognuno: la
prima schermata come funzione sola, con la pagina che la chiama e U1 (§ 4.1) — a questo punto `npx
playwright test e2e/overview` deve essere verde senza toccare una spec —, i due cookie con U2 e U7
(§ 4.2), il server con U3 e U4 (§ 4.3), lo spostamento della pagina, lo stadio, il client e la route
con U5 (§ 4.4), il gate e il template con U6 (§ 4.5), `perf:budget` per la route servita con U8 (§
4.6), X1; poi la misura del § 7 A, i documenti del § 9 e la riga 36 di doc/esperienza/README.md § 6
a `implemented` con i dopo misurati. OGNI test Vitest del § 6 va visto rosso con la sua mutazione
prima di tenerlo. Un blocco che la spec dice «verbatim» si sposta senza riscriverlo. La fase F la
faccio io: prima sull'anteprima con l'account demo, poi col mio dopo il merge.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: la risposta di /dashboard non porta `private` e `no-store` sulla build di
produzione; l'HTML mostra una cifra senza i due cookie, o con il cookie attivo di un altro uid;
un'altra route della dashboard diventa dinamica; la prima riga del verdetto si sposta quando arriva
la pagina, a qualunque larghezza; compare un errore di idratazione; la pagina fa una chiamata a
/api/dashboard/overview appena montata; il primo paint su 4g-lento supera 1000 ms; un limite del § 2
non è rispettato; una voce di perf/mobile-budget.json si muove; nella mia fase F il documento a
freddo aspetta il server più di 2 secondi (decido io se tenerla); una spec di e2e/overview o
e2e/shell.boot diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).
```

Model: **Opus 5.5**, effort **medium** — the first page rendered with a user's figures: security
(who the server renders for, never cached), the shell's gate and a performance bound, together.
Estimated size: L (≈ 16 files of code, 8 Vitest files, 1 E2E spec, two measure chains, 8 guides).

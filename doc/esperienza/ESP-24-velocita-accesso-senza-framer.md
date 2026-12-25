# ESP-24 — Accesso e Registrazione enter with CSS: the form is on screen at the first paint, without `framer-motion`

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-23 (its `staticRouteTo` helper and its
> lowered ceilings). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2 (Velocità),
> move 1 «less code at open». The «before» is the photograph `perf/misure/2026-12-05-a17ae44d/`
> (`composizione.txt`, `tempi-4g-lento.json`).

## 1. The problem today (evidence on the code)

- **`/login` and `/register` are invisible until they hydrate.** `components/auth/AuthShell.tsx` wraps the
  eyebrow and the verdict, the form and the secondary link in three `motion` elements inside a
  `motion.div … initial="hidden" animate="visible"` (47–71); `cardItem`'s hidden state is `opacity: 0, y: 16`
  (`lib/utils/motionVariants.ts`, 45–52), so the prerendered HTML carries `opacity:0` inline and the page shows
  nothing until React runs. `tempi-4g-lento.json`, `login`, first visit: first contentful paint 948 ms (the
  hairline and the theme picker), largest contentful paint 4272 ms, hydrated 3762 ms.
- **The same import is the only thing that puts `framer-motion` on the two pages**: 57.1 KB gz of `/login`'s
  479.2 (`composizione.txt`; 479.1 in `budget.txt`; the family `framer-motion`, which folds in `motion-dom` and `motion-utils`; about
  1.2 of it is the root's `MotionConfig` and stays). A walk of the static imports from `app/login/page.tsx` and
  `app/register/page.tsx` finds `framer-motion` in `AuthShell.tsx` (5) and nowhere else.
- The animation is one staggered rise: 16 px, 0.4 s, ease-out-quart `(0.25, 1, 0.5, 1)`, 50 ms before the first
  block and 80 ms between blocks (`motionVariants.ts`, 37–52).

## 2. Goal and acceptance criteria

The same rise, drawn by the stylesheet: it starts when the HTML is parsed, not when React hydrates, and the two
pages stop loading `framer-motion`.

| | Today | Expected |
| --- | --- | --- |
| `/login` initial JS (KB gz), measured on 2026-12-25 | 308.3 | ≈ 253 |
| `/register` initial JS (KB gz), measured on 2026-12-25 | 309.3 | ≈ 254 |
| `/login` ceiling → after `--write` | 315 | ≈ 259 |
| `/register` ceiling → after `--write` | 316 | ≈ 260 |
| `/login` largest contentful paint, `4g-lento`, measured on 2026-12-25 | 3304 ms | ≤ its first contentful paint + 700 ms (≈ 1650) |
| `/login` hydrated, `4g-lento`, measured on 2026-12-25 | 2778 ms | ≈ 2420 ms |

1. `AuthShell` imports nothing from `framer-motion`; its three blocks carry the class `auth-rise` and their
   delay; the prerendered HTML has no inline `opacity`. Proof: U1, U2.
2. With `prefers-reduced-motion: reduce` nothing moves and everything is visible at once. Proof: phase C.
3. The end state is pixel-identical to today's at 390 and 1440, light and dark. Proof: phase C.
4. `/login` and `/register` lose at least 50 KB gz (the 1.2 KB of the root's `MotionConfig` is an estimate no
   file of the photograph measures: below 50 the session stops and asks); their two ceilings drop with
   `--write`, no other entry moves. Proof: phase A.
5. The largest contentful paint of `/login` on `4g-lento` is within 700 ms of its first contentful paint.
   Proof: phase A (the photograph's script).

## 3. Decisions

**Owner's.** None beyond the series' rules.

**Adopted, reversible.**
(a) CSS keyframes, with the reduced-motion guard as a media query — the form the stylesheet already uses for
its own entrances (`app/globals.css`, 1189, 1204). `doc/guide/motion.md` (12) says reduced motion comes from
the one `MotionConfig` «with no separate CSS media queries»: that sentence is about `framer-motion`'s
animations and gains the exception.
(b) The same numbers as the variants: 16 px, 400 ms, `cubic-bezier(0.25, 1, 0.5, 1)`, delays 50, 130, 210 ms.
(c) `firebase/auth` stays a static import on the public pages: measured (30.6 KB gz, about 200 ms of hydration
on `4g-lento`), not chosen — the SDK is what redirects a signed-in visitor (`app/login/page.tsx`, 46–50) and
loading it on demand only moves the cost to the click on «Accedi» (index, «misurate, scartate»).
(d) The landing keeps `framer-motion`: `app/page.tsx`, `composition-bar.tsx`, `ring-chart.tsx` and
`segmented-pill.tsx` use it for the tiles it shows.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The stylesheet (`app/globals.css`, beside the other entrances, after line 1228)

```css
/* The entrance of Accesso and Registrazione (components/auth/AuthShell.tsx): the rise framer-motion
   drew until 2026-12 — 16px, 400ms, ease-out-quart, 80ms between blocks — started by the parser, so
   the form is on screen before the page hydrates. `both` holds the first frame during the delay. */
@keyframes auth-rise {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: no-preference) {
  .auth-rise {
    animation: auth-rise 400ms cubic-bezier(0.25, 1, 0.5, 1) both;
    animation-delay: var(--auth-rise-delay, 0ms);
  }
}
```

### 4.2 `components/auth/AuthShell.tsx`

Lines 5 and 9 go. The four `motion` elements become plain elements:

```tsx
import type { CSSProperties, ReactNode } from 'react';

/** The delay of each block of the entrance: 50ms, then 80ms apart (the stagger of the old variants). */
const riseDelay = (index: number): CSSProperties => ({ '--auth-rise-delay': `${50 + index * 80}ms` }) as CSSProperties;

// …
<div className="flex w-full max-w-[420px] flex-col">
  <div className="auth-rise flex flex-col gap-3" style={riseDelay(0)}>
    <p className={TILE_EYEBROW_CLASS}>Net Worth Tracker</p>
    <PageVerdict verdict={verdict} ariaLabel={verdictAriaLabel} />
  </div>

  <div className="auth-rise mt-6 flex flex-col" style={riseDelay(1)}>
    {children}
  </div>

  <p className="auth-rise mt-4 text-sm text-muted-foreground" style={riseDelay(2)}>
    {/* the question and the link, unchanged */}
  </p>
</div>
```

The header comment's paragraph on reduced motion (30–33) is rewritten: the entrance is the stylesheet's
(`auth-rise`, `app/globals.css`) and its guard is the media query there; the root `MotionProvider` no longer
has anything to govern on these two pages.

## 5. Constraints and traps

- **No `opacity: 0` outside the keyframe**: the class alone must leave the block visible, or a visitor with
  reduced motion (no animation) sees nothing.
- **`animation-fill-mode: both`**: without it the blocks flash at full opacity during their delay.
- **A re-render must not restart the rise**: the class and the delay are constants; nothing keys the blocks.
- **`PageVerdict` and `ThemePicker` are untouched**; `motionVariants.ts` keeps `cardItem` and
  `staggerContainer` (the dashboard uses them).
- **`perf:budget -- --write` only lowers**, once, on the build that is committed. `perf:serve` is stopped by PID
  before every `perf:build`.
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/authShell.test.tsx` (new, jsdom; `ThemePicker` mocked to `null`) | the eyebrow's block, the children's block and the footer paragraph each have the class `auth-rise` and `--auth-rise-delay` `50ms`, `130ms`, `210ms`; no element of the shell has an inline `opacity` or `transform` | wrap the children's block in `motion.div variants={cardItem} initial="hidden"` again |
| U2 | `__tests__/authPagesOffMotion.test.ts` (new; `staticRouteTo` from `__tests__/staticImportGraph.ts`) | `staticRouteTo('framer-motion', 'app/login/page.tsx')` and `…'app/register/page.tsx'` are `null` | import `motion` in `AuthShell.tsx` |

## 7. Verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest twice, under `TZ=Europe/Rome` and under `TZ=UTC`, `npx knip`, `npm run build`. As a long run
(WORKFLOW.md § 2): `npm run perf:build`, `npm run perf:budget -- --dist=.next-perf --top=40` (`/login` and
`/register` at least 50 KB gz below the «before» taken on `develop` at the start of the session; every other route
unchanged ± 1), `npm run perf:budget -- --dist=.next-perf --write` (only the entries of `/login` and `/register` are
kept from the write; any other entry it lowered is restored by hand from `develop`); emulators +
`npm run e2e:seed:census` + `perf:serve` (the script signs in as the census fixture once before measuring, even on
the public pages), then `perf/misure/2026-12-05-a17ae44d/misura.mjs` copied into the new folder
`perf/misure/<date>-<commit>/` (index § 7, C27) and the copy run: `node perf/misure/<date>-<commit>/misura.mjs
--step=times --runs=3 --profiles=4g-lento,desktop --scenarios=primo --surfaces=login,register --label=esp-24`; a
`README.md` in the new folder with the table of § 2, before → after. B. `npx playwright test e2e/shell.boot
e2e/theme.egeo e2e/theme.orbita e2e/theme.costume` (the specs that open `/login` signed out) and the six auth setups
(`npx playwright test --project=setup --project=setup-degraded --project=setup-analisi --project=setup-centri
--project=setup-split --project=setup-hof`), headless, in the app's Terminal panel: every setup signs in through the
form. C. A throwaway Playwright script on the production build (:3200) at 390 and 1440, light and dark: a screenshot
of `/login` and `/register` 1.5 s after load compared with the same on `develop` (identical; `develop`'s are taken
at the start of the session, on the `perf:build` of the «before», before the first edit; the tablet is not shot: the
420px column is the same); a screenshot at 150 ms with JavaScript DISABLED in the context (the verdict is already
visible: the rise does not wait for React); with `reducedMotion: 'reduce'` a screenshot of the 420px column (the
theme picker excluded: it marks its choice only after hydration) taken at the first paint equals the same column at
1.5 s. D. `npx impeccable detect` on the two pages. E. Keyboard: Tab reaches the first field at once; the focus ring
is not clipped by the rise. F. **Before and after** (obligation 5): `/login` at 390 × 844 on the emulator build, the
pair taken at the same instant after the navigation — after, the form is already there. G. Throwaway scripts and
screenshots deleted; emulators and servers stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/motion.md` (12) — the exception: the entrance of the two auth pages is CSS (`auth-rise`), with its
  own `prefers-reduced-motion` query, because it must run before hydration; § Files gains `app/globals.css ›
  auth-rise`.
- `doc/guide/accesso-registrazione.md` (15) — the entrance, its numbers, «visible before hydration»; the test.
- `doc/guide/velocita.md` — a row on top of the table «Le sessioni della velocità (2026-12)», with the
  folder of the measure.
- AGENTS.md § Motion (660) — «no separate CSS media queries» gains «(the entrance of the two auth pages excepted:
  CSS `auth-rise` with its own `prefers-reduced-motion` query, doc/guide/motion.md)».
- DESIGN.md — nothing (no rule names the entrance). CLAUDE.md — «Latest» replaced. README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 24 to `merged`, with the measured after.

## 10. Declared out of scope

- `firebase/auth` on demand on the public pages → measured, not chosen (adopted (c)).
- `framer-motion` on the landing → not planned (adopted (d)).
- `LazyMotion`/`m` across the app → measured, discarded (≤ 31 KB gz, against `doc/guide/motion.md`, 30–31).

## 11. How it is implemented

`/implementa doc/esperienza/ESP-24-velocita-accesso-senza-framer.md`

Model: **Sonnet 5.5**, effort **medium** — one component and one stylesheet block in one area, with a measure
at the end. Estimated size: S (2 files of code, 2 tests, one measure chain, 3 guides and AGENTS.md).

Oltre ai passi del comando, questa spec chiede:

Leggi doc/guide/motion.md e doc/guide/accesso-registrazione.md (per intero), doc/guide/velocita.md
(il ratchet) e il README di perf/misure/2026-12-05-a17ae44d/ PRIMA di scrivere codice.

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-23 sia unita (il suo file non è più in
doc/esperienza/) e che `lib/firebase/auth.ts` e `__tests__/staticImportGraph.ts` (con
`staticRouteTo`) esistano; poi `npm run perf:build` e `npm run perf:budget -- --dist=.next-perf` su
develop: è il tuo «prima», tieni l'output. Due: la misura occupa la macchina — dimmelo in una riga
quando la lanci, senza aspettare risposta; niente altro in esecuzione, le porte libere, la catena
con `corsa.mjs` (WORKFLOW.md § 2).

Implementa la spec così com'è scritta, nell'ordine: il foglio di stile (§ 4.1), AuthShell (§ 4.2),
U1 e U2, poi la misura del § 7 A con `--write` una volta sola alla fine, i documenti del § 9 e la
riga 24 di doc/esperienza/README.md § 6 a `merged` con il dopo misurato. OGNI test nuovo del § 6 va
visto rosso con la sua mutazione prima di tenerlo. Il codice del § 4 è già scritto nella spec:
copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: /login o /register perdono meno di 50 KB gz; un'altra route cambia di più di
1 KB; il largest contentful paint di /login su 4g-lento supera di oltre 700 ms il suo first contentful
paint; lo stato finale delle due pagine non è identico a quello di develop; con JavaScript spento il
verdetto non è visibile a 150 ms; con il moto ridotto qualcosa resta invisibile; un setup di
autenticazione della suite E2E non trova più il modulo.

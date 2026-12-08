# ESP-22 — A green base: the five weight ceilings and the two first-screen surfaces that are red on `develop`

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on nothing; it is the FIRST spec of the
> whole series to run (every other spec closes on `perf:budget` and `mobile:budget` green). Written on
> 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2 (Velocità); decisions 68, 69, 72. The
> «before» is the photograph `perf/misure/2026-12-05-a17ae44d/` (`budget.txt`, `mobile-budget.txt`).

## 1. The problem today (evidence on the code)

`perf:budget` and `mobile:budget` are both red on `develop` @ a17ae44d, so no session can tell its own weight
from the weight it found.

- **`perf:budget`: five routes over their ceiling** (`perf/misure/2026-12-05-a17ae44d/budget.txt`):

  | Route | Measured (KB gz) | Ceiling | Over by |
  | --- | --- | --- | --- |
  | `/dashboard/settings` | 741.9 | 730 | 11.9 |
  | `/dashboard/assets/compravendita` | 604.3 | 602 | 2.3 |
  | `/dashboard/allocation/piano` | 687.0 | 686 | 1.0 |
  | `/dashboard/assets` | 765.4 | 765 | 0.4 |
  | `/login` | 479.1 | 479 | 0.1 |

  **Since 2026-12-07 `/dashboard/settings` reads 743.3 against a ceiling of 732** (over by 11.3; decision 147):
  the session of the period's risk-free rate ran before this one, added 1.4 KB gz, 1.3 of the route's own code
  («Risk-free di riferimento» in Allocazione) and 0.1 in the shared chunk (the method note that scrolls inside
  itself), and raised the ceiling by 2 with the owner's OK — its row is the
  first of the register. The photograph and the table above are @ a17ae44d; the import of the next bullet is
  unchanged, still worth ≈ 12; of the other routes, the ten that share the method note's chunk read the photograph's value
  plus 0.1 (`/dashboard/assets` 765.5, `/dashboard/assets/compravendita` 604.4, `/` 527.0 on its ceiling of 527),
  `/dashboard/performance` 664.8 under its 666, the rest the photograph's.
  **After the session of 2026-12-07 on the allocation and the demo** (decision 148; the targets' validation and
  rename, the quote's time on Patrimonio's rows, a fund of several classes moved whole by the plans) the five
  read, on a COLD build of both sides the same day (`develop` @02cff13f → that session):

  | Route | `develop` | After | Ceiling | Over by |
  | --- | --- | --- | --- | --- |
  | `/dashboard/settings` | 743.2 | 746.5 | 736 (was 732) | 10.5 |
  | `/dashboard/assets/compravendita` | 604.4 | 604.8 | 602 | 2.8 |
  | `/dashboard/allocation/piano` | 687.0 | 687.6 | 687 (was 686) | 0.6 |
  | `/dashboard/assets` | 765.5 | 767.1 | 767 (was 765) | 0.1 |
  | `/login` | 479.1 | 479.3 | 479 | 0.3 |

  The three ceilings went up by that session's own growth and the routes stay red; the import of the next bullet
  is unchanged, still worth ≈ 12. Three routes green on `develop` took a new ceiling within 1 KB (`/` 528,
  Assistente 766, Allocazione 620) and are green. Wherever this spec says 743.3 or 732 for Impostazioni, read
  746.5 and 736; the photograph and the first table stay @ a17ae44d.
  **After the session of 2026-12-08 on the Consulente's supervisor** the review date of an applied plan lives in
  `lib/utils/adviceReviewDate.ts`, and Allocazione and the plan's path no longer load the Consulente's sentences:
  `/dashboard/allocation/piano` reads 683.6 — GREEN under its 687 — and `/dashboard/allocation` 618.1 under 623
  (the register's first row). Four routes stay red, at the values of the table above: Impostazioni, Compravendita,
  Patrimonio, Login. Wherever this spec lists Piano among the red routes or raises its ceiling «687 → 688», there is
  nothing left to raise: measure it again and leave the row out.

  The last row of the register (`doc/guide/velocita.md` § Registro dei tetti alzati) is dated 2026-12-04, the
  day of #672, but it belongs to #668 (71becc2c) and covers `/dashboard/assets` only; #672 (13b4bc4b, parent
  ea37046e) has no row.
- **Impostazioni's 12 KB is one import.** `components/settings/RealEstateDefaultsTile.tsx` (13) takes
  `CategoryField` from `components/assets/compravendita/fields.tsx`; since 13b4bc4b that module also holds
  `SeriesStartField`, which imports `firstDateOf` from `lib/utils/realEstateOperationPlan.ts` (fields.tsx, 14)
  and two labels from `lib/utils/realEstateOperationNarrative.ts` (15): the plan and the narrative of
  Compravendita ride into Impostazioni's first load. `CategoryField` (74–119) and its two helpers (63–68) use
  neither.
- **Compravendita's 2.3 KB is its own code** (#672: the rows in calendar, `scheduledEffects`, the tick «L'ultimo
  giorno di ogni mese»). Owner, decision 68: the ceiling goes to 605.
- **`mobile:budget`: six lines red** (`mobile-budget.txt`):

  | Surface @ viewport | Metric | Measured | Ceiling |
  | --- | --- | --- | --- |
  | `patrimonio-andamento` @ 390 | `screens` | 1.4 | 1.26 |
  | `patrimonio-andamento` @ 768 | `screens` | 1.05 | 1 |
  | `patrimonio-andamento` @ 768 | `figuresAboveFold` | 9 | 8 |
  | `patrimonio-andamento` @ 768 | `figuresOutsideVerdict` | 9 | 8 |
  | `patrimonio-andamento` @ 1024 | `screens` | 1.17 | 1.09 |
  | `cashflow-budget` @ 390 | `screens` | 1.84 | 1.83 |

  Andamento grew with the pill «Strumenti | Classi» (DATI-13, 42d9f2cc), shipped on the last day of November,
  when the census does not run: `doc/guide/patrimonio-andamento.md` (64) records the re-measure as owed.
  `cashflow-budget` @ 390 has already moved on unchanged code: the entry's own `raisedBy` and the fixture
  table (`doc/guide/prima-schermata-misure.md`, 198) record 1.81 → 1.83, put down to the change of reference
  machine (2026-10-15); that the code since b54788f6^ does not move it is what § 4.4 shows; its readings on
  unchanged code on other days (1,81 · 1,83 · 1,86 · 1,84) are the day's drift. The tab's code was last touched
  by b54788f6 (2026-12-02).

## 2. Goal and acceptance criteria

Both budgets close green on `develop` with the smallest honest change: one import cured, four ceilings and two
surfaces registered by hand with their reason, nothing tightened.

1. `RealEstateDefaultsTile` no longer loads Compravendita's plan or narrative: `CategoryField` lives in a module
   of its own that imports neither. Proof: U1; phase A (`/dashboard/settings` ≤ 736 with the ceiling untouched: 736 since decision 148, § 1).
2. `perf/budget.json`: Compravendita 605; Piano, Patrimonio and `/login` at the first integer that passes, each
   within 1 KB of today's ceiling; every raise with a `raisedBy` of its own and ONE row in the register. Proof:
   phase A (`perf:budget` green).
3. The weights are proven to be #672's: the same build of its parent (ea37046e) on the same checkout the same
   day is green on all five routes. Proof: phase A (the two outputs kept in SESSION_NOTES.md, the figures in the
   register row).
4. `perf/mobile-budget.json`: the five red metrics of `patrimonio-andamento` at the session's measure,
   `cashflow-budget` @ 390 `screens` at 1.86; each with its reason concatenated in `raisedBy`; one entry in the
   register of widened entries; in the fixture table the row «Cashflow › Budget» rewritten from the file and
   a NEW row «Patrimonio › Andamento» added from it (the table has none today). Proof: phase A
   (`mobile:budget` green).
5. No other ceiling and no other entry moves; no `--write`, no `--tighten`. Proof: phase A
   (`git diff perf/budget.json perf/mobile-budget.json`: 4 routes and 4 surface × viewport entries changed,
   nothing else).

## 3. Decisions

**Owner's.** 68 — Compravendita's ceiling goes 602 → 605 (its own code, above 1 KB: his OK). 69 — Andamento's
entries widen to what the census reads (the pill is a choice already made). 72 — `cashflow-budget` @ 390
`screens` widens to 1.86, the highest value the entry has read on unchanged code, after the drift is shown on
a commit that precedes the tab's last change.

**Adopted, reversible.**
(a) Impostazioni is cured, not raised: the cut is one file.
(b) No re-export of `CategoryField` from `fields.tsx`: two importers change their path. A re-export would leave
the cure to the bundler's tree-shaking.
(c) Piano, Patrimonio and `/login` rise by hand within the 1 KB the rule allows without asking
(`doc/guide/velocita.md` § Il ratchet); ESP-23 and ESP-25 lower two of them again with `--write`.
(d) Nothing is tightened here: `--write` and `--tighten` would move dozens of cells and hide which ones this
session owned.
(e) The figure metrics of Andamento that read BELOW their ceiling today (390: 4 / 2 against 8 / 4) stay as they
are.

**Overturned.** Decision 69's second half («Budget@390 … non si tocca») by decision 72.

## 4. Solution

### 4.1 The order of the session

1. From `develop`, clean tree: the session branch. `npm run perf:build`, then
   `npm run perf:budget -- --dist=.next-perf --top=40` → the five reds of § 1 (±0.3 KB, on a cold build: `rm -rf .next-perf` first; `/dashboard/settings` at 746.5, not the photograph's 741.9 — the second table of § 1). Keep the output.
   Compravendita above 605 stops the session (decision 68 is for 605).
2. `git switch --detach ea37046e` (the tree is clean: nothing to stash), `npm run perf:build`,
   `npm run perf:budget -- --dist=.next-perf --top=40` → expected green on every route. Keep the output.
   `git switch -` back to the session branch. This build and the one of § 4.4 step 2 use the branch's
   `node_modules`: between b54788f6^ and a17ae44d `package.json` does not change and `package-lock.json` moves
   development dependencies only.
3. The cut of § 4.2, U1, then `perf:build` + `perf:budget`: `/dashboard/settings` ≤ 736.
4. The ceilings of § 4.3, `perf:budget` green.
5. The census chain of § 4.4 on `develop`'s code (the branch's build of step 3 serves it) and on b54788f6^,
   then § 4.5, `mobile:budget` green.
6. The documents of § 9.

### 4.2 `CategoryField` in its own module

New file `components/assets/compravendita/CategoryField.tsx` — the code moves verbatim from `fields.tsx`
(63–119), with the imports only it uses:

```tsx
'use client';

/**
 * A category or one of its subcategories, among the categories of the allowed types. A module of its
 * own because Impostazioni mounts it too (components/settings/RealEstateDefaultsTile.tsx): it must
 * import nothing of Compravendita's plan or narrative, or Impostazioni's first load carries them
 * (+12 KB gz, measured on 2026-12-05 — __tests__/compravenditaCategoryField.test.ts).
 */

import type { ExpenseCategory, ExpenseType } from '@/types/expenses';
import { EXPENSE_TYPE_LABELS } from '@/types/expenses';
import type { CategoryChoice } from '@/types/realEstateOperation';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PATH_FIELD_HEIGHT_CLASS } from '@/components/ui/path-fields';

const SUB_SEPARATOR = '::';
const encodeChoice = /* fields.tsx:64, verbatim */;
const decodeChoice = /* fields.tsx:65–68, verbatim */;

export function CategoryField(/* fields.tsx:74–119, verbatim */) {}
```

`components/assets/compravendita/fields.tsx` keeps `DateField` and `SeriesStartField` and loses lines 63–119 and
the imports only they used (11–13 and 19); its header comment says «the date fields» and points at
`CategoryField.tsx` for the picker. `components/assets/compravendita/CompravenditaScreens.tsx` (38) imports
`{ DateField, SeriesStartField } from './fields'` and `{ CategoryField } from './CategoryField'`.
`components/settings/RealEstateDefaultsTile.tsx` (13) imports from
`'@/components/assets/compravendita/CategoryField'`. The comment of `components/ui/path-fields.tsx` (6) names
the two files.

### 4.3 The four ceilings (`perf/budget.json`, by hand)

For each route: `initialJsGzKB` to the new value and a NEW sentence in front of the `raisedBy` it has
(«<new>. Prima: <the old text, untouched>», the file's own form). The figures are the session's; the ones below
are the photograph's and stand if the session reads the same.

| Route | Ceiling | The new sentence (Italian, as the file is) |
| --- | --- | --- |
| `/dashboard/assets/compravendita` | 602 → 605 | «Compravendita con la data futura e la serie a fine mese (#672, 2026-12-04, doc/guide/compravendita.md): codice proprio della route — le righe in calendario, gli effetti in attesa sull'immobile, la spunta «L'ultimo giorno di ogni mese» — 601,5 → 604,3 KB gz, ea37046e contro develop @<sha>, stessa macchina (Windows, Node 24, perf:build), stesso giorno; tetto 602 → 605, OK del proprietario 2026-12-05 (doc/guide/velocita.md § Registro dei tetti alzati)» |
| `/dashboard/allocation/piano` | 686 → 687 | «#672 (2026-12-04): `MoneyField`, l'importo scritto all'italiana nei percorsi guidati — 685,6 → 687,0 KB gz, ea37046e contro develop @<sha>, stessa macchina, stesso giorno; tetto 686 → 687, entro 1 KB, registrato il <data> (doc/guide/velocita.md § Registro dei tetti alzati)» |
| `/dashboard/assets` | 765 → 766 | «#672 (2026-12-04): <la causa letta come dice il paragrafo qui sotto> — 764,7 → 765,4 KB gz, ea37046e contro develop @<sha>, stessa macchina, stesso giorno; tetto 765 → 766, entro 1 KB, registrato il <data> (doc/guide/velocita.md § Registro dei tetti alzati)» |
| `/login` | 479 → 480 | «#672 (2026-12-04): <la causa letta come dice il paragrafo qui sotto> — <before> → 479,1 KB gz, ea37046e contro develop @<sha>, stessa macchina, stesso giorno; tetto 479 → 480, entro 1 KB, registrato il <data> (doc/guide/velocita.md § Registro dei tetti alzati)» |

**Since decision 148** the ceilings this table starts from are Piano 687 and Patrimonio 767, and the first integer that
passes is 688 and 768 (687.6 and 767.1 today): the two rows read «687 → 688» and «767 → 768», each still within 1 KB;
the sentence for #672 stays as written, with its own pair of measures.

The cause in the sentences of Patrimonio and `/login` is read off the two outputs of § 4.1 (both run with
`--top=40`): the route's total and the «(condivisi)» row, parent against develop. If the shared row grows, the
sentence says so with its two figures («il condiviso cresce di <x> KB gz (<a> → <b>)»); if it does not, the
sentence reads «nessun codice nuovo sulla route: Turbopack ridivide i chunk» (the file's own form). The module
of #672 named is one that `git diff ea37046e a17ae44d --stat -- components lib` shows AND that the route imports
(a grep of its importers); a chunk is never named by its hash, which changes with its content. For Piano the
diff already names it: `components/allocation/piano/PianoScreens.tsx` takes `MoneyField` from
`components/ui/path-fields.tsx`, which since #672 imports `lib/utils/italianAmount.ts`.

### 4.4 The census, twice the same day

The chain runs detached and is followed as WORKFLOW.md § 3 says; nothing else runs meanwhile.

1. Emulators up; `npm run perf:serve` on the build of § 4.1 step 3; `npm run e2e:seed:census`;
   `npm run mobile:census -- --email=census@example.com`; `npm run mobile:budget` → the six reds of § 1, at the
   day's values. Keep the output.
2. Stop `perf:serve` by PID. `git switch --detach b54788f6^`, `npm run perf:build`, `npm run perf:serve`, the
   same census and `mobile:budget`: read `cashflow-budget` @ 390 `screens`. `git switch -`, `git stash pop`,
   stop `perf:serve`, `npm run perf:build` again (the build of the branch must be the one left behind),
   `npm run perf:serve`, then `npm run mobile:census -- --email=census@example.com` once more on the branch's
   build: `.mobile-census/last-run.json` holds only the LAST run, and the `mobile:budget` of § 4.5 and of phase
   A must read the branch's, not b54788f6^'s.
3. The two runs read the SAME `screens` on `cashflow-budget` @ 390: the code that last changed the tab does not
   move it; the spread across days is the entry's earlier readings, not this measure (the day-N / day-N+1 proof
   of `doc/guide/prima-schermata.md` stays open). The two values go in the register entry.

### 4.5 The two surfaces (`perf/mobile-budget.json`, by hand)

`patrimonio-andamento`: 390 `screens`; 768 `screens`, `figuresAboveFold`, `figuresOutsideVerdict`; 1024
`screens` — each to the value read at § 4.4 step 1 (the photograph: 1.4 · 1.05, 9, 9 · 1.17). In front of each
of the three entries' `raisedBy`, joined by «; » as the file does:
«<data>: la pill «Strumenti | Classi» (DATI-13, 42d9f2cc, 2026-11-30) fra il verdetto e LA tessera, misurata
il primo giorno che il fixture accetta; proprietario, 2026-12-05: le voci al misurato».

`cashflow-budget` @ 390: `screens` 1.83 → 1.86. In front of its `raisedBy`:
«<data>: la deriva del giorno del mese — <v1> su develop e <v2> su b54788f6^ lo stesso giorno, stessa macchina;
la voce ha letto 1,81, 1,83, 1,86 (2026-11-11) e 1,84 a codice fermo; proprietario, 2026-12-05: il tetto a 1,86».

## 5. Constraints and traps

- **`perf:serve` is stopped before every `perf:build`**, by the PID that listens on :3200; no `pkill` on
  Windows.
- **`git switch --detach` only on a clean tree**: § 4.1 step 2 comes before the first edit; for § 4.4 step 2 the
  session's edits are put aside with `git stash push -u` and taken back with `git stash pop` after
  `git switch -`. Never `git checkout -- <file>`.
- **A raise needs a `raisedBy` different from the entry's previous one** (`lib/utils/perfBudget.ts`, 138–142):
  the new sentence goes in front, the old text stays after «Prima:».
- **The census runs from day 5 to the second-to-last day of the month.**
- **`.next-perf` left behind is the branch's plain build**, not the parent's.
- **No owner data. No dependency upgrade. No `npm audit fix`.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/compravenditaCategoryField.test.ts` (new; reads the two source files as text, the way `__tests__/vercelConfig.test.ts` reads its file) | `components/assets/compravendita/CategoryField.tsx` has no import specifier containing `realEstateOperationPlan`, `realEstateOperationNarrative` or `./fields`; `components/settings/RealEstateDefaultsTile.tsx` imports `CategoryField` from `@/components/assets/compravendita/CategoryField` and nothing from `compravendita/fields` | (1) point `RealEstateDefaultsTile` back at `compravendita/fields`; (2) add `import { firstDateOf } from '@/lib/utils/realEstateOperationPlan';` to `CategoryField.tsx` — each turns it red on its own |

The budgets are the tests of everything else: phase A.

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`;
`perf:budget -- --dist=.next-perf` green; `mobile:budget` green;
`git diff perf/budget.json perf/mobile-budget.json` shows 4 routes and 4 entries changed and nothing else in
them. B. `npx playwright test e2e/assets.compravendita e2e/settings` headless while working (the picker in both
places), then `npm run test:e2e` whole, once, after the census of § 4.4 and before the commit is asked for
(WORKFLOW.md § 3), in the app's Terminal panel. C. A throwaway Playwright script on the
emulator: Impostazioni › the tile of Compravendita's defaults and one Compravendita screen with a category
picker, a screenshot each, the picker opens and lists the categories. D. Nothing to detect (no visual change).
E. Nothing new for the keyboard. F. The owner: none — say «pronto» with the two budget outputs. G. Throwaway
scripts and screenshots deleted; emulators and servers stopped by PID; `node ~/.claude/processi-collaudo.mjs`
counts 0.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/velocita.md` § Registro dei tetti alzati — ONE row on top, dated the session's day, routes
  «/dashboard/assets/compravendita · /dashboard/allocation/piano · /dashboard/assets · /login», the four «da →
  a» with the measured pairs, PR «La base verde», and in «Perché»: #672 did not close on `perf:budget`;
  the parent green and `develop` red on the same machine the same day; Impostazioni cured without a raise
  (746,5 → the session's figure), with the import named.
- `doc/guide/velocita.md` — a new section «## Le sessioni della velocità (2026-12)» after § Registro dei tetti
  alzati: a table | data | sessione | superficie e profilo | prima → dopo (mediana di 3) | cartella della misura
  |, with one row, the photograph (2026-12-05, «La fotografia», `perf/misure/2026-12-05-a17ae44d/`). ESP-23…36
  add a row each. Nothing this session writes in the guide links to `doc/esperienza/`: the folder is deleted at
  the series' last retirement.
- `doc/guide/velocita.md`, the paragraph «Lasciati stare, senza una spec che li prenda» (52–56) — replaced by:
  «**Misurati il 2026-12-05** (`perf/misure/2026-12-05-a17ae44d/`, `composizione.txt`): il modulo di Firestore
  (103,5 KB gz, con `re2js` 41,2 che ne dipende) sta nel grafo del root layout per quattro catene di import e
  `/login` non fa una sola richiesta a Firestore — lo toglie la sessione che porta Firestore fuori dal root
  layout (§ Le sessioni della velocità); `radix-ui` è scosso bene dall'albero (5,2 KB gz su `/login`, 25–36
  sulle pagine, di circa 89 installati); `date-fns` con il locale e `date-fns-tz` pesa 12,1 (il locale 4,4);
  papaparse 6,1. Le ultime tre sono misurate e scartate: nessuna sessione le prende.»
- `doc/guide/prima-schermata-misure.md` § Registro delle voci allargate — one entry on top, «**`<data>:
  Patrimonio › Andamento e Cashflow › Budget a 390`**», with the machine, the two commits of § 4.4, the values
  before → after of the six metrics and the two reasons; § Il fixture — the row «Cashflow › Budget»
  rewritten from the JSON, the previous values in its first cell as the table does, and a new row «Patrimonio ›
  Andamento» added from it (first measure 2026-11-29, from the register's entry).
- `doc/guide/patrimonio-andamento.md` (64) — the blind spot «was not re-measured» becomes «re-measured on
  <date>: 390 `screens` 1,26 → <v>, …», pointing at the register.
- `doc/guide/prima-schermata.md` § Per-page blind spots — «The daily archive's reads were not censused on the
  day they shipped» becomes «censused on <date> on `develop` (no first screen moved by the archive: the register
  entry of doc/guide/prima-schermata-misure.md)» when the census of § 4.4 step 1 reads red only the six lines of
  § 1; a seventh red line is a stop of § 11.
- `doc/guide/compravendita.md` § Files — `fields.tsx` (`DateField`, `SeriesStartField`) and `CategoryField.tsx`
  (the picker, a module of its own because Impostazioni mounts it).
- CLAUDE.md — «Latest» replaced. DESIGN.md, README.md, AGENTS.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 22 to `implemented`.

## 10. Declared out of scope

- Lowering any ceiling → ESP-23 onward, each with its own measure.
- A gate that runs `perf:budget` on every PR → not planned (no CI in this repo; the closing checklist of
  WORKFLOW.md is the rule #672 skipped).
- Making the Budget tab's first screen independent of the day of the month → not planned (decision 72 took the
  ceiling instead).
- Tightening the entries that read below their ceiling → the reference machine's next `--tighten`.
- Measuring an «after» with `perf/misure/2026-12-05-a17ae44d/misura.mjs` (C27) → not here: this spec moves no
  weight for speed, its after is the two budgets; the script is the photograph's, taken in the planning session,
  and ESP-23 is the first to read it.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-22-velocita-base-verde.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/velocita.md (per intero: il ratchet, il registro), doc/guide/prima-schermata.md e
  doc/guide/prima-schermata-misure.md (§ Registro delle voci allargate, § Il fixture),
  doc/guide/patrimonio-andamento.md e il README di perf/misure/2026-12-05-a17ae44d/ PRIMA di lanciare
  una misura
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

Due cose PRIMA di scrivere codice. Uno: di' che giorno del mese è oggi in Italia — il censimento gira
solo dal 5 al penultimo giorno: fuori da quella finestra la sessione non si può chiudere, dimmelo e
fermati. Due: la misura occupa la macchina — dimmi quando stai per lanciarla, niente altro in
esecuzione, le porte libere, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, nell'ordine del § 4.1: la misura di develop e quella del
genitore ea37046e PRIMA di ogni modifica; il taglio di CategoryField (§ 4.2; U1) e Impostazioni sotto
736 senza alzare il tetto (736 dalla decisione 148: § 1); i quattro tetti a mano (§ 4.3); il censimento due volte lo stesso giorno
(§ 4.4), poi una terza corsa sulla build del branch (last-run.json tiene solo l'ultima: mobile:budget
deve leggere quella del branch) e le due superfici a mano (§ 4.5); i documenti del § 9 e la riga 22 di
doc/esperienza/README.md § 6 a `implemented`. U1 va visto rosso con la sua mutazione prima di tenerlo.
Nessun `--write`, nessun `--tighten`. `perf:serve` si ferma per PID prima di ogni `perf:build`; alla
fine `.next-perf` è la build piana del branch.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: il genitore ea37046e è rosso su una delle cinque route (è la macchina, non
#672); Compravendita legge più di 605; dopo il taglio Impostazioni resta sopra 736; Piano, Patrimonio o /login passano solo con un
tetto più di 1 KB sopra quello di oggi; una route o una voce che il § 1 non nomina è rossa; le due
corse del censimento leggono valori DIVERSI su cashflow-budget a 390 (allora è il codice, non il
giorno); cashflow-budget a 390 legge più di 1,86; una voce di patrimonio-andamento legge più di quanto
dice il § 4.5 per oltre 0,03 schermate.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F non c'è: dimmi «pronto» con i due output dei
budget). Un branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si
committa. A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).
```

Model: **Opus 5.5**, effort **medium** — performance: two budgets, two detached builds of older commits, four
ceilings and four entries registered by hand under the ratchet's rules. Estimated size: S (4 files of code, 1
test, 2 JSON files, 4 guides; about an hour of machine for the two chains).

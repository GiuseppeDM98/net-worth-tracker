# ESP-31 — Patrimonio prints its verdict after two reads, the tiles after the other three

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-25 (the page's dialogs on demand: the
> same file). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2 (Velocità), move 1
> «the first screen waits only for what it shows». The «before» is the photograph
> `perf/misure/2026-12-05-a17ae44d/` (`tempi-4g-lento.json`).

## 1. The problem today (evidence on the code)

- **«Posizioni» waits for five reads before it prints anything**: assets, the overview, the snapshots, the
  ledger's meta, the loans' instalments (`app/dashboard/assets/page.tsx:642-645`). The instalments are a
  waterfall: their read needs the debts' ids, which come from the assets (385–389).
- **The verdict and the strip read two of the five.** `buildPatrimonioVerdict` takes the overview and counts
  derived from the assets (464–482); the strip is `selectPatrimonioStrip({ gains, cash })` (679), both from the
  assets (430, 432). The snapshots feed the Δ columns (434), the meta the trade affordances (253), the
  instalments the «Mutuo» tiles (391–428).
- On `4g-lento` the first figure is printed 8594 ms after navigation, 2892 ms after Auth (5702). The overview's
  own page prints 383 ms after Auth; a page with one read (Hall of Fame) 1482 ms.
- `doc/guide/patrimonio.md` (121) states the rule being changed: «Posizioni waits for every query its tiles
  read».

## 2. Goal and acceptance criteria

| | Today | Expected | Bound |
| --- | --- | --- | --- |
| Patrimonio, first figure, `4g-lento`, first visit | 8594 ms | ≈ 7200 ms | at least 300 ms earlier, median of 3 |
| The tiles | 8594 ms | unchanged (± the run's spread) | not later than 300 ms |

1. With the assets and the overview read and any of the other three pending, the page shows the header, the tab
   bar and the verdict in its place on the stage, over the grid's skeleton. Proof: U1, X1.
2. When the three land, the grid replaces the skeleton and the strip appears under the verdict; the verdict does
   not move (`boundingBox()` equal before and after at 1440 and at 390). Proof: X1.
3. No tile is ever drawn with a read still pending: no «registro non attivo», no empty Δ column. Proof: X1.
4. The overview failed or missing: the notice in the verdict's place, as today, once the assets are read.
   Proof: U1.
5. Andamento's gate is unchanged. Proof: `e2e/assets.andamento*.spec.ts`.
6. The first figure is at least 300 ms earlier on `4g-lento`; if it is not, the change is not committed and the
   index records the move as «misurata, scartata» with the two numbers. Proof: phase A.

## 3. Decisions

**Owner's.** None beyond the series' rules.

**Adopted, reversible.**
(a) Two stages for the page, not a state per tile: the answer first, then the grid whole. A tile with its own
pending state would be five new states to design and test for the same first figure.
(b) The strip arrives with the tiles: its cells open sections that do not exist yet.
(c) The threshold of the series (300 ms on `4g-lento`) decides whether this spec is kept: the photograph's
analog (−1.4 s) is an upper bound, because the three slower reads still share the link.

**Overturned.** `doc/guide/patrimonio.md:121` — «Posizioni waits for every query its tiles read» becomes «the
verdict waits for the assets and the overview; the grid for every query its tiles read».

## 4. Solution

### 4.1 `lib/utils/patrimonioStages.ts` (new)

```ts
/**
 * What «Posizioni» can show, from what has been read (2026-12): the verdict needs the assets and the
 * overview; the grid needs every query its tiles read — a tile is never drawn on a read still pending
 * (a cold ledger meta would flash «registro non attivo», a cold snapshot read empty Δ columns).
 */
export type PatrimonioStage = 'loading' | 'verdict' | 'ready';

export interface PatrimonioReads {
  loadingAssets: boolean;
  loadingOverview: boolean;
  loadingSnapshots: boolean;
  loadingLedgerMeta: boolean;
  loadingMortgage: boolean;
}

export function resolvePatrimonioStage(reads: PatrimonioReads): PatrimonioStage {
  if (reads.loadingAssets || reads.loadingOverview) return 'loading';
  if (reads.loadingSnapshots || reads.loadingLedgerMeta || reads.loadingMortgage) return 'verdict';
  return 'ready';
}
```

### 4.2 `app/dashboard/assets/page.tsx`

- 642–645:

```ts
  const stage = resolvePatrimonioStage({ loadingAssets, loadingOverview, loadingSnapshots, loadingLedgerMeta: isLedgerMetaLoading, loadingMortgage });
  const waiting = activeTab === 'andamento' ? loadingAssets || loadingSnapshots : stage === 'loading';
  const gridPending = activeTab === 'posizioni' && stage === 'verdict';
```

  The comment above them is rewritten to say the two stages. ESP-25's `usePreloadWhenIdle(ASSET_DIALOGS, …)`
  takes `!waiting && !gridPending`.
- In the «posizioni» panel (the stage of 751–778): `PageVerdict` gets `strip={gridPending ? null : <VerdictStrip
  … />}` and `restCollapse={gridPending ? undefined : sections.collapse(VERDICT_REST_SECTION)}`.
- The grid's wrapper (779 to its closing tag) is rendered only when `!gridPending`; in its place, while
  `gridPending`: `<div className={overviewUnavailable ? undefined : COMPACT_GRID_WRAPPER_CLASS}><TileGridSkeleton
  verdict={false} cells={SKELETON_CELLS} /></div>`.
- `headerActions` (the page's «Aggiungi» and the others): unchanged — they need the assets only.

## 5. Constraints and traps

- **Every hook of the page already runs before the early return**: the change adds none after it.
- **The stage wrappers stay the same in both stages** (`STAGE_WRAPPER_CLASS`, `STAGE_CLASS`,
  `VERDICT_CELL_CLASS`): they are what keeps the verdict still when the grid lands; the tablet's landscape stage
  (`stageRef`, 513) measures the same node.
- **`sections` (`useMobileSections`, 505) is computed in both stages**; only its use by the verdict waits.
- **The verdict's view-transition name** exists once per panel, as today.
- **A change to what a composed page shows first**: `mobile:census` and `mobile:budget` green — the settled
  first screen is the same, so no entry moves; if one does, stop.
- **`RowActionsHold queries={[assetsQuery]}`** wraps both stages.
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/patrimonioStages.test.ts` (new) | the 32 combinations of the five flags: `loading` whenever assets or overview load; `verdict` when they are in and any other loads; `ready` only with all five in | return `'ready'` when only the snapshots load |
| X1 | `e2e/patrimonio.stages.spec.ts` (new; a gate of its own, `page.route` on the Firestore channel modelled on `e2e/cashflow.reread-hold.spec.ts:49-54`, that holds only the requests of the snapshots, the ledger meta and the instalments — told apart by the collection path in the request's body — and lets the assets and the overview through) | held: the verdict's headline and a euro figure are visible, the grid's skeleton is `aria-busy`, no text «registro non attivo», no strip; released: the tiles, the strip at 390; the verdict's `boundingBox()` unchanged across the release at 1440 and at 390 | — |
| X2 | `e2e/assets*.spec.ts` (Andamento included), `e2e/patrimonio.tablet.spec.ts`, `e2e/mobile-composition.patrimonio*.spec.ts` (unchanged) | green | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached, on
`develop` first and then on the branch, the same day, same machine: `npm run perf:build`, emulators +
`perf:serve` + `e2e:seed:census` + `misura.mjs --step=seed`,
`node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo --surfaces=patrimonio,panoramica --out=perf/misure/<date>-<commit> --label=esp-31-prima|esp-31-dopo`,
`--step=unseed`; criterion 6 on the two medians; a `README.md` with the table of § 2. `npm run perf:budget --
--dist=.next-perf` (nothing to write). `mobile:census` + `mobile:budget` green. B. `npx playwright test
e2e/assets e2e/patrimonio`, headless, in the app's Terminal panel. C. A throwaway Playwright script on the
`4g-lento` throttle: screenshots at the verdict and at the grid, at 390, 768, 1024 landscape and 1440 — the
verdict in the same place; the overview's request failed (`route.abort`) → the notice, then the grid on the live
assets. D. The impeccable detector on the intermediate stage at 390 and 1440. E. Keyboard: the tab order in the
intermediate stage is header actions → tabs → verdict; a screen reader hears the verdict once (the section is
not re-mounted when the grid lands). F. The owner on his phone, on the emulator build: Patrimonio opened cold.
G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec — or no commit at all, if
criterion 6 fails (then only the index's line and the measure's folder are committed, with the owner's OK).

## 9. Documentation

- `doc/guide/patrimonio.md` (121) — the two stages, as in § 3 «Overturned»; § Files — `patrimonioStages.ts`.
- `doc/guide/stati.md` — «loading» in two stages as a named case, with Patrimonio as its example.
- `doc/guide/velocita.md` — the row. `doc/guide/e2e-playwright.md` — X1.
- CLAUDE.md — «Latest» replaced. AGENTS.md, DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 31 to `implemented` with the measured after, or to «misurata,
  scartata» with the two numbers.

## 10. Declared out of scope

- A pending state per tile (Δ columns, «Mutuo», the ledger's affordances).
- A server summary for Patrimonio: its verdict already reads the overview's.
- Previdenza, Rendimenti, Cashflow, FIRE gates: decision 65 («misurato, non scelto»).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-31-velocita-patrimonio-verdetto-con-due-letture.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/patrimonio.md, doc/guide/stati.md e doc/guide/prima-schermata.md (per intero),
  doc/guide/velocita.md, doc/guide/e2e-playwright.md e il README di perf/misure/2026-12-05-a17ae44d/
  PRIMA di scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-25 sia `implemented` nell'indice § 6. Due:
questa spec si tiene solo se la misura la giustifica (criterio 6): il «prima» lo misuri tu su
develop lo stesso giorno, sulla stessa macchina, con lo script della fotografia. Di' che giorno del
mese è oggi in Italia (il censimento gira dal 5 al penultimo giorno) e ricordati che la misura
occupa la macchina: dimmi quando stai per lanciarla, niente altro in esecuzione, la catena staccata
e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, nell'ordine: la misura del «prima» su develop (§ 7 A),
`lib/utils/patrimonioStages.ts` con U1 (§ 4.1), la pagina (§ 4.2), X1, la misura del «dopo»; se la
prima cifra arriva almeno 300 ms prima su 4g-lento, i documenti del § 9 e la riga 31 di
doc/esperienza/README.md § 6 a `implemented`; se no, fermati e chiedimi (criterio 6). OGNI test
Vitest del § 6 va visto rosso con la sua mutazione prima di tenerlo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: la prima cifra su 4g-lento arriva meno di 300 ms prima (la mossa diventa
«misurata, scartata»: decido io se committare solo la misura); il verdetto si sposta quando arriva
la griglia, a qualunque larghezza; un riquadro si disegna con una lettura ancora in corso; una voce
di perf/mobile-budget.json si muove; una spec di e2e/assets o e2e/patrimonio diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).
```

Model: **Opus 5.5**, effort **medium** — the page's state rule changes, on the stage shared by
phone, tablet and desktop, and the spec is kept or dropped on a measure.
Estimated size: M (2 files of code, 1 Vitest file, 1 E2E spec, two measure chains, 4 guides).

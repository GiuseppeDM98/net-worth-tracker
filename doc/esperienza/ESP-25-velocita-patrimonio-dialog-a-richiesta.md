# ESP-25 — Patrimonio's five dialogs load when they are needed

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-22 (a green base) and ESP-23 (its
> `staticRouteTo` helper). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2
> (Velocità), move 3 «load only when needed». The «before» is the photograph
> `perf/misure/2026-12-05-a17ae44d/` (`budget.txt`, `tempi-4g-lento.json`).

## 1. The problem today (evidence on the code)

- **Patrimonio's first load carries the code of five dialogs nobody has opened.** `app/dashboard/assets/page.tsx`
  imports `AssetDialog`, `TransactionDialog`, `AssetMovementsDialog`, `TaxCalculatorModal` and
  `CashAccountDialog` statically (133–137). Together they are the route's only importers of zod,
  react-hook-form and vaul: 106.6 KB gz of its 765.4 — the modules of the first load that only these five
  reach, computed in the planning session on the analyzer's export and scaled as `composizione.json` scales the
  route (the largest families: `components/assets` 41.4, zod 32.9, react-hook-form 9.9, vaul 7.5,
  `components/ui` 5.5; each dialog alone is far less — 24.2, 13.2, 5.9, 2.5, 1.6 — because they share most of
  it). The proof of the after is the route's weight read by `perf:budget`, not this figure. It is the heaviest
  route but Cashflow and Storico.
- **All five are already rendered only when open**: `assetDialog.mounted && <AssetDialog` (1007–1017),
  `cashDetail.asset && <CashAccountDialog` (1019–1030), `tradeAsset &&`, `movementsAsset &&`, `taxAsset &&`
  (1032–1036). The triggers are the page's and the tiles'.
- On `4g-lento` Patrimonio hydrates at 5702 ms (`tempi-4g-lento.json`, first visit); the fit across the 18
  surfaces is 6.61 ms per KB gz of initial JS.
- The repo has the pattern: `components/ui/lazy-component.tsx` (`lazyComponent`, `usePreloadWhenIdle`),
  `components/pension/lazyPensionDialogs.tsx` (Previdenza, 688 → 621 KB gz on 2026-12-04), and the rule for
  charts and tabs in AGENTS.md (314–325). No rule is written for dialogs.

## 2. Goal and acceptance criteria

| | Today | Expected |
| --- | --- | --- |
| `/dashboard/assets` initial JS (KB gz) | 765.4 | ≈ 659 |
| Ceiling | 768 (ESP-22, 2026-12-09) | ≈ 672 after `--write` |
| Hydrated / Auth, `4g-lento` | 5702 ms | ≈ 5000 ms |

1. The page's static imports reach none of the five dialog modules. Proof: U1.
2. The dialogs' chunks are not in the page's first JavaScript; they arrive while the page is idle, after its
   data; a dialog opened before that still opens. Proof: X1.
3. Every dialog opens, closes, returns the focus and plays its exit as today. Proof: phase B (the specs that
   open them), phase C.
4. `/dashboard/assets` loses at least 90 KB gz; the ceiling drops with `--write`. Proof: phase A.
5. The rule «a dialog on demand» is written in AGENTS.md. Proof: § 9.

## 3. Decisions

**Owner's.** None beyond the series' rules.

**Adopted, reversible.**
(a) One module `components/assets/lazyAssetDialogs.tsx` for the five, as Previdenza has one for its two.
(b) The dialogs stay rendered only while needed (the page's own conditions) and are preloaded while idle once
the page's data is in (`usePreloadWhenIdle(…, !waiting)`): a preload started during the Firestore wait competes
with the first figures (AGENTS.md, 316–321).
(c) `fallback={null}`: a dialog whose chunk has not arrived shows nothing until it does; the trigger stays
pressed-looking for that instant only on a first visit over a slow link, before the idle preload. A chunk that
fails to load (a dropped link, a deploy that renamed the chunks while the tab was open) leaves the dialog absent
and the trigger without effect until the page is reloaded — `lazyComponent` retries at the next mount only; the
idle preload makes it rare, and `doc/guide/patrimonio.md` § Per-page blind spots records it. The preload runs on
a failed read too (`!waiting` is true there): an error is rare and the cost is network on a page that stands
still.
(d) zod stays in the prefetch of other routes (Assistente and Piano import it): not this spec's.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `components/assets/lazyAssetDialogs.tsx` (new)

```tsx
'use client';

/**
 * Patrimonio's five dialogs, each a chunk of its own (2026-12, doc/guide/velocita.md): together they
 * were 107 KB gz of the page's first load — the only zod, react-hook-form and vaul on the route — for
 * something nobody had opened yet. The page renders each only while it is needed and preloads all five
 * once its data is in (`ASSET_DIALOGS`), so the code is there before a button is pressed.
 */

import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyAssetDialog = lazyComponent(() => import('./AssetDialog').then((module) => module.AssetDialog));
export const LazyTransactionDialog = lazyComponent(() => import('./TransactionDialog').then((module) => module.TransactionDialog));
export const LazyAssetMovementsDialog = lazyComponent(() => import('./AssetMovementsDialog').then((module) => module.AssetMovementsDialog));
export const LazyTaxCalculatorModal = lazyComponent(() => import('./TaxCalculatorModal').then((module) => module.TaxCalculatorModal));
export const LazyCashAccountDialog = lazyComponent(() => import('./CashAccountDialog').then((module) => module.CashAccountDialog));

/** Module-level, for `usePreloadWhenIdle`: the effect runs once. */
export const ASSET_DIALOGS = [LazyAssetDialog, LazyTransactionDialog, LazyAssetMovementsDialog, LazyTaxCalculatorModal, LazyCashAccountDialog] as const;
```

### 4.2 `app/dashboard/assets/page.tsx`

- Lines 133–137 become one import of the five `Lazy*` and `ASSET_DIALOGS` from
  `@/components/assets/lazyAssetDialogs` (`usePreloadWhenIdle` is already imported at 142).
- Right before `if (waiting) {` (642): `usePreloadWhenIdle(ASSET_DIALOGS, !waiting);` — after the declaration
  of `waiting` (638–641), before the early return, so the hook order never changes.
- At 1007–1036 each `<XDialog …>` becomes `<LazyXDialog fallback={null} …>` with the same props and the same
  condition in front.
- The page imports no type from the five files today, and adds none.

### 4.3 The probe (`e2e/chunkProbe.ts`)

Two entries in `CHUNK_SIGNATURES` and their exported constants, `ASSET_DIALOG_SIGNATURE =
CHUNK_SIGNATURES.assetDialog.text` and `TRANSACTION_DIALOG_SIGNATURE = CHUNK_SIGNATURES.transactionDialog.text`:

```ts
/** Patrimonio's dialogs, loaded on demand since 2026-12 (components/assets/lazyAssetDialogs.tsx). */
assetDialog: { text: 'Titoli azionari quotati in borsa', module: 'components/assets/AssetDialog.tsx' },
transactionDialog: { text: 'Il rateo non può essere negativo', module: 'components/assets/TransactionDialog.tsx' },
```

`__tests__/chunkSignatures.test.ts` holds both as it holds every entry.

## 5. Constraints and traps

- **No value import from the five files anywhere on the page's static graph**: a helper or a constant taken from
  a dialog's module keeps the whole module in the first load. If U1 finds one, the helper moves to a module of
  its own (the dialog imports it back).
- **The hook before the early return** (`if (waiting)`), or React sees a different hook order between renders.
- **`AssetDialog`'s exit and focus return are the page's** (`assetDialog.mounted`, `onExitComplete`,
  `returnFocusTo`, 1011–1021): unchanged.
- **The other importers of these dialogs** are not touched and do not change weight: Allocazione › Accumulo
  (`PortafoglioModelloTile.tsx:66` → `AssetDialog`, `QuestoMeseTile.tsx:68` → `TransactionDialog`, both inside
  the on-demand `AccumuloTab`); Registra's proposal card already loads `TransactionDialog` and `AssetDialog` on
  demand (`TradeProposalCard.tsx:72-73`).
- **`perf:budget -- --write` only lowers**, once, on the build that is committed; `perf:serve` is stopped by PID
  before every `perf:build`.
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/lazyDialogs.test.ts` (new; `staticRouteTo` of `__tests__/staticImportGraph.ts`) | from `app/dashboard/assets/page.tsx` no static route reaches `components/assets/AssetDialog.tsx`, `TransactionDialog.tsx`, `AssetMovementsDialog.tsx`, `TaxCalculatorModal.tsx`, `CashAccountDialog.tsx` | import `AssetDialog` statically in the page |
| U2 | `__tests__/chunkSignatures.test.ts` (unchanged code) | the two new entries: the text is in the named module and in no other module of ours | set `transactionDialog.text` to a string `TransactionDialog.tsx` does not carry |
| X1 | `e2e/bundle.lazy.spec.ts` (one test added) | on `/dashboard/assets`: no script of the document at `DOMContentLoaded` carries `assetDialog`'s or `transactionDialog`'s signature; with `assetDialog`'s chunk held (`holdChunks`, navigation with `waitUntil: 'domcontentloaded'`) and the verdict visible, «Aggiungi asset» pressed → no dialog → released → the dialog opens once on «Che cosa vuoi aggiungere?» (Passo 1 di 2) with the focus inside it (`held()` > 0); in a second page without holding, both signatures arrive with no click (the idle preload) | call `usePreloadWhenIdle(ASSET_DIALOGS, false)` (the no-click arrival turns red); import `AssetDialog` statically (the `DOMContentLoaded` absence turns red) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf --top=40` (the route at least 90 KB gz under the
«before» taken on `develop` at the start of the session; no other route above its ceiling),
`npm run perf:budget -- --dist=.next-perf --write` (the diff of `perf/budget.json` is the `/dashboard/assets`
entry alone, its `raisedBy` dropped with the lowering; any other line the write changed is put back by hand
before the commit and named to the owner); emulators + `perf:serve` + `e2e:seed:census`;
`perf/misure/2026-12-05-a17ae44d/misura.mjs` copied into the new folder `perf/misure/<date>-<commit>/` (index
§ 7, C27) and the copy run: `--step=seed`, then
`node perf/misure/<date>-<commit>/misura.mjs --step=times --runs=3 --profiles=4g-lento --scenarios=primo --surfaces=patrimonio,panoramica --label=esp-25`
(`panoramica` is the control), `--step=unseed`; a `README.md` in the new folder with the table of § 2.
`mobile:census` + `mobile:budget` green. B. `npx playwright test e2e/assets e2e/patrimonio e2e/bundle.lazy
e2e/cashflow.mortgage`, headless, in the app's Terminal panel (`cashflow.mortgage` opens `AssetDialog` from a
Patrimonio row). C. A throwaway Playwright script on the production build with the
network throttled to the `4g-lento` profile: «Aggiungi asset» pressed the moment the verdict appears — the dialog
opens when its chunk lands, once, with the focus in it; then each of the other four opened from its trigger,
closed with Esc, the focus back on the trigger. D. Nothing to detect (no visual change). E. Keyboard: each
trigger with Enter and Space; Esc closes; the focus returns. F. The owner, in the 390 × 844 window the session opens on the emulator (WORKFLOW.md § 2; his
phone cannot reach emulators bound to 127.0.0.1):
add an asset, register a trade, open a cash account. G. Throwaway scripts deleted; emulators and servers
stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- AGENTS.md, after the lazy rule (314–325) — **«A dialog on demand»**: a dialog's code is not part of a page's
  first load: a `lazy<Area>Dialogs.tsx` module exports it through `lazyComponent`; the page renders it only
  while it is needed, with `fallback={null}`, and preloads the module's array with
  `usePreloadWhenIdle(ARRAY, <the page's data is in>)`; nothing but types is imported from the dialog's own
  file; held by `__tests__/lazyDialogs.test.ts`, `e2e/bundle.lazy.spec.ts` and the route's ceiling.
- `doc/guide/patrimonio.md` § Files — `lazyAssetDialogs.tsx`; § Per-page blind spots — «a dialog opened in the
  first instant of a first visit on a slow link appears when its code lands»; «a dialog whose code failed to
  load opens only after a reload».
- `doc/guide/dialog.md` — the rule, pointing at AGENTS.md.
- `doc/guide/velocita.md` — a row on top of the table «Le sessioni della velocità (2026-12)», with the
  folder of the measure.
- `doc/guide/e2e-playwright.md` — the new test of `bundle.lazy.spec.ts` and the two signatures.
- CLAUDE.md — «Latest» replaced. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 25 to `implemented`, with the measured after.

## 10. Declared out of scope

- Cashflow's, Impostazioni's and the other pages' dialogs → ESP-26, ESP-27, ESP-28.
- The verdict of Patrimonio with two reads → ESP-31.
- zod out of the prefetch → not planned (Assistente and Piano keep it).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-25-velocita-patrimonio-dialog-a-richiesta.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/patrimonio.md e doc/guide/dialog.md (per intero), doc/guide/velocita.md (il
  ratchet), doc/guide/e2e-playwright.md e il README di perf/misure/2026-12-05-a17ae44d/ PRIMA di
  scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-22 e ESP-23 siano implementate e ritirate
(le loro righe non sono più nell'indice § 6 e il ritiro è nel git log di develop); poi `npm run perf:build` e `npm run perf:budget -- --dist=.next-perf` su develop: è
il tuo «prima», tieni l'output. Due: di' che giorno del mese è oggi in Italia (il censimento gira dal
5 al penultimo giorno) e ricordati che la misura occupa la macchina: dimmi quando stai per lanciarla,
niente altro in esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, nell'ordine: il modulo dei cinque (§ 4.1), la pagina (§ 4.2),
U1, le due firme (§ 4.3) e X1, poi la misura del § 7 A con `--write` una volta sola alla fine, i
documenti del § 9 e la riga 25 di doc/esperienza/README.md § 6 a `implemented` con il dopo misurato.
OGNI test nuovo del § 6 va visto rosso con la sua mutazione prima di tenerlo. Il codice del § 4 è
già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: U1 trova un import di valore da uno dei cinque file che non sia quello della
pagina; la route perde meno di 90 KB gz; un'altra route sale sopra il suo tetto; un dialog aperto
appena compare il verdetto non si apre, o si apre due volte; il fuoco non torna sul pulsante che lo
ha aperto; una spec di e2e/assets o e2e/patrimonio diventa rossa.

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

Model: **Sonnet 5.5**, effort **medium** — one page, a pattern the repo already has, a measure at the end.
Estimated size: S (2 files of code, 1 Vitest file, 1 E2E test, one measure chain, 4 guides).

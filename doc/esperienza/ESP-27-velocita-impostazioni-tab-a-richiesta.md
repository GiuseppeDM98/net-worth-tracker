# ESP-27 — Impostazioni loads the tab it shows

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-22 (Impostazioni back under its
> ceiling) and ESP-25 (`__tests__/lazyDialogs.test.ts`, the walker). Written on 2026-12-05; every `file:line` is
> cited @ a17ae44d. Owner's point 2 (Velocità), move 3 «load only when needed». The «before» is the photograph
> `perf/misure/2026-12-05-a17ae44d/` (`budget.txt`, `tempi-4g-lento.json`).

## 1. The problem today (evidence on the code)

- **Six tabs, one shown, six downloaded.** `app/dashboard/settings/page.tsx` imports the six tabs statically
  (74–79); the default is Allocazione (146) and the other five are already rendered only once opened
  (`mountedTabs.has(…)`, 392, 416, 433, 448, 450). The five not shown are 152.8 KB gz of the route's 741.9:
  the modules of the first load that only they reach, computed in the planning session on the analyzer's export
  and scaled as `composizione.json` scales the route. Each alone: `SpeseTab` 101.5 (zod, react-hook-form,
  papaparse, the category dialogs — ≈ 12.8 of them were the Compravendita modules ESP-22 cut on 2026-12-09, so ≈ 88.7 after it), `GeneraleTab` 16.4, `CondivisioneTab` 3.5, `DividendiTab` 2.6, `AspettoTab`
  1.5 — 125.5 in all; the other ≈ 27 are shared by two tabs or more (vaul among them) and leave only when all
  five go. The proof of the after is the route's weight read by `perf:budget`.
- Impostazioni is linked from the sidebar, the drawer and the tablet rail: its first load is also prefetched
  from every page.
- On `4g-lento` it hydrates at 5480 ms and is calm at 6603 ms.
- The pattern exists: Cashflow's four non-default tabs (`components/cashflow/CashflowPageClient.tsx:88-96`), each
  with its own skeleton as fallback (AGENTS.md, 320–321).

## 2. Goal and acceptance criteria

| | Today | Expected |
| --- | --- | --- |
| `/dashboard/settings` initial JS (KB gz) | 741.9 in the photograph, 746.5 since 2026-12-07 (decisions 147 and 148; 733.7 after ESP-22, 2026-12-09) | ≈ 590 |
| Ceiling | 736 | ≈ 602 after `--write` |
| Hydrated, `4g-lento` | 5480 ms | ≈ 4470 ms |

1. From the page no static route reaches the five tab files. Proof: U1.
2. The five chunks are not in the first JavaScript and arrive while idle once the settings are read. Proof: X1.
3. `?tab=spese` (and each of the other four) opens on that tab: the panel exists from the first frame, with the
   tab's skeleton until its code lands; `aria-controls` never names a missing panel. Proof: X2, phase E.
4. The draft, the one Save and the unsaved-changes guard behave as today across tabs. Proof: phase B
   (`e2e/settings`), phase C.
5. The route loses at least 130 KB gz; its ceiling drops with `--write`, no other entry moves. Proof: phase A.

## 3. Decisions

**Owner's.** None beyond the series' rules.

**Adopted, reversible.**
(a) All five non-default tabs, the three small ones included: one rule for the page («the default tab is the
page's, every other is a chunk»), 7.6 KB more.
(b) The fallback is the panel itself (`SettingsTabPanel`, so the id exists) holding the page's own loading
skeleton (`page.tsx:315`).
(c) Preload when idle once the settings document is read and the read did not fail (`!loading && !loadFailed`).
(d) papaparse is not moved on its own (6.1 KB): it leaves with `SpeseTab`.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `components/settings/tabs/lazySettingsTabs.tsx` (new)

```tsx
'use client';

/**
 * Impostazioni's five tabs that are not the default, each a chunk of its own (2026-12,
 * doc/guide/velocita.md): ≈ 140 KB gz of the page's first load — Spese alone ≈ 90 — for panels nobody had
 * opened. The page still mounts a tab only once it is opened; until its code lands the panel shows the
 * page's own skeleton, so the tab bar's `aria-controls` always names a panel that exists.
 */

import { lazyComponent } from '@/components/ui/lazy-component';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import { SettingsTabPanel } from './shared';

export const LazyGeneraleTab = lazyComponent(() => import('./GeneraleTab').then((module) => module.GeneraleTab));
export const LazySpeseTab = lazyComponent(() => import('./SpeseTab').then((module) => module.SpeseTab));
export const LazyDividendiTab = lazyComponent(() => import('./DividendiTab').then((module) => module.DividendiTab));
export const LazyCondivisioneTab = lazyComponent(() => import('./CondivisioneTab').then((module) => module.CondivisioneTab));
export const LazyAspettoTab = lazyComponent(() => import('./AspettoTab').then((module) => module.AspettoTab));

/** Module-level, for `usePreloadWhenIdle`. */
export const SETTINGS_LAZY_TABS = [LazyGeneraleTab, LazySpeseTab, LazyDividendiTab, LazyCondivisioneTab, LazyAspettoTab] as const;

type LazySettingsTabId = 'generale' | 'spese' | 'dividendi' | 'condivisione' | 'aspetto';

/** The panel's accessible name is its tab's label — the same each tab gives its own panel. */
const PANEL_LABELS: Record<LazySettingsTabId, string> = {
  generale: 'Preferenze',
  spese: 'Spese',
  dividendi: 'Dividendi',
  condivisione: 'Condivisione',
  aspetto: 'Aspetto',
};

export function SettingsTabFallback({ tab }: { tab: LazySettingsTabId }) {
  return (
    <SettingsTabPanel tab={tab} label={PANEL_LABELS[tab]}>
      <div className="col-span-full" aria-busy="true">
        <TileGridSkeleton verdict={false} cells={[{ span: 5 }, { span: 7 }, { span: 12, lines: 8 }]} />
      </div>
    </SettingsTabPanel>
  );
}
```

### 4.2 `app/dashboard/settings/page.tsx`

- Lines 75–79 become one import of the five `Lazy*`, `SettingsTabFallback` and `SETTINGS_LAZY_TABS` from
  `@/components/settings/tabs/lazySettingsTabs`, plus
  `import { usePreloadWhenIdle } from '@/components/ui/lazy-component';`; `AllocazioneTab` (74) stays.
- After `const loadFailed = …` (194), above `if (loading)` (303):
  `usePreloadWhenIdle(SETTINGS_LAZY_TABS, !loading && !loadFailed);`.
- 392–450: `<GeneraleTab` → `<LazyGeneraleTab fallback={<SettingsTabFallback tab="generale" />}`, and so for
  `spese` (inside its `RowActionsHold`), `dividendi`, `condivisione`, `aspetto` — same props, same
  `mountedTabs.has(…)` in front.

### 4.3 The probe (`e2e/chunkProbe.ts`)

```ts
/** Impostazioni's non-default tabs, on demand since 2026-12 (components/settings/tabs/lazySettingsTabs.tsx). */
settingsSpeseTab: { text: 'Errore durante la riassegnazione delle spese', module: 'components/settings/tabs/SpeseTab.tsx' },
settingsGeneraleTab: { text: 'Email inviata ai destinatari.', module: 'components/settings/tabs/GeneraleTab.tsx' },
```

## 5. Constraints and traps

- **The labels are written twice** (each tab's own `SettingsTabPanel label`, 45/26/177/186/434 of the five
  files, and `PANEL_LABELS`): U2 holds them equal by reading the files.
- **Nothing but types from the five files** on the page's static graph; `shared.tsx` stays static (the page and
  the allocation editors import it).
- **A deep link mounts its tab at the first render that leaves the loading skeleton**: on a warm visit (the
  settings from the persisted cache) its chunk downloads beside the fresh read; on a first visit it starts after
  the read, and the panel shows the page's skeleton until it lands — accepted (`doc/guide/impostazioni.md`
  § Per-page blind spots).
- **The fallback panel and the real one never coexist**: `lazyComponent` renders one or the other
  (`lazy-component.tsx:72-73`); the Radix content with the same `value` is replaced in the same commit.
- **`--write` once, on the committed build, and only `/dashboard/settings` moves**: after it
  `git diff perf/budget.json` shows that one ceiling lowered; any other entry the run lowered is restored by hand
  to its committed value and named in the summary. **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/lazyDialogs.test.ts` (cases added; the file holds every on-demand module, one group of cases per page) | from `app/dashboard/settings/page.tsx` no static route reaches `components/settings/tabs/GeneraleTab.tsx`, `components/settings/tabs/SpeseTab.tsx`, `components/settings/tabs/DividendiTab.tsx`, `components/settings/tabs/CondivisioneTab.tsx`, `components/settings/tabs/AspettoTab.tsx` (repo-relative paths, as `staticRouteTo` compares them) | import `AspettoTab` statically in the page |
| U2 | `__tests__/lazySettingsTabs.test.tsx` (new, `dom` project) | for each of the five: `<SettingsTabFallback tab={x} />` rendered inside a `Tabs value={x}` has the `aria-label` that the tab's own file writes in `<SettingsTabPanel tab="x" label="…">` (the file read as text), and the panel id `pageTabPanelId(SETTINGS_TABS_LAYOUT_ID, x)` | change one label in `PANEL_LABELS` |
| U3 | `__tests__/chunkSignatures.test.ts` (unchanged code) | the two entries | point `settingsSpeseTab.module` at `components/settings/tabs/GeneraleTab.tsx` |
| X1 | `e2e/bundle.lazy.spec.ts` (one test added) | on `/dashboard/settings`: neither signature in the scripts at `DOMContentLoaded`; both arrive with no click once the Allocazione tiles are on screen | import `SpeseTab` statically in the page (its signature is then in the first JavaScript) |
| X2 | `e2e/settings.lazy-tabs.spec.ts` (new) | with the chunks held, `/dashboard/settings?tab=spese`: the tab is selected, its `aria-controls` resolves to an element, and that element contains the busy skeleton (a descendant `[aria-busy="true"]` holding the `role="status"` «Caricamento»); released → the «Spese» tiles, no layout jump of the tab bar (its `boundingBox().y` unchanged; the tiles inside the panel may move: adopted (b)); the same landing for `generale` | `SettingsTabFallback` returns the bare `TileGridSkeleton` without `SettingsTabPanel` (the tab's `aria-controls` then names no element) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf --top=40` (≥ 130 KB gz under the session's
«before»; no route above its ceiling), `npm run perf:budget -- --dist=.next-perf --write`; then emulators +
`perf:serve` + `e2e:seed:census`, `perf/misure/2026-12-05-a17ae44d/misura.mjs` copied into the new folder
`perf/misure/<date>-<commit>/` (index § 7, C27) and the copy run:
`node perf/misure/<date>-<commit>/misura.mjs --step=times --runs=3 --profiles=4g-lento --scenarios=primo --surfaces=impostazioni,panoramica --label=esp-27`
(`panoramica` is the control) between `--step=seed` and `--step=unseed`, a `README.md` with the table of § 2.
`mobile:census` + `mobile:budget` green. B. `npx playwright test
e2e/settings e2e/bundle.lazy`, headless, in the app's Terminal panel. C. A throwaway Playwright script,
production build, `4g-lento` throttle: an edit in Allocazione, then Spese opened before its chunk landed — the
draft survives, «Salva» saves both; a category created in Spese; the CSV import section opens; the unsaved guard
on leaving. D. Nothing to detect beyond the skeleton (the page's own). E. Keyboard: the tab bar with arrows
across a tab whose code has not landed; the focus stays on the tab. F. The owner, in the 390 × 844 window the session opens on the emulator (WORKFLOW.md § 2; his
phone cannot reach emulators bound to 127.0.0.1): Impostazioni ›
Spese › a category; Aspetto › a theme. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/impostazioni.md` § Files — `lazySettingsTabs.tsx`; § Settings — the FIVE places: unchanged (said so
  in one line); § Per-page blind spots — «a tab opened in the first instant shows the page's skeleton, and its
  tiles may move when the code lands»; «on a first visit a deep link's code starts after the settings read».
- AGENTS.md (320–321) — Impostazioni's five tabs join the worked examples of the lazy tab as its written
  exception: their fallback is the page's own skeleton inside the tab's panel (the tabs draw from the draft and
  have no loading state of their own).
- `doc/guide/velocita.md` — a row on top of the table «Le sessioni della velocità (2026-12)»:
  `/dashboard/settings` before → after in KB gz, the hydrated time on `4g-lento`, the folder of the measure. `doc/guide/e2e-playwright.md` — X1, X2.
- CLAUDE.md — «Latest» replaced. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 27 to `implemented`, with the measured after.

## 10. Declared out of scope

- Splitting `AllocazioneTab` (the default tab is the page's).
- zod out of the prefetch (Assistente and Piano keep it).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-27-velocita-impostazioni-tab-a-richiesta.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/impostazioni.md (per intero), doc/guide/velocita.md (il ratchet),
  doc/guide/e2e-playwright.md e il README di perf/misure/2026-12-05-a17ae44d/ PRIMA di scrivere
  codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-22 e ESP-25 siano implementate e ritirate
(le loro righe non sono più nell'indice § 6, il ritiro è nel git log di develop e
`__tests__/lazyDialogs.test.ts` esiste); poi `npm run perf:build` e `npm run perf:budget -- --dist=.next-perf` su develop: è
il tuo «prima», tieni l'output. Due: ricordati che la misura occupa la macchina: dimmi quando stai
per lanciarla, niente altro in esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, nell'ordine: il modulo delle cinque tab con il suo fallback
(§ 4.1) e U2, la pagina (§ 4.2), U1, le due firme, X1 e X2 (§ 4.3), poi la misura del § 7 A con
`--write` una volta sola alla fine, i documenti del § 9 e la riga 27 di doc/esperienza/README.md § 6
a `implemented` con il dopo misurato. OGNI test nuovo del § 6 va visto rosso con la sua mutazione
prima di tenerlo. Il codice del § 4 è già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: U1 trova un import di valore da uno dei cinque file che non sia quello della
pagina; la route perde meno di 130 KB gz; un'altra route sale sopra il suo tetto; il draft perde una
modifica passando per una tab il cui codice non è ancora arrivato; `aria-controls` punta a un
pannello che non esiste; una spec di e2e/settings diventa rossa.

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

Model: **Sonnet 5.5**, effort **medium** — one page, the lazy-tab pattern Cashflow already has, a
measure at the end.
Estimated size: S (2 files of code, 2 Vitest files, 2 E2E tests, one measure chain, 4 guides).

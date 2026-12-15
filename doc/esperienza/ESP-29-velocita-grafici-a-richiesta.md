# ESP-29 — No page carries recharts in its first load: Storico and FIRE draw their charts on demand

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-28 (Storico's dialogs out) and ESP-26 (`useOpenedOnce`, C30).
> Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2 (Velocità), move 3 «load only
> when needed»; **decision 67** (the first-screen charts of Storico and FIRE go on demand: it extends the rule of
> AGENTS.md:316, which today covers only what is closed by default). The «before» is the photograph
> `perf/misure/2026-12-05-a17ae44d/` (`budget.txt`, `tempi-4g-lento.json`, `census-render-mount.json`).

## 1. The problem today (evidence on the code)

- **Of the app's 18 pages, two have recharts in their first JavaScript**: Storico and FIRE. The others already
  reach it only through `import()` (a static walk from every `app/**/page.tsx` finds a route to `recharts` from
  `app/dashboard/history/page.tsx` and `app/dashboard/fire-simulations/page.tsx` alone).
- **Storico** (784.3 KB gz, ceiling 788): five modules import the door `components/ui/charts/recharts.ts` —
  `components/history/tiles/EvoluzioneTile.tsx` (17), `ComposizioneTile.tsx` (19), `ValoreStrumentoTile.tsx`
  (26), `components/history/StoricoDettaglio.tsx` (18) and `components/dashboard/LaborMetricsChart.tsx` (20,
  mounted by the Dettaglio, 368). The recharts family on the route: 146.8 KB gz of its first load
  (`composizione.txt`); the plots' own code and the Dettaglio's body leave with it, and the session measures the
  whole cut on its «before».
- **FIRE** (747.2, ceiling 748): `components/fire-simulations/FireCalculatorTab.tsx` imports `FireDettaglio`,
  `FIREProjectionChart`, `FireFanChart` (174–176), drawn at 840 and 936–956: 146.5 KB gz of recharts (`composizione.txt`).
- **Both are shell links**: the shared chunk (`1g-kn-xi8slf9.js`, 93.3 KB gz, «fire-simulations, history» in
  `budget.txt`) is prefetched from every page.
- On `4g-lento`, Auth resolves at 5824 ms on Storico and 5538 on FIRE; the first figure waits for the data long
  after (19285, 13717): the chart's code has seconds to arrive while Firestore answers.
- **Evoluzione renders a dot for every month on every animation frame**: `dot={renderNoteDot}` (249) on an
  `Area` animated 600 ms; `NoteDot` returns null for a month without a note (96–100). The census counts
  DotItem × 1880 and NoteDot × 1880 of the mount's 10268 components (47 points × 40 frames). Since the month
  notes the renderer is `EvolutionNoteMarker` (the user's dot, the app's ring), on the same `dot` prop.

## 2. Goal and acceptance criteria

| | Today | Expected |
| --- | --- | --- |
| `/dashboard/history` initial JS (KB gz) | 784.3 | ≈ 634 (less what ESP-28 took) |
| Ceiling | 788 | `ceilingFromMeasure` of the measured after (≈ 647, less 1.02 × what ESP-28 took), after `--write` |
| `/dashboard/fire-simulations` initial JS | 747.2 | ≈ 597 |
| Ceiling | 748 | ≈ 609 after `--write` |
| Auth, `4g-lento` — Storico / FIRE | 5824 / 5538 ms | ≈ 4830 / ≈ 4550 ms (estimates, at ≈ 6.6 ms per KB gz on this profile; the bound is criterion 5's) |
| Storico's mount, components rendered | 10268 | ≤ 6600 |

1. No `page.tsx` of the app has a static route to `recharts`. Proof: U1.
2. Every plot keeps its box: no layout shift when its code lands (`layout-shift` 0), the placeholder is the
   box. Proof: X1, `mobile:census`.
3. The plots' code is requested when the browser is idle after hydration — not with the first JavaScript, not
   after the data: when the first figure is printed the chart is drawn with it on `4g-lento`. Proof: X1 (the box holds its height
   while the chunk is held), phase C (the two screenshots under `4g-lento`).
4. Evoluzione draws a marker only where a month has a note — the user's or the app's; the markers and the
   tooltip's note are what they are today, and during the entrance they stand at their final place while the
   curve rises. Proof: U2, X2.
5. Storico and FIRE each lose ≥ 140 KB gz against the session's «before»; both ceilings drop with `--write`, no
   other entry moves; `libraryCopies.recharts` stays 1.
   Proof: phase A.

## 3. Decisions

**Owner's.** 67 — the first-screen charts of Storico and FIRE go on demand.

**Adopted, reversible.**
(a) **A plot on demand keeps the tile**: the tile (eyebrow, figure, chips, reading, legend) is the page's; only
the block inside the sized box moves to a `…Plot.tsx` of its own. A section closed by default (the two
«Dettaglio») keeps its disclosure and loads its body.
(b) **Preload at mount, while idle — `enabled` is `true`, not «the data is in»**: here the first screen draws
the chart, so the code must be there when the data lands. The +130 ms that AGENTS.md records for a preload
during the Firestore wait is paid against ≈ 1 s of earlier Auth on a phone. It runs on an account with nothing
to plot too (fewer than two snapshots, no projection): rare, and the code serves the second snapshot.
(c) The notes are `ReferenceDot`s (one per noted month), a primitive added to the door.
(d) The placeholder is an empty box (`aria-hidden`), not a drawn skeleton: it stands for the instant between
the data and the chunk on a load whose plot chunk is not in the HTTP cache.

**Overturned.** AGENTS.md:316 «A chart inside something closed by default is a `lazyComponent`» becomes «A chart
is a `lazyComponent`», with the first-screen case of (b).

## 4. Solution

### 4.1 The recipe (the same for the seven pieces)

- The tile keeps the sized box (`relative … flex-1 min-h-[…]` or `h-[…]`); inside it,
  `<LazyXPlot fallback={<PlotPlaceholder />} …props />`.
- `components/ui/lazy-component.tsx` gains
  `export function PlotPlaceholder() { return <div className="h-full w-full" aria-hidden="true" />; }`.
- `XPlot.tsx` holds the `ResponsiveContainer` block verbatim and what ONLY the plot uses (its tooltip, its
  tooltip style, its tick formatters, its dot renderers); its props are the values the block reads. What the
  tile also uses stays in the tile and arrives as a prop.
- The tile's file no longer imports `@/components/ui/charts/recharts`.
- One module per page exports the lazies and the array: `components/history/lazyHistoryPlots.tsx`
  (`HISTORY_PLOTS`), `components/fire-simulations/lazyFirePlots.tsx` (`FIRE_PLOTS`).

### 4.2 Storico — the cuts

| Piece | From | To | Props |
| --- | --- | --- | --- |
| Evoluzione | `EvoluzioneTile.tsx` 225–257, with the notes' marker (`NoteDot`/`renderNoteDot`, 95–105 @ a17ae44d; `EvolutionNoteMarker` since the month notes: it moves whole and `renderNoteDot` goes, § 4.3), `TOOLTIP_STYLE`, `EvolutionTooltip` (107–138), `yearOfTick` (141), the ticks and the narrow-range formatter (159–166), `useReducedMotion`, the gradient id | `components/history/tiles/EvoluzionePlot.tsx` | `points`, `growth` (for the label) |
| Composizione | `ComposizioneTile.tsx` 236–271, with `TOOLTIP_CONTENT_STYLE`, `CompositionTooltip` (62–107) | `ComposizionePlot.tsx` | `cut`, `series`, `chartColors`, `isMobile`, `ariaLabel` (`buildChartAriaLabel(cut, series)` computed by the tile), `resolveBandColor` (56–59) moves, unchanged, to `lib/utils/historyComposition.ts` (exported beside `CompositionBand`): the tile's `BreakdownRow` and the plot's `CompositionTooltip` import it from there, so the tooltip moves verbatim and the plot takes no colour prop |
| Valore per strumento | `ValoreStrumentoTile.tsx` 342–350, with `shortTick` (80), `TOOLTIP_CONTENT_STYLE` and `TrendTooltip` (87–120); `Effect` and `signed` (68–77) stay in the tile for the rows and the panel, and the plot keeps its own copy of both, as Evoluzione's plot does with `signed` | `ValoreStrumentoPlot.tsx` | `trend`, `ariaLabel` |
| Dettaglio | `StoricoDettaglio.tsx`: everything above «The disclosure» (the four chapter tiles and their helpers) and the grid of 438–451 | `components/history/StoricoDettaglioBody.tsx`, exporting `StoricoDettaglioBody` with the disclosure's props; `DriverMonthTooltip` (147) moves with the body and stays exported — `__tests__/driverMonthTooltip.test.tsx:14` then imports it from `@/components/history/StoricoDettaglioBody` | the same props object |

`StoricoDettaglio.tsx` keeps the disclosure (423–455): `const opened = useOpenedOnce(open);` and, inside
`CollapsibleContent`, `{opened && <LazyStoricoDettaglioBody fallback={<TileGridSkeleton verdict={false}
cells={[{ span: 6 }, { span: 6 }, { span: 7 }, { span: 5 }]} />} {...props} />}`. `LaborMetricsChart` leaves
with the body (it is imported by it alone).

In `app/dashboard/history/page.tsx`, beside the other hooks and above `if (loading)` (489):
`usePreloadWhenIdle(HISTORY_PLOTS);`.

### 4.3 `components/history/tiles/EvoluzionePlot.tsx`

```tsx
'use client';

/**
 * Evoluzione's curve, a chunk of its own with recharts (2026-12): the tile prints the
 * figure, the chips and the reading from the page's first JavaScript; the plot arrives while the
 * browser is idle and draws in the box the tile holds for it.
 *
 * A note is a `ReferenceDot`, one per month that has one — the user's or the app's — drawn by
 * `EvolutionNoteMarker`, which lives here: until 2026-12 the Area's `dot` renderer ran for every month
 * on every frame of the entrance (47 points × 40 frames) to draw nothing.
 */

import { useId } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/components/ui/charts/recharts';
import { CHART_TICK_STYLE } from '@/components/cashflow/costCenterStyles';
import { formatCurrencyCompact } from '@/lib/services/chartService';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { signTextClass } from '@/lib/utils/metricColors';
import { formatPeriodMonth } from '@/lib/utils/storicoNarrative';
import type { EvolutionPoint, GrowthSummary } from '@/lib/utils/storicoSummary';
import { cn } from '@/lib/utils';

// TOOLTIP_STYLE, EvolutionTooltipProps, EvolutionTooltip and yearOfTick move here verbatim from
// EvoluzioneTile.tsx (107–141). The tooltip's `signed` is the tile's helper (85–87), which the tile
// keeps for its chips: the plot has its own copy.
function signed(value: number): string {
  return `${value >= 0 ? '+' : '−'}${cachedFormatCurrencyEUR(Math.abs(value), true)}`;
}

export interface EvoluzionePlotProps {
  /** Chronological, with each month's change and note. */
  points: EvolutionPoint[];
  growth: GrowthSummary;
}

export function EvoluzionePlot({ points, growth }: EvoluzionePlotProps) {
  const prefersReducedMotion = useReducedMotion();
  const gradientId = `evo-${useId().replace(/:/g, '')}`;
  // One tick per January; with fewer than two years of history Recharts picks its own.
  const januaryTicks = points.filter((p) => p.month === 1).map((p) => p.date);
  const ticks = januaryTicks.length >= 2 ? januaryTicks : undefined;
  // A narrow range rounds every compact tick to the same «€30k»: below ten thousand euro of span the
  // ticks print the full amount instead.
  const values = points.map((p) => p.totalNetWorth);
  const isNarrowRange = values.length > 0 && Math.max(...values) - Math.min(...values) < 10000;
  const formatTick = (value: number) => (isNarrowRange ? cachedFormatCurrencyEUR(value, true) : formatCurrencyCompact(value));
  const noted = points.filter((point) => point.note || point.monthNote);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart
        data={points}
        margin={{ top: 8, right: 20, left: 0, bottom: 0 }}
        role="img"
        aria-label={`Evoluzione del patrimonio da ${formatPeriodMonth(growth.first)} a ${formatPeriodMonth(growth.latest)}: da ${cachedFormatCurrencyEUR(growth.first.value, true)} a ${cachedFormatCurrencyEUR(growth.latest.value, true)}, ${growth.snapshotCount} rilevazioni.`}
        accessibilityLayer={false}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="date" ticks={ticks} tickFormatter={ticks ? yearOfTick : undefined} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis tickFormatter={formatTick} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} width={isNarrowRange ? 72 : 56} domain={['auto', 'auto']} />
        <Tooltip content={<EvolutionTooltip />} cursor={{ stroke: 'var(--foreground)', strokeOpacity: 0.25, strokeWidth: 1 }} />
        <Area
          type="monotone"
          dataKey="totalNetWorth"
          name="Patrimonio"
          stroke="var(--chart-1)"
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 1.5, stroke: 'var(--foreground)', fill: 'var(--chart-1)' }}
          isAnimationActive={!prefersReducedMotion}
          animationDuration={600}
          animationEasing="ease-out"
        />
        {noted.map((point) => (
          <ReferenceDot
            key={point.date}
            x={point.date}
            y={point.totalNetWorth}
            className="evoluzione-note-dot"
            shape={(dot: { cx?: number; cy?: number }) => <EvolutionNoteMarker cx={dot.cx} cy={dot.cy} payload={point} />}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}
```

`components/ui/charts/recharts.ts` gains `ReferenceDot` in the import and `export const ReferenceDot =
RechartsReferenceDot;` (the door's own rule: «add a primitive here when a chart needs one»).

`EvolutionNoteMarker` and `MONTH_NOTE_RING` move verbatim from `EvoluzioneTile.tsx` into the plot's file, still
exported, and the test that imports the marker follows it; `[data-month-note-ring]` of `e2e/history.spec.ts`
stays green. A marker stands at its final place from the first frame of the entrance.

`EvoluzioneTile.tsx`: `hasChart` (163) stays in the tile and still decides the branch; the box of 223–224 holds
`<LazyEvoluzionePlot fallback={<PlotPlaceholder />} points={points} growth={growth} />`; the «con nota» legend
(213–218) stays.

### 4.4 FIRE — the cuts

- `components/fire-simulations/lazyFirePlots.tsx`: `LazyFIREProjectionChart`, `LazyFireFanChart` (the two
  components as they are: they already are plots that fill the box, `height="100%"`), `LazyFireDettaglioBody`,
  `FIRE_PLOTS`.
- `FireCalculatorTab.tsx` 175–176: the two charts come from the lazy module (the tab takes nothing else from
  the two files); at 936–956 each gets `fallback={<PlotPlaceholder />}`.
- `FireDettaglio.tsx`: the grid inside the second `CollapsibleContent` (146–258) and its helpers (`RunwayKpi`,
  the tooltips, the recharts import) move to `FireDettaglioBody.tsx`; the disclosure keeps `trigger`, the
  `loading` branch with its skeleton (132–140) and renders
  `{opened && <LazyFireDettaglioBody fallback={<TileGridSkeleton verdict={false} cells={SKELETON_CELLS} />} … />}`
  with `const opened = useOpenedOnce(open);`.
- In `FireCalculatorTab`, above the first conditional return (791): `usePreloadWhenIdle(FIRE_PLOTS);`.

### 4.5 The probe

`CHUNK_SIGNATURES` gains nothing: the proof reads `LIBRARY_SIGNATURES.recharts` (`'recharts-wrapper'`,
`lib/utils/perfBudget.ts:57-59`) through `probeChunks`, the helper Rendimenti's test uses with
`UNDERWATER_CHART_SIGNATURE` (`e2e/bundle.lazy.spec.ts:42-44`). No existing E2E test reads a library signature
yet: these are the first.

## 5. Constraints and traps

- **The box is the tile's, the plot fills it**: a plot file never sets a height; `ResponsiveContainer
  width="100%" height="100%"` resolves against the tile's box, or the chart is 0 px tall.
- **`key={cut}` on Composizione's container** (236) moves with the block: it remounts the chart when the cut
  changes.
- **An empty series is decided in the tile** for the five plots (`hasChart`, `hasData`, `trend.length >= 2`,
  `!projection`), never inside the lazy module (AGENTS.md:319-320); the two Dettaglio bodies are sections, and
  their empty readings (`rows.length === 0`, `hasRunway`) move with them behind the fallback.
- **`ReferenceDot` on a category axis takes the category value** (`x={point.date}`, the `dataKey` of the XAxis):
  a month drawn twice would need a unique key — `date` is `MM/YY`, unique per snapshot.
- **A direct import of `'recharts'` brings the copies back**: only through the door; `libraryCopies` is the
  guard.
- **The lazy FIRE tabs** (Coast, What If, Monte Carlo, Obiettivi) import charts statically inside their own
  chunks: untouched.
- **A change to what a composed page shows first** (Storico, FIRE): `mobile:census` and `mobile:budget` green;
  the plot's box has the same height, so `screens` must not move — if it does, stop.
- **`--write` once, on the committed build, and only the two routes of § 2 move** (index § 10: any other entry the
  write lowered is restored by hand and named in the summary). **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/rechartsOnDemand.test.ts` (new; `staticRouteTo` of `__tests__/staticImportGraph.ts`, C28) | for every `page.tsx` under `app/` (listed from the disk), `staticRouteTo('recharts', page)` is null | import `EvoluzionePlot` statically in `EvoluzioneTile.tsx` |
| U2 | `__tests__/evoluzionePlot.test.tsx` (new, `dom`; the door mocked with elements that record their props, and `@/lib/services/chartService` mocked with its `formatCurrencyCompact`, as `__tests__/evoluzioneTileChips.test.ts` does) | 6 points, 2 with a note and 1 with a `monthNote` alone → 3 `ReferenceDot`s at those months' `date` and `totalNetWorth`, each `shape` rendering `EvolutionNoteMarker` with that point; `Area` receives `dot={false}`; no note → none | filter `points` with `() => true` |
| U3 | `__tests__/useOpenedOnce.test.tsx` (unchanged) | unchanged | its own (return `open` alone) |
| X1 | `e2e/bundle.lazy.spec.ts` (two tests added) | Storico and FIRE: no script at `DOMContentLoaded` carries `recharts-wrapper`; with the chunk held, the first figure is printed and the plot's box has its final height (`boundingBox().height` equal before and after release); released → an `svg.recharts-surface` inside the box, `layout-shift` 0 | import `EvoluzionePlot` statically in the tile (the absence at `DOMContentLoaded` turns red); `PlotPlaceholder` without `h-full` is not a mutation of this test (the box is the tile's) |
| X2 | `e2e/history.notes-dots.spec.ts` (new) | on the base account (`test@example.com`) the test plants a note on each of its two snapshots through the Admin SDK in `beforeAll` and removes them in `afterAll` (the plant-and-remove pattern, doc/guide/e2e-playwright.md; no seed writes a note): `.evoluzione-note-dot` counts 2, hovering the first shows its note in the tooltip, and with the notes removed the count is 0; «Dettaglio» opened draws its two bar charts | filter `points` with `() => true` in the plot |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf --top=40` (criterion 5; `libraryCopies` 1),
`npm run perf:budget -- --dist=.next-perf --write`; emulators + `perf:serve` + `e2e:seed:census`;
`perf/misure/2026-12-05-a17ae44d/misura.mjs` copied into the new folder `perf/misure/<date>-<commit>/` (index § 7,
C27) and the copy run: `--step=seed`, then
`node perf/misure/<date>-<commit>/misura.mjs --step=times --runs=3 --profiles=4g-lento,desktop --scenarios=primo,secondo --surfaces=storico,fire,panoramica --label=esp-29`;
then `perf:serve` stopped by PID, `npm run perf:build -- --profile --no-mangling` (the photograph's census ran on
such a build), `perf:serve`,
`npm run perf:census -- --runs=3 --email=census@example.com --scenario=mount --route=history,fire-simulations`
(the components rendered on Storico's mount ≤ 6600), `--step=unseed`, and `npm run perf:build` again — a profile
build never stays behind; a `README.md` with the table of § 2.
`mobile:census` + `mobile:budget` green, no entry widened. B. `npx playwright test e2e/history e2e/fire
e2e/bundle.lazy`, headless, in the app's Terminal panel. C. A throwaway Playwright script, production build, the
`4g-lento` throttle, first visit: a screenshot at the first figure and one 500 ms later on Storico and FIRE (the
chart is there in the first, or the box is empty and nothing moves in the second); the three views of FIRE's
Traguardo; Composizione's cut switched; an instrument selected in Valore per strumento; both «Dettaglio» opened.
D. The impeccable detector on the two pages (no new finding: the visual is unchanged). E. Keyboard: both
disclosures with Enter; the tooltip of a noted month is not keyboard content today and stays so. F. The owner, in the 390 × 844 window the session opens on the emulator (WORKFLOW.md § 2; his
phone cannot reach emulators bound to 127.0.0.1): Storico and FIRE opened cold. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- AGENTS.md (314–325) — the rule rewritten as in § 3 «Overturned», with the first-screen case (preload at mount,
  `PlotPlaceholder`), `ReferenceDot` in the door, and the invariant «no page reaches recharts statically», held
  by `__tests__/rechartsOnDemand.test.ts`.
- `doc/guide/storico.md` and `doc/guide/fire.md` § Files — the plot files and the lazy modules; § Per-page blind
  spots — «on a load whose plot chunk is not in the HTTP cache (a first visit, or the first visit after a deploy
  with the persisted cache, whose figures print at once) the chart's box stays empty until the chunk lands».
- `doc/guide/storico.md` — the bullet «The Dettaglio's plots stay static, on purpose» (137–140) is replaced by
  the body on demand (`StoricoDettaglioBody`, `useOpenedOnce`); `doc/guide/fire.md` — «recharts stays initial
  here: the Calcolatore draws with it» (84) becomes «recharts is in no first load: the Calcolatore's charts and
  the Dettaglio's body are preloaded at mount while idle».
- `doc/guide/velocita.md` — a row on top of the table «Le sessioni della velocità (2026-12)»; «Il prefetch dei link della shell» loses recharts.
- `doc/guide/e2e-playwright.md` — X1, X2. DESIGN.md — nothing (no visual change). CLAUDE.md — «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 29 to `implemented`, with the measured afters.

## 10. Declared out of scope

- Storico's verdict before the six reads → ESP-32 (the page summary).
- The charts inside the lazy tabs of FIRE and Cashflow (already chunks on demand).
- A drawn skeleton for a chart's placeholder.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-29-velocita-grafici-a-richiesta.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/storico.md e doc/guide/fire.md (per intero), doc/guide/velocita.md (il ratchet e
  «Il prefetch dei link della shell»), doc/guide/prima-schermata.md, doc/guide/e2e-playwright.md e
  il README di perf/misure/2026-12-05-a17ae44d/ PRIMA di scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-28 sia implementata e ritirata (la sua riga non è più
nell'indice § 6 e components/history/lazyHistoryDialogs.tsx esiste) e che `EvolutionNoteMarker` sia in
components/history/tiles/EvoluzioneTile.tsx; poi
`npm run perf:build` e `npm run perf:budget -- --dist=.next-perf` su develop: è il tuo «prima»,
tieni l'output. Due: di' che giorno del mese è oggi in Italia (il censimento gira dal 5 al penultimo
giorno) e ricordati che la misura occupa la macchina: dimmi quando stai per lanciarla, niente altro
in esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, un pezzo alla volta, con `npx tsc --noEmit` dopo ognuno:
PlotPlaceholder e ReferenceDot nella porta (§§ 4.1, 4.3), Evoluzione con U2 (§ 4.3), Composizione,
Valore per strumento, il corpo del Dettaglio di Storico (§ 4.2), i due grafici e il corpo del
Dettaglio di FIRE (§ 4.4), U1, X1 e X2; poi la misura del § 7 A con `--write` una volta sola alla
fine, i documenti del § 9 (la regola di AGENTS.md riscritta) e la riga 29 di
doc/esperienza/README.md § 6 a `implemented` con i dopo misurati. OGNI test nuovo del § 6 va visto
rosso con la sua mutazione prima di tenerlo. Un blocco che la spec dice «verbatim» si sposta senza
riscriverlo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un grafico esce alto 0 px o il suo riquadro cambia altezza;
`libraryCopies.recharts` diventa 2; Storico o FIRE perdono meno di 140 KB gz; un'altra
route sale sopra il suo tetto; una voce di perf/mobile-budget.json si muove; i punti delle note non
coincidono con quelli di prima (posizione o numero); il grafico arriva dopo la prima cifra su
4g-lento di più di mezzo secondo; una spec di e2e/history o e2e/fire diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Chiusa la fase F e con il commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — seven cuts across two pages, a shared rule rewritten
(AGENTS.md), performance and first-screen budgets to hold.
Estimated size: L (≈ 16 files of code, 2 Vitest files, 3 E2E tests, the measure chain with the
census, 5 guides).

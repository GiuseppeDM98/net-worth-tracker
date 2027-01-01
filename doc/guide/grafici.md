# Grafici — Recharts and the hand-written SVG charts

> **When to open this guide** — anyone touching a chart: `components/ui/charts/recharts.ts` (the ONE door to recharts), `components/ui/charts/chartTip.ts` (every tooltip's dress), every `*Chart.tsx`, every `*Sparkline.tsx`, `components/hall-of-fame/RecordBars.tsx`, `lib/hooks/useChartColors.ts`, `lib/hooks/useMorphingSeries.ts`, `components/ui/series-legend.tsx`, `components/ui/chart-hover.tsx`, `components/ui/ring-chart.tsx` or `lib/utils/ringChart.ts`. The chart colours (the theme slots, the provider, the contrast floors) have their own guide, `doc/guide/temi.md`. `AGENTS.md` keeps the stub under its heading «Recharts»; here is the full rule.

## Files

- **Grafici**: `components/ui/charts/recharts.ts` (the ONE door to recharts: the one module of real code that keeps the library in ONE chunk), `components/ui/charts/{chartTip,chartHoverDress}.ts`, `components/dashboard/{HeroCurveDress,lazyHeroCurveDress}.tsx` (§ Il vestito; tests `__tests__/{chartTip.test.ts,chartDress.test.tsx}`, «the charts wear what a costume declares» in `e2e/theme.costume.spec.ts`), the plots of Storico `components/history/tiles/*Plot.tsx`, the bodies `components/history/StoricoDettaglioBody.tsx` and `components/fire-simulations/FireDettaglioBody.tsx`, every `*Chart.tsx` (`components/{cashflow,dashboard,fire-simulations,goals,monte-carlo,performance}/…`), every `*Sparkline.tsx` (`components/assets/AssetSparkline.tsx`, `components/dashboard/NetWorthSparkline.tsx`), `components/hall-of-fame/RecordBars.tsx`, `lib/hooks/useChartColors.ts`, `lib/hooks/useMorphingSeries.ts` (a hand-written SVG gliding between windows), `components/ui/series-legend.tsx` (`SeriesLegend`), `components/ui/chart-hover.tsx`, `components/ui/ring-chart.tsx` + `lib/utils/ringChart.ts` (the ring, § The ring); `lib/utils/sparklinePath.ts` (the sparkline's monotone path); tests `__tests__/referenceLineOverflow.test.ts`, `__tests__/sparklinePath.test.ts`, `__tests__/netWorthSparkline.test.tsx`, `__tests__/ringChart.test.ts`, `__tests__/ringChart.dom.test.tsx`, `__tests__/rankedRows.test.tsx`, `e2e/ring-chart{,.mobile,.tablet}.spec.ts` (body `e2e/ringChartSuite.ts`, helper `e2e/ringFit.ts`); the minor tiles' (2026-11-15): `e2e/ring-chart.{split,centri,owners}{,.mobile}.spec.ts`, `e2e/ring-chart.dividendi.spec.ts` and one assertion in `e2e/cashflow.mortgage.spec.ts`, `__tests__/chartColorsContext.test.ts`, `__tests__/actionColorContrast.test.ts`, `e2e/bundle.lazy.spec.ts`

## Recharts
- **Import recharts from `@/components/ui/charts/recharts`, never from `'recharts'`** (2026-09-30): the one module of
  real code that keeps the library in ONE chunk (AGENTS.md § Dynamic Imports and Module Hygiene); a primitive it lacks
  is added there.
- **`useChartColors()` is mandatory for every series** — the theme's slots from `ChartColorsProvider` (read once per
  theme in the dashboard layout since 2026-10-08, so a host renders once; its own read after paint without the
  provider), `chartColors[0..4]` as props — **once per page or tile, never once per row** (2026-10-07): a list of small charts takes the palette as a
  prop (`AssetSparkline`'s `colors`), as `useActionColors` does; a hook per row was a rAF and a `getComputedStyle` each.
- **A series CAN drive the page, but no page does today**: `onMouseMove`'s `activeTooltipIndex` (a number OR a numeric
  string in 3.x), lift the index's PERIOD, handlers only under `(pointer: fine)`, a pure module resolving the followers.
  Storico's scrub was retired on 2026-09-13 (DESIGN.md → The Scrub Rule; the example is `git show 4b0a2dd`). A
  hand-written SVG gliding between windows resamples the OLD series (`lib/hooks/useMorphingSeries.ts`).
- **Never pass `useChartColors()` to a Nivo/react-spring component**: it cannot interpolate hex→oklch and throws. Sankey
  colours are HEX, the theme's tokens resolved by `useCssColorTokens` + `lib/utils/cssColorToHex.ts` (taking
  `enabled`) — doc/guide/cashflow-analisi.md.
- **A null value has no tooltip item** (recharts 3.8, 2026-11-23): the payload drops it, so `formatter` is never called
  for a gap — what a missing point is goes in `labelFormatter` («Mar 26 · spese oltre le entrate»,
  `SavingsRateLineChart`). A gap is bridged with a `ReferenceLine segment` between the two points around it, never
  with `connectNulls`, which would draw the gap as a rate (the segments are computed and tested apart, the drawing
  is not: doc/guide/cashflow-analisi.md).
- **Three tooltip style props, none inherited**: `contentStyle`, `labelStyle`, `itemStyle` (without `itemStyle` the rows
  are invisible on dark) — objects with static values (two are still written inline: `SavingsRateLineChart`, `GoalProjectionChart`). The card, the border, the corner and the shadow are
  `chartTip.ts`'s (§ Il vestito), the ink and the size the chart's own.
- **Axis ticks and legends are numbers: the Mono Mandate covers them, a Tailwind class cannot reach them** — `tick=
  {CHART_TICK_STYLE}` (canonical in `costCenterStyles.ts`) on every axis; `<Legend>` needs `wrapperStyle`.
- **`<Legend content=>` needs a module-level component** (an inline arrow flickers); `Legend` reads `<Bar fill>`, not
  `<Cell>`; **`formatter`'s first param is `ValueType | undefined`**.
- **The legend is `SeriesLegend`, never Recharts' `<Legend>`** (`components/ui/series-legend.tsx`, 2026-09-20): `<Legend>`
  prints labels in the series colour (3,64 · 4,02 · 2,62:1 measured) and names icons in English. One entry per SERIES;
  **one word, one colour per page** (a series named «Mercato» takes the slot «Mercato» has everywhere on that page); a
  reference series that is not a part of the total takes the neutral ink, dashed.
- **Accessibility goes on the chart, not a wrapper**: Recharts 3.x puts `tabIndex=0` + `role="application"` on its
  `<svg>`, so pass `role="img"` + `aria-label` + `accessibilityLayer={false}`; `role="img"` hides the legend, so the label
  carries the colour→name mapping.
- **Never stack bands whose components can go NEGATIVE** (a negative segment draws downward): one area under a line,
  the decomposition in the tooltip. **100%-stacked: pre-normalise the rows, no `stackOffset="expand"`**, normalised over
  what is DRAWN (`historyComposition.ts` names the residual as a band — a stack short of 100 reads as missing data).
  **A «composizione» chart without `stackId` overpaints itself**: grep the series for `stackId` first.
- **A horizontal `ReferenceLine` takes `ifOverflow="extendDomain"`** (owner, 2026-12-24: the axis reaches the objective, the curve flattens): Recharts' default is «discard», so an objective above every point is not drawn, without a word, while the legend, the footer or the reading names it — a goal's target, the runway's «Obiettivo», the savings rate's 20%. A line at `y={0}` on an axis of amounts needs none. Held by `__tests__/referenceLineOverflow.test.ts`, a scan of the sources. A VERTICAL line stays discarded outside the months drawn, and the words must not name it (`trajectoryLines`, `lib/utils/goalsSummary.ts`). A `ReferenceArea` that reaches past the axis takes `ifOverflow="hidden"` (clipped to the plot): the default drops it whole — the savings rate's red band was seen only when the axis held both its ends.
- **A tick's label says the tick's own value** (owner, 2026-12-24: 7500 read «8k €», under a line drawn at 8000 €): an axis of euro in compact form takes `formatCurrencyTick` («7,5k €», «1575 €», «1,25 Mln €»), or `formatEuroTick` where the amounts are written out («1200 €», «0,5 €»: a category's Scheda, Evoluzione within a range of 10.000 €), one of percentages or years whose ticks are not fixed `formatTickNumber` (`lib/utils/chartTicks.ts`, a module of its own: the landing loads `formatters.ts` and draws no axis), always with `width="auto"` for the euro ones, their labels differ in length. `formatCurrencyCompact` rounds and stays for figures that are estimates (Monte Carlo's bins). Held by `__tests__/chartTicks.test.ts`: Recharts' own ticks read back, and a scan of every `<YAxis>` (a formatter passed by name, as in Evoluzione and `AndamentoLine`, escapes the scan).
- **An axis that carries bars keeps zero on it** (2026-12-27, from a defect the owner had fixed in Storico): Recharts' default `[0, 'auto']` can lose it when EVERY value is below zero, and the bars start from nowhere (one falling year of −12.000 € was drawn between −11.998 and −12.002; with savings and market both negative in every month shown, the smallest bars could have no height). A bar chart whose values can all be negative takes `domain={barAxisDomain(values)}` (`lib/utils/chartTicks.ts`), with the values of every series on that axis: the two of Storico's Dettaglio and `EntityTrendChart` (an income category's Scheda in Analisi, where a bond's rateo paid can take every month below zero) do. Held by `__tests__/storicoDettaglioAxis.test.tsx` and `barsBelowZero.test.tsx`, which draw with the real Recharts in a box of a given size, and `chartTicks.test.ts`.
- **A hand-written bar takes its rect from `buildBarScale`** (`lib/utils/barScale.ts`, 2026-12-27): an SVG `rect` of negative height is not drawn at all, only an error in the console, and Dividendi's and Tracciamento's months below zero had no bar. Zero sits on the bottom edge while no value is below it, so a chart of positive values draws as before; below zero the bar hangs from the baseline in `--destructive` (DESIGN → In-tile Bars). Dividendi (`NetIncomeBars`) and Tracciamento (`FlowBarsChart`) use it; the spending bars (Analisi, Budget, Centri) do not, their amounts are absolute; `RisparmioTile` has a scale of its own, with the savings floor. Held by `__tests__/{barScale,barsBelowZero}.test.ts{,x}`.
- **Under «riduci movimento» a `Line` has no animation** (the door's `Line`, 2026-12-24): Recharts keeps the `stroke-dasharray` of the length it measured first, so a plot that changes size afterwards (`width="auto"`, a phone turned) cut the end of the curve for good. The door reads the preference with `useMediaQuery`, never framer-motion (it split a shared chunk: +1,2 KB gz on the landing). Held by `__tests__/rechartsDoorLine.test.tsx`.
- **A `ReferenceDot` on a point of the series takes `ifOverflow="visible"` and an index as its key** (2026-12-26, `EvoluzionePlot.tsx`): the default «discard» compares without tolerance and drops the FIRST category when the scale rounds its start a hair before the axis (48 points in 805px); and recharts appends to a `zIndex` group whatever mounts later, so a key by category draws a late one over those after it. Held by `__tests__/evoluzionePlot.test.tsx`. The same rounding can drop a vertical `ReferenceLine x=` on the first category (the FIRE year markers, Coast, What If, Monte Carlo): read in the code, never seen.
- **`fontSize` on `<Legend>` is silently dropped** — size it through `wrapperStyle`. **`interval="preserveStartEnd"`
  leaves the last tick too little room** — reserve `margin.right`; a negative `margin.left` clips «100%» to «0%»,
  and a cropped number reads as a wrong number. Recharts does move the last date inside, by the width it
  measures in the page's font: the label is in Geist Mono, wider, and the svg clips the difference (4–5px of a month, about one of a year): 20 for «dic 26», 16 for a year; 12 still cut «01/27» on Rendimenti's drawdown (2027-01-01, now the rolling lines' 28). Held by
  `e2e/chart-labels.mobile.spec.ts` (2026-12-24), left and right edge, at 390 and at 1440, on the plots its `PAGES` open: Analisi (the
  Dettaglio by month, the Confronto annuale, a category's Scheda), FIRE's Calcolatore in both views, Coast FIRE, Monte Carlo and its
  Dettaglio, Storico with an instrument chosen, Patrimonio › Andamento, Rendimenti. Not opened, so not held: What If, Obiettivi, Storico's
  «Lavoro e investimenti» and «Variazione» in «%», the Confronto annuale by month.
- **Rolling charts always render**, with an inline empty message; time-bucketed data lives in a tested pure layer
  (`cashflowTimeSeries.ts`).
- **Server-cached chart data has colours baked in — remap at render time for EVERY array**; positional remap is safe
  only without cross-page identity: asset classes remap via `ASSET_CLASS_CHART_INDEX[d.assetClass]`.
- A sticky `<thead>` needs a fully opaque token, never an alpha background.
- **A sparkline's path is a monotone cubic, not a Catmull-Rom spline** (2026-11-23, `lib/utils/sparklinePath.ts`): a
  Catmull-Rom segment overshoots where the slope turns sharply, so a fund that sat flat, was topped up and sat flat again
  drew a curve ABOVE its own maximum, cut by the viewBox (Previdenza's «Andamento», the Panoramica's hero). The tangents
  are zero at a turning point and the harmonic mean of the two slopes elsewhere (Fritsch–Butland), so the curve never
  leaves the band between the two points it joins; a padding big enough for any overshoot would flatten every ordinary
  curve. Held by `__tests__/sparklinePath.test.ts` and, on the rendered path, `__tests__/netWorthSparkline.test.tsx`.
- **The hero sparkline's point is `SparklinePoint { totalNetWorth, label }`** (2026-11-30, `lib/utils/sparklinePeriod.ts`):
  a month (`label` `YYYY-MM`, `monthlySparkline`) or a day of the archive (`YYYY-MM-DD`, `dailySparkline`), so one line
  can be drawn on either grain. `NetWorthSparkline`'s hover names a point by its label's length: 7 characters «Nov 2026»,
  10 «12 Nov». Every caller builds the shape — the two heroes through `useHeroSparkline`, the landing through
  `monthlySparkline`, Previdenza's `FondoOggiTile` by hand. The x is the point's index, so a missing day takes no room.

## The ring (2026-11-12)
- **Parts of one positive whole are `RingChart`** (`components/ui/ring-chart.tsx` on the pure `lib/utils/ringChart.ts`;
  DESIGN.md → The Ring Rule): hand-written SVG, never a Recharts `<Pie>`. The contract (read by the minor tiles and by
  Analisi): `RingSegment{key,label,value,color}`, `buildRingArcs`, `foldRingSegments(segments, restLabel)` (past six
  parts the five largest and one «Altre N …»), `ringSwatchAt`, `isRingWhole` (two positive parts or more, none that
  PRINTS below zero — −0,50 € prints «−1 €»), `describeRingSegments` (the `aria-label`), `formatRingCenter`,
  `ringCenterMaxChars`, `ringCenterFontPx`; `RING_CATEGORY_COLORS` (six slots, `--chart-2, 7, 6, 3, 8, 4`: income's
  first, never `--chart-1` nor `--chart-5`), `RING_REST_COLOR` (`--muted-foreground`); `RING_LAYOUT_CLASS` /
  `RING_ROWS_CLASS` (side by side from a 400px container, stacked below); DOM hooks `data-ring`,
  `data-ring-max-chars`, `data-ring-center="hole" | "above"`, `.costume-ring` and `data-ring-ornament="off"` (§ Il vestito). `RingChart` renders nothing under two parts.
- **`RankedRows` as a legend**: `bars={false}` and a `swatch` per row and per remainder — an 8×8 swatch before the
  label, no bar track, the share column hidden only under a 200px container (the floors without a bar add up to 194px).
- **The figure stays inside its hole** (the owner's remark of 2026-11-12): `ringCenterMaxChars(size)` is the chord of
  the hole at the figure's far edge (figure + 11px label centred), less 8px of air, divided by Geist Mono's 0,6 em
  advance — 7 characters at 120 and 96px, 4 at 72; `formatRingCenter` takes the first form that fits («31.900 €»,
  «31,9k €», «32k €», «1,2 Mln €», «1 Mln €»), and with none the full figure stands above the ring. Held by
  `__tests__/ringChart.test.ts` and in the browser by `e2e/ringFit.ts` (`expectRingFiguresInside`: the four corners of
  the printed box within the hole's radius) through `e2e/ringChartSuite.ts`, the one body of
  `e2e/ring-chart{,.mobile,.tablet}.spec.ts`.
- **`motion.circle` + `pathLength` is a trap**: Framer reads `pathLength` as its own drawing value and rewrites the
  dash array. The arcs are plain `<circle>`s with a CSS transition on the two dash properties (400 ms ease-out-quart,
  `none` under `useReducedMotion`), and the first render carries the final dashes — no draw-in on mount.
- **The homes** (DESIGN.md's «Homes» sentence): Previdenza «Versato», «Entrate per categoria» on Tracciamento and the
  Panoramica, Panoramica «Composizione», Patrimonio «Classi» (2026-11-12), and since 2026-11-15 the minor tiles —
  Divisione «Quota» (`splitRingSegments`), «Mutuo»/«Prestito» (`mortgageRingSegments`), «Intestatari» on «Valore» and «Carico»
  (`ownershipRingSegments`), a cost centre's «Costo» (`costCenterRingSegments`) and «Per sottocategoria» (`subCategoryRingSegments`, the owner on the
  mirror tour), and Dividendi «Chi paga di più»
  (`payerRingSegments`), each keeping today's form when its parts are not one positive whole of two or more. Each guide
  says what its ring draws.
- **A row beside a folded ring takes `ringSwatchAt`** (the Quota's people, the owners): past six parts the rows from the
  sixth on wear the fold's grey, never the slot their index would give.
- **A ring builder never lives in a module a shared narrative imports** (2026-11-15): `ownershipRingSegments` is in
  `lib/utils/ownershipRing.ts`, not in `ownershipBasis.ts` (value-imported by `patrimonioNarrative`, hence by every page),
  as `compositionRing.ts` and `categoryRing.ts` are their own modules (doc/guide/velocita.md).
- **A containment spec is proven red by moving the figure, not the form** (2026-11-15): «270 €», «500 €» and «1012 €»
  already fit their hole in full, so `formatRingCenter` returning the full form leaves their specs green — the seven
  specs of the minor tiles were seen red with the centre figure drawn at three times its font size in `ring-chart.tsx`.

## Il vestito — what a costume changes on a chart (2027-01-01)

DESIGN.md → The Costume Rule. A costume dresses every chart through fifteen scope properties and, on the hero curve, three drawings; a
chart file names no costume, and no colour of the data changes. Egeo and Orbita hold all fifteen at «off».

| Property | Paints | Off |
| --- | --- | --- |
| `--costume-chart-grid` · `-dash` · `-width` | every recharts grid line | `var(--border)` · `3 3` · `1px` |
| `--costume-chart-line-cap` · `-join` · `-filter` | every recharts line and area outline | `butt` · `miter` · `none` |
| `--costume-chart-bar-stroke` · `-width` | every recharts bar with no stroke of its own | `none` · `0` |
| `--costume-chart-area-top` · `-bottom` | the gradient's two stops under the hero curve, Previdenza's too | `0.22` · `0` |
| `--costume-chart-hero-width` | the same curve's stroke, in plot units | `1.5` |
| `--costume-ring-image` | the band between a ring's arcs and its figure | `none` |
| `--costume-tip-background` · `-border` · `-shadow` | every chart tooltip, the Sankey's two included | `initial` (the site's fallback) |

- **Recharts is dressed by CSS on its own classes** (`.recharts-cartesian-grid`, `.recharts-line-curve`, `.recharts-area-curve`,
  `.recharts-bar-rectangle`), in the gated section of `app/globals.css`: recharts writes strokes as attributes, which CSS beats, so no chart
  passes a prop. `chartDress.test.tsx` renders one chart of each kind: an upgrade that renames a class is red there.
- **A series keeps its own width**: a costume sets caps, joins and a filter. The filter is a CSS function, never an svg reference, which
  blanks the series when it does not resolve; a flat line keeps its drop-shadow (tried in Chromium). A bar that names its own
  stroke (Storico's running year) keeps it.
- **Every tooltip wears one of four objects** (`chartTip.ts`): `CHART_TIP_DRESS` (recharts' `contentStyle`, and two custom ones with no shadow: Andamento's line, the Driver's month), `CHART_TIP_SHELL_DRESS` (a custom
  one built on an object, lifted), `CHART_TIP_CARD_DRESS` (one built on classes, which keeps `rounded-lg`), `CHART_TIP_HOVER_DRESS`
  (`ChartHoverTip` and the Sankey's two, the node's and the flow's Nivo draws; its module is `chartHoverDress.ts`, re-exported: the tip is in a page's first load, the others in the plots on
  demand, and one module for both made FIRE 1,4 KB gz heavier). Two cards keep two values of their own after the spread: the goal's and the drawdown's. Until that day thirteen files copied the
  card and eight wrote it as classes, and a costume reached the corner alone; `chartTip.test.ts` refuses a new copy.
- **The hero curve takes three parts** (`CostumeChart` in `lib/constants/themeCostume.ts`): `heroArea`, svg clipped under the line, its strokes
  non-scaling; `heroPoint`, a mark on every point but the last, up to `HERO_POINT_MARKS_MAX` (24); `heroEnd`, the mark on the last. The marks are
  HTML placed in %, as the hover's dot is, because the plot is stretched (`preserveAspectRatio="none"`); they sit under the hover and take no
  pointer. None is printed: the print reset is CSS and cannot reach a React drawing. The Panoramica and Patrimonio hand the drawing to
  `PatrimonioTile` (`heroCurveDressOf(useCostumeParts()?.chart)`), so no chart imports the theme's context, and its code
  (`HeroCurveDress.tsx`) is fetched only when a costume draws: inside `NetWorthSparkline` it weighed 1,5 KB gz on Patrimonio and up
  to 1,3 on routes that show no such curve (FIRE and the Assistente import a helper of the tile). It is asked for after the costume's own
  module, when the curve is drawn: on a slow line the curve is plain first. The tile stretches `[&>div>svg]`, the plot's svg alone: with `[&_svg]` a mark fills the plot.
- **A ring's ornament is a `::before` behind a mask** that shows 61–77 % of the radius. The arcs' svg is rotated, so it is painted over the
  ornament anyway: what the 77 % protects is the gaps between the arcs (a check that reads an arc stays green with the mask open). A figure whose corner
  passes 62 % of the radius, where the costumes begin to draw (owner, 2027-01-01; `ringFigureClearsOrnament`, `RING_ORNAMENT_INNER`) turns the ornament off whole. A test of an ornament takes a ring
  WITHOUT `data-ring-ornament`: on an «off» one `getComputedStyle(…, '::before')` still answers the background.

## Per-page blind spots
- **A figure of seven characters has no ornament around it** (2027-01-01): «31,9k €» and «1 Mln €» turn it off, «4000 €» and «190k €»
  keep it, at 120 and 96px as at 150. The mask
  is unprefixed: Safari from 15.4, before it the ornament reaches the figure.
- **A costume's end mark stands half outside the tile** (2027-01-01): the curve ends on the tile's edge, so 8 of its 16 pixels fall on the gap
  between the tiles, where nothing cuts them; a drawing that grows to the right of its centre is outside whole.
- **Round and square caps shorten the gaps of a dashed series** by its own width: «2 3» (Coast FIRE's savings line) and «4 3» stay dashed, tighter. A
  selector on `stroke-dasharray` cannot spare them: recharts keeps that attribute on an animated solid line too.
- **A wide bar outline eats a thin bar**: with two years of months on a phone a bar is about 3px. **A glow is cut at the edges of a row's
  sparkline** (`AssetSparkline`, 2px of margin).
- **Printed from Egeo or Orbita, FIRE's three grids are the theme's border**, not recharts' grey nor Coast FIRE's half opacity.
- **The heatmaps and the HTML bars wear no chart dress; the Sankey wears the tooltip's alone**: its nodes keep a border derived from their
  own colour and its flows take no filter (owner, 2027-01-01).
- **Andamento storico still draws recharts' `<Legend>`** in its three charts (`AndamentoStoricoCharts.tsx`), the Confronto annuale in its own (`ConfrontoAnnualeCharts.tsx`), against the rule above: open.
- **No ring in the PDF and the emails** (2026-11-12, declared, no heir): out of the DOM the parts stay rows (DESIGN.md →
  The Out-Of-DOM Token Rule). **`BalanceRing` stays a score, not a `RingChart`**: one figure on a bounded domain is not
  parts (DESIGN.md → Savings / Metric Ring Chart).
- **The minor tiles' rings have no tablet spec** (2026-11-15, declared, no heir): Divisione «Quota», «Mutuo»,
  «Intestatari», «Costo», «Per sottocategoria» and «Chi paga di più» are proved inside their hole at 1440 and 390 only
  (`e2e/ring-chart.{split,owners,centri,dividendi}*.spec.ts`; Mutuo and Dividendi at 1440); 768 and 1024 were looked at
  on the tour — the split and centri accounts have no tablet project.
- **The charts' blind spots live in each page's guide** (`doc/guide/<tema>.md` § Per-page blind spots): a chart that looks wrong on Storico, Rendimenti, Analisi, FIRE or Hall of Fame is read there first; the colour slots' contrast is in `doc/guide/temi.md` § The contrast floors.

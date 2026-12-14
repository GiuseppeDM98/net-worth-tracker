# ESP-40 — Temi: the charts' dress — grid, stroke, bars, ring and tooltip as tokens; the hero curve's parts

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39 (`CostumeParts`, the scope
> properties, the print reset). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decisions **81**
> and **83** (the charts in the costume, for every costume) and the card «Il vestito dei grafici» of each approved
> comp. No costume is dressed here: Egeo and Orbita declare every new property at its «off» and their own specs
> (ESP-44, ESP-46) give them their values.

## 1. The problem today (evidence on the code)

- **A chart has no mechanism a costume can reach.** Twenty files render a `CartesianGrid`, each with its own
  literals (`strokeDasharray="3 3" stroke="var(--border)"`; `FIREProjectionChart.tsx:196` and
  `whatif/WhatIfProjectionChart.tsx:104` pass no stroke and draw recharts' grey; `CoastFireProjectionChart.tsx:175`
  adds `strokeOpacity={0.5}`). No shared helper exists for the grid or the tooltip; `CHART_TICK_STYLE`
  (`components/cashflow/costCenterStyles.ts:14`) is the only shared constant.
- **The tooltip's dress is copied.** `TOOLTIP_CONTENT_STYLE` is declared, never exported, in ten files; thirteen
  custom chart tooltips (`function …Tooltip(` passed to recharts' `content`) carry their dress three ways: eight
  as classes (`rounded-lg border border-border bg-card p-3 text-sm shadow-sm`; `UnderwaterDrawdownChart` on
  `bg-background … shadow-lg`), four on their file's `TOOLTIP_CONTENT_STYLE`, one on `EvoluzioneTile`'s
  `TOOLTIP_STYLE` (`components/history/tiles/EvoluzioneTile.tsx:107`); `ChartHoverTip` (`components/ui/chart-hover.tsx:45`) is a
  third shell. The costume reaches the five built on an object through one inline `borderRadius:
  'var(--costume-control-frame-radius, 8px)'`, the eight built on classes through `--radius` alone.
- **The charts-on-demand session moved several of these declarations** into the `*Plot.tsx` / `*Body.tsx` twin of
  the file named here (`EvoluzionePlot.tsx`, `ComposizionePlot.tsx`, `StoricoDettaglioBody.tsx`, …): every
  `file:line` of this spec is @ a17ae44d, and the session finds each declaration where it lives with `grep -rn
  "TOOLTIP_CONTENT_STYLE\|TOOLTIP_STYLE\|function \w*Tooltip(" components`.
- **The hero curve is hand-written SVG** (`components/dashboard/NetWorthSparkline.tsx:111-131`): a gradient from
  0.22 to 0, a 1.5 stroke, stretched by `preserveAspectRatio="none"` — which is why its hover dot is HTML (139).
- **The ring is hand-written SVG too** (`components/ui/ring-chart.tsx:58-105`): arcs only, the total and its
  label in the hole.

## 2. Goal and acceptance criteria

1. A costume dresses every recharts chart through scope tokens alone — the grid, the series' caps and joins and
   a filter, a bar's outline — with no change to the twenty chart files' props. Proof: U1, X1.
2. One exported dress for every recharts tooltip and for the hover tip, read through tokens with today's values
   as fallbacks; the local copies of the card, the border and the shadow are gone. The Sankey's tooltip (Nivo)
   stays out, with the Sankey. Proof: U2.
3. The hero curve takes three optional parts of the costume — an area dress, a mark per point, an end mark —
   and two tokens for its gradient; the ring takes an ornament that can never sit under its figure. Proof: U3,
   U4, X2.
4. Default and the palette themes paint every chart as today; Egeo and Orbita too, except three FIRE
   grids: the two that were grey (`FIREProjectionChart`, `WhatIfProjectionChart`) take `--border`, Coast FIRE's
   half-opacity grid takes it whole. Proof: U1, `e2e/theme.neutral*`, phase C.
5. `perf:budget` green, no route more than 0.2 KB gz above its starting value (the estimate; a ceiling that would
   be crossed follows doc/guide/velocita.md § Il ratchet e il tetto alzato). Proof: phase A.

## 3. Decisions

**Owner's.** 81, 83.

**Adopted, reversible.**
(a) A recharts chart is dressed by gated CSS on recharts' own classes (`.recharts-cartesian-grid`,
`.recharts-line-curve`, `.recharts-area-curve`, `.recharts-bar-rectangle`): CSS beats a presentation attribute,
so no chart file changes.
(b) A series keeps its own width (1 to 2.5 across the files): a costume sets caps, joins and a filter, never a width.
(c) The filter is a CSS filter function, never `url(#…)`: a reference that does not resolve can blank the series.
A test forbids `url(#` in a scope block.
(d) A bar's dress is an outline (colour, width). The head-only cap some comps draw becomes that outline.
(e) The end mark, the per-point marks and the area's dress exist on the hero curve only (Panoramica, Patrimonio);
the recharts charts take none.
(f) The per-point marks draw only up to 24 points: beyond, the line alone.
(g) The ring's ornament is CSS behind a mask that shows only the band from 61 % to 77 % of the radius — inside
the arcs, which start at 77 %, so it never covers a colour of the data. A figure in the hole is sized up to the
hole's edge less 4px (`ringCenterMaxChars`): when its block's corner passes 60 % of the radius the ring carries
`data-ring-ornament="off"` and draws no ornament. By construction the ornament never sits under the figure: a
ring shows it whole or not at all.
(h) The HTML bars (3px tracks and fills) take nothing new: they already read the costume's radius.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The scope properties (`lib/constants/themeCostume.ts`, after `'--costume-accent'`)

```ts
  '--costume-chart-grid',
  '--costume-chart-grid-dash',
  '--costume-chart-grid-width',
  '--costume-chart-line-cap',
  '--costume-chart-line-join',
  '--costume-chart-line-filter',
  '--costume-chart-bar-stroke',
  '--costume-chart-bar-stroke-width',
  '--costume-chart-area-top',
  '--costume-chart-area-bottom',
  '--costume-chart-hero-width',
  '--costume-ring-image',
  '--costume-tip-background',
  '--costume-tip-border',
  '--costume-tip-shadow',
```

Fifty-nine in all. «Off» — what Egeo, Orbita and the print reset declare:

| Property | Paints | Off |
| --- | --- | --- |
| `--costume-chart-grid` · `-dash` · `-width` | every recharts grid line | `var(--border)` · `3 3` · `1px` |
| `--costume-chart-line-cap` · `-join` · `-filter` | every recharts line and area outline | `butt` · `miter` · `none` |
| `--costume-chart-bar-stroke` · `-width` | every recharts bar | `none` · `0` |
| `--costume-chart-area-top` · `-bottom` | the hero curve's gradient stops | `0.22` · `0` |
| `--costume-chart-hero-width` | the hero curve's stroke | `1.5` |
| `--costume-ring-image` | the band between a ring's arcs and its figure | `none` |
| `--costume-tip-background` · `-border` · `-shadow` | every chart tooltip | `initial` (the site's fallback) |

The three `--costume-tip-*` are `initial` when off and read ONLY through a `var()` with a fallback, as the four
`--costume-control-*` are.

### 4.2 `app/globals.css`, gated rules before the closing banner

```css
/* The charts' dress (doc/guide/grafici.md § Il vestito). CSS beats a presentation attribute: no chart file
   names a costume. A series keeps its own width. */
[data-costume] [data-costume-scope] .recharts-cartesian-grid line {
  stroke: var(--costume-chart-grid);
  stroke-dasharray: var(--costume-chart-grid-dash);
  stroke-width: var(--costume-chart-grid-width);
  stroke-opacity: 1;
}
[data-costume] [data-costume-scope] .recharts-line-curve,
[data-costume] [data-costume-scope] .recharts-area-curve {
  stroke-linecap: var(--costume-chart-line-cap);
  stroke-linejoin: var(--costume-chart-line-join);
  filter: var(--costume-chart-line-filter);
}
[data-costume] [data-costume-scope] .recharts-bar-rectangle path:not([stroke]) {
  stroke: var(--costume-chart-bar-stroke);
  stroke-width: var(--costume-chart-bar-stroke-width);
}
/* A ring's ornament: the band from 61 % to 77 % of the radius alone — never over the arcs, never under a figure
   that reaches the band (DESIGN.md → The Costume Rule). */
[data-costume] [data-costume-scope] .costume-ring::before {
  content: "";
  position: absolute;
  inset: 0;
  background: var(--costume-ring-image);
  mask-image: radial-gradient(closest-side, transparent 60%, #000 61%, #000 77%, transparent 77%);
  pointer-events: none;
}
[data-costume] [data-costume-scope] .costume-ring[data-ring-ornament="off"]::before {
  display: none;
}
```

The print reset gains the fifteen properties at their «off» (`--costume-tip-*`: `initial`), `!important`.
Egeo's and Orbita's light scope blocks gain the twelve non-`initial` ones at «off» and the three tips as `initial`.

### 4.3 `components/ui/charts/chartTip.ts` (new)

```ts
/**
 * The dress of every chart tooltip — recharts' own (`contentStyle`), a custom one's shell, the hover tip:
 * the card, its border and its shadow, each through the costume's token with the palette's value as fallback
 * (doc/guide/grafici.md § Il vestito). Padding, font size and width stay the site's.
 */
export const CHART_TIP_DRESS = {
  background: 'var(--costume-tip-background, var(--card))',
  border: 'var(--costume-tip-border, 1px solid var(--border))',
  borderRadius: 'var(--costume-control-frame-radius, 8px)',
  boxShadow: 'var(--costume-tip-shadow, none)',
} as const;

/** A custom tooltip's shell built on an object: the same dress over today's lifted shadow. */
export const CHART_TIP_SHELL_DRESS = {
  ...CHART_TIP_DRESS,
  boxShadow: 'var(--costume-tip-shadow, 0 4px 12px rgba(0,0,0,0.15))',
} as const;

/** A custom tooltip's shell built on classes: its radius stays the class's (`rounded-lg`, which a costume
 *  reaches through `--radius`), its shadow today's `shadow-sm`. */
export const CHART_TIP_CARD_DRESS = {
  background: 'var(--costume-tip-background, var(--card))',
  border: 'var(--costume-tip-border, 1px solid var(--border))',
  boxShadow: 'var(--costume-tip-shadow, 0 1px 3px 0 #0000001a, 0 1px 2px -1px #0000001a)',
} as const;
```

- The ten `TOOLTIP_CONTENT_STYLE` (`AndamentoLine.tsx:49`, `AndamentoStoricoCharts.tsx:17`,
  `ConfrontoAnnualeCharts.tsx:18`, `EntityTrendChart.tsx:16`, `LaborMetricsChart.tsx:34`, `FireDettaglio.tsx:53`,
  `StoricoDettaglio.tsx:74`, `history/tiles/ComposizioneTile.tsx:62`, `ValoreStrumentoTile.tsx:87`,
  `RollingLineChart.tsx:19`) and the two inline `contentStyle` (`SavingsRateLineChart.tsx:72`,
  `GoalProjectionChart.tsx:72`): the `backgroundColor`, `border` and `borderRadius` lines become
  `...CHART_TIP_DRESS`. `GoalProjectionChart` keeps its own two after the spread:
  `background: 'var(--costume-tip-background, var(--popover))'`, `borderRadius:
  'var(--costume-control-frame-radius, 10px)'`. Four of the ten are a custom tooltip's shell, not a
  `contentStyle`: `AndamentoLine`'s (`LineTooltip`) and `StoricoDettaglio`'s (also `DriverMonthTooltip`'s shell)
  take `...CHART_TIP_DRESS` like the rest; `ComposizioneTile`'s and `ValoreStrumentoTile`'s, which carry today's
  lifted shadow, take `...CHART_TIP_SHELL_DRESS` in place of their `backgroundColor`, `border`, `borderRadius` and
  `boxShadow` lines. None is deleted.
- `EvoluzioneTile`'s `TOOLTIP_STYLE`: `backgroundColor`, `border`, `borderRadius` and `boxShadow` become
  `...CHART_TIP_SHELL_DRESS`.
- The eight shells built on classes (`CoastTooltip`, `ScenarioTooltip`, `RunwayTooltip`, `FanChartTooltip`,
  `ComparisonTooltip`, `FanTooltip`, `OverlayTooltip`, `UnderwaterDrawdownChart`'s `CustomTooltip`) drop `border
  border-border bg-card shadow-sm` from the className, keep `rounded-lg p-3 text-sm` and take
  `style={CHART_TIP_CARD_DRESS}`. `UnderwaterDrawdownChart`'s drops `bg-background` and `shadow-lg` and keeps its
  own two after the spread, as `GoalProjectionChart` does: `style={{ ...CHART_TIP_CARD_DRESS, background:
  'var(--costume-tip-background, var(--background))', boxShadow: 'var(--costume-tip-shadow, 0 10px 15px -3px
  #0000001a, 0 4px 6px -4px #0000001a)' }}`, built once at module level. No tooltip changes in Default.
- recharts' own `contentStyle` carries a `backgroundColor`; the dress sets the `background` shorthand after it
  (a costume may put an image there). The objects are static, so React has no property to remove on a re-render
  and prints no shorthand/longhand warning; phase A reads the console for one.
- `ChartHoverTip`: the classes `rounded-md border border-border bg-popover shadow-md` leave the `cn()` and the
  `div` gains `style={{ left: …, ...CHART_TIP_HOVER_DRESS }}`, with, in the same module,

```ts
/** The hover tip sits on the popover; its radius follows `--radius` as `rounded-md` did (a costume reaches it
 *  there), its shadow keeps today's as fallback. */
export const CHART_TIP_HOVER_DRESS = {
  background: 'var(--costume-tip-background, var(--popover))',
  border: 'var(--costume-tip-border, 1px solid var(--border))',
  borderRadius: 'calc(var(--radius) - 2px)',
  boxShadow: 'var(--costume-tip-shadow, 0 4px 6px -1px #0000001a, 0 2px 4px -2px #0000001a)',
} as const;
```

  (`rounded-md` is `--radius-md`, `calc(var(--radius) - 2px)`, `app/globals.css:58`; `shadow-md` is Tailwind's
  two layers above. X1 holds the tip's computed radius and shadow in the default theme equal to today's.)

### 4.4 The hero curve — `lib/constants/themeCostume.ts`, `components/dashboard/NetWorthSparkline.tsx`

```ts
/** What a costume may draw on the hero curve (Panoramica, Patrimonio). Every part is decorative. */
export interface CostumeChart {
  /** SVG children laid inside the plot and clipped to the area under the curve; strokes are non-scaling. */
  heroArea?: (plot: { width: number; height: number; points: ReadonlyArray<readonly [number, number]>; color: string }) => ReactNode;
  /** A mark on each point, on a 10 × 10 box, drawn only up to HERO_POINT_MARKS_MAX points. */
  heroPoint?: (color: string) => ReactNode;
  /** The mark on the last point, on a 16 × 16 box. */
  heroEnd?: (color: string) => ReactNode;
}

export const HERO_POINT_MARKS_MAX = 24;

export interface CostumeParts {
  emblems: CostumeEmblems;
  chart?: CostumeChart;
}
```

`NetWorthSparkline` gains `dress?: CostumeChart | null` (default `null`) and reads nothing itself:

```tsx
        {filled && (
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} style={{ stopOpacity: 'var(--costume-chart-area-top, 0.22)' }} />
              <stop offset="100%" stopColor={color} style={{ stopOpacity: 'var(--costume-chart-area-bottom, 0)' }} />
            </linearGradient>
            {areaPath && dress?.heroArea && (
              <clipPath id={clipId}>
                <path d={areaPath} />
              </clipPath>
            )}
          </defs>
        )}
        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {areaPath && dress?.heroArea && (
          <g clipPath={`url(#${clipId})`}>{dress.heroArea({ width: W, height: H, points: pts, color: strokeColor })}</g>
        )}
        <path d={linePath} stroke={strokeColor} fill="none" strokeLinecap="round"
          style={{ strokeWidth: 'var(--costume-chart-hero-width, 1.5)' }} />
```

The line keeps today's scaling stroke: `--costume-chart-hero-width` is in plot units, as the 1.5 is; only a
part's own strokes (`heroArea`) are non-scaling.

(`clipId` from the same `useId` as `gradId`; a `clipPath` and its user sit in ONE svg, so the reference is the
document's own.) After the svg, outside the hover layer, the marks — HTML, as the hover dot is, because the plot
is stretched:

```tsx
      {dress && (dress.heroPoint || dress.heroEnd) && (
        <div className="pointer-events-none absolute inset-0 print:hidden" aria-hidden="true">
          {dress.heroPoint && pts.length <= HERO_POINT_MARKS_MAX && pts.slice(0, -1).map(([x, y], index) => (
            <span key={index} className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${(y / H) * 100}%` }}>
              {dress.heroPoint!(strokeColor)}
            </span>
          ))}
          {dress.heroEnd && (
            <span className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pts[pts.length - 1][0]}%`, top: `${(pts[pts.length - 1][1] / H) * 100}%` }}>
              {dress.heroEnd(strokeColor)}
            </span>
          )}
        </div>
      )}
```

The layer positions against the caller's `relative` box, as the hover layer does (the file's header, line 9).
**That box stretches every svg inside it**: `components/dashboard/overview/PatrimonioTile.tsx:219` reads
`[&_svg]:absolute [&_svg]:inset-0 [&_svg]:h-full [&_svg]:w-full`, which would blow a mark's own svg up to the
whole plot — the four variants become `[&>div>svg]:…` (the plot's svg is the grandchild; a mark's sits deeper).
`PatrimonioTile` gains
`chartDress?: CostumeChart | null` and passes it down; `components/dashboard/overview/PanoramicaPage.tsx` (the
Panoramica's client body: `app/dashboard/(panoramica)/page.tsx` is a server component) and
`app/dashboard/assets/page.tsx` read `const chartDress = useCostumeParts()?.chart ?? null;` and pass it to
`PatrimonioTile`. `PanoramicaSeedStage` renders no `PatrimonioTile` and passes nothing. The landing passes nothing.
`components/pension/tiles/FondoOggiTile.tsx` passes nothing: it is not the hero.

### 4.5 The ring — `components/ui/ring-chart.tsx:66`

The box `<div className="relative" style={{ width: size, height: size }}>` gains the class `costume-ring` and
`data-ring-ornament={inHole && !ringFigureClearsOrnament(size, inHole.length) ? 'off' : undefined}`, with, in
`lib/utils/ringChart.ts` beside `ringCenterMaxChars`:

```ts
/** The inner edge of a costume's ornament band, as a share of the ring's outer radius (the CSS mask's 60 %). */
export const RING_ORNAMENT_INNER = 0.6;

/** Whether a figure of `chars` characters in the hole stays inside the ornament band's inner edge: its block's
 *  corner (half its width, the same reach `ringCenterMaxChars` reads) against 60 % of the outer radius. */
export function ringFigureClearsOrnament(size: number, chars: number): boolean {
  const font = ringCenterFontPx(size);
  const halfWidth = (chars * font * MONO_ADVANCE_EM) / 2;
  const reach = (font + LABEL_BLOCK_PX) / 2;
  return Math.hypot(halfWidth, reach) <= (size / 2) * RING_ORNAMENT_INNER;
}
```

A ring whose figure stands above it (`data-ring-center="above"`) keeps the ornament: its hole is empty.

## 5. Constraints and traps

- **`.recharts-*` class names are recharts 3's** (`package.json`: `^3.3.0`): U1 renders one real chart of each
  kind in jsdom and asserts the classes exist, so an upgrade that renames one turns it red.
- **CSS beats an SVG presentation attribute, not an inline `style`**: recharts writes `stroke`, `stroke-width`
  and `stroke-dasharray` as attributes (X1 holds the computed values).
- **`stroke-opacity: 1` on the grid** undoes `CoastFireProjectionChart`'s 0.5 in a costume only: the third
  accepted difference of criterion 4.
- **A bar that names its own stroke keeps it** (Storico's current year, `StoricoDettaglio.tsx` `<Cell stroke>`):
  the costume's outline dresses only the bars without one.
- **The ring's ornament is a `::before`, painted above the arcs' svg**: the mask's outer stop at 77 % is what
  keeps it off the data.
- **`stopOpacity` in `style`, not as the attribute**: a custom property resolves in a CSS property.
- **The plot is stretched** (`preserveAspectRatio="none"`): a part's stroke is `vectorEffect="non-scaling-stroke"`
  (a line's width and its dashes are then in screen px); a mark is HTML positioned in %.
- **`NetWorthSparkline`, `PatrimonioTile`, `RingChart` and the chart files import no context**: a component that
  imports `ColorThemeContext` pulls `AuthContext → Firebase` into every test that renders it (temi.md).
- **A tooltip's object is `as const` at module level** (grafici.md): the spread keeps it so.
- **`mask-image`** is unprefixed in every browser the app serves (Safari ≥ 15.4); no `-webkit-` twin.
- **No `url(#` in a scope block** (U1): adopted (c).
- **The print reset gains the fifteen properties in the same commit; the hero's marks are `print:hidden`.**
- **Invented figures only in any screenshot. No dependency.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (extended) | fifty-nine names; the fifteen in every costume's light block and in the print reset; the three `--costume-tip-*` read only inside a `var()` with a fallback, anywhere under `components/`; no scope block holds `url(#`; the section's rules name the four recharts classes. `__tests__/chartDress.test.tsx` (new, `dom`): a `LineChart`, an `AreaChart` and a `BarChart` imported from the door, each with `width={400} height={200}` (no `ResponsiveContainer`: jsdom's `ResizeObserver` is a stub), a `CartesianGrid` and its series with `isAnimationActive={false}` on three invented points, carry `.recharts-cartesian-grid`, `.recharts-line-curve`, `.recharts-area-curve`, `.recharts-bar-rectangle` | rename a class in the CSS; read `var(--costume-tip-shadow)` bare |
| U2 | `__tests__/chartTip.test.ts` (new) | a source scan: no file under `components/` declares `backgroundColor: 'var(--card)'` beside a `border: '1px solid var(--border)'`; every file that imports `Tooltip` from `@/components/ui/charts/recharts` (every custom chart tooltip among them) and `components/ui/chart-hover.tsx` import `chartTip`; no chart tooltip's className holds `bg-card` or `bg-background`; the four objects' fallbacks are today's values | restore one local copy |
| U3 | `__tests__/netWorthSparkline.test.tsx` (extended, `dom`) | without `dress`: the DOM of today but the two stops' opacity and the stroke width in `style`; with the three parts: a `clipPath` and a `g` that reads it, one mark per point but the last, the end mark at the last point's percentages; twenty-five points: no per-point mark, the end mark still | drop the `<= HERO_POINT_MARKS_MAX` guard |
| U4 | `__tests__/ringChart.dom.test.tsx` (extended), `__tests__/ringChart.test.ts` (extended) | the ring's box carries `costume-ring`; the figure and its label are its children as today; a hole figure at `ringCenterMaxChars(size)` characters → `data-ring-ornament="off"`, a three-character one and a figure above the ring → no attribute; `ringFigureClearsOrnament`: true for 3 characters at 120, false at the hole's maximum, at 120 and at 160 | remove the class; answer `true` always |
| X1 | `e2e/theme.costume.spec.ts` (two tests more) | Storico in Egeo with a probe stylesheet (`page.addStyleTag`) setting `--costume-chart-grid: rgb(255, 0, 0)`, `-dash: 1 5`, `--costume-chart-line-cap: round`, each `!important`, on `[data-costume-scope]` (the theme's scope block declares the same properties at a higher specificity): the first grid line's computed `stroke`, `stroke-dasharray` and the first curve's `stroke-linecap` are those; in the default theme the same probe changes nothing. FIRE in Egeo: the grid's stroke is `--border`'s colour | strip the gate from the grid rule |
| X2 | `e2e/theme.costume.spec.ts` (one test more) | Panoramica in Egeo with a probe stylesheet (`page.addStyleTag`) setting `--costume-ring-image: linear-gradient(red, red) !important` on `[data-costume-scope]`: on the first ring without `data-ring-ornament="off"`, read on a screenshot, the pixel straight above the centre at 70 % of the radius is the probe's red; the centre pixel and a pixel at 86 % of the radius (on an arc) are not red | widen the mask's hole to 100 % |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`; detached
`perf:build`, `perf:serve` and `perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` (no route
more than 0.2 KB gz above its starting value). B.
`npx playwright test e2e/theme e2e/history e2e/fire e2e/overview e2e/ring-chart e2e/assets.andamento
e2e/patrimonio e2e/cashflow e2e/pension`, headless, in the app's Terminal panel. C. A
throwaway Playwright script on the fixtures: every page with a chart (Panoramica, Patrimonio › Andamento,
Cashflow › Analisi, Rendimenti, Storico, FIRE's five tabs, Previdenza) at 1440 and 390, in Default, one palette
theme, Egeo and Orbita, light and dark, each with a tooltip open — before and after: the only accepted
differences are those three FIRE grids in Egeo and Orbita; the console prints no style warning. D. The impeccable detector on Storico in Egeo. E. A
print preview of Storico from Egeo: the palette's grid, no mark. F. **The owner, in production after the PR to
`main`**: his charts as before in his theme. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/grafici.md` — a new § «Il vestito»: the four recharts classes and why CSS; a series keeps its
  width; the tooltip's four objects (`chartTip.ts`) replace «module-level objects on `var(--card)`» in the
  tooltip rule; the hero's three parts and why the marks are HTML; the ring's mask. Its open contradiction is
  written down as it is: `AndamentoStoricoCharts.tsx` renders recharts' `<Legend>` in its three charts (68, 134,
  196) (§ Per-page blind spots). The same § «Il vestito» holds the fifteen properties' table with their «off».
- `doc/guide/temi.md` § Il costume — one line pointing to grafici.md § Il vestito for the fifteen properties,
  and «a filter is a function, never `url(#`».
- DESIGN.md, by hand: **The Costume Rule** (363), after «a glow on the primary action» → adds «a dress for the
  charts (the grid, the stroke's caps, a bar's outline, the tooltip, an ornament inside a ring that never
  reaches its figure nor its arcs, a mark on the hero curve's points) that changes no colour of the data».
- CLAUDE.md — «Latest» replaced. `doc/esperienza/README.md` § 6 — the row of 40 to `implemented`.

## 10. Declared out of scope

- Each costume's values and parts → its own spec (ESP-44…66, the even numbers).
- A mark on a recharts series' last point, a patterned area on a recharts chart → not planned (adopted (e)).
- The Sankey (Nivo, hexes from `SANKEY_COSTUME_TOKEN`) and its tooltip, the heatmaps, the HTML bars → unchanged
  (adopted (h)); doc/guide/grafici.md § Per-page blind spots says the Sankey's tooltip wears no costume.
- The 3px HTML bars' «head» → not planned: a head on three pixels is not seen.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-40-temi-vestito-dei-grafici.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ Il costume, com'è dopo ESP-39), doc/guide/panoramica.md e
  doc/guide/patrimonio.md (la curva dell'eroe), la Ring Rule e la Costume Rule in DESIGN.md,
  doc/guide/grafici.md (la porta di recharts, i tooltip), doc/guide/velocita.md e
  doc/guide/e2e-playwright.md PRIMA di scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-39 sia implementata e ritirata (la sua
riga non è più nell'indice § 6, `COSTUME_SCOPE_PROPERTIES` ha quarantaquattro nomi e `CostumeParts` esiste:
questa spec aggiunge quindici proprietà alla lista e un campo a `CostumeParts`; se non lo è, fermati e dimmelo). Due: fai gli screenshot «prima» del § 7.C sulle fixture: con ogni proprietà a
«off» nessun grafico cambia di un pixel, salvo le tre griglie FIRE in Egeo e Orbita del § 2.

Implementa la spec così com'è scritta, nell'ordine: le quindici proprietà con i loro «off» e il CSS
sulle classi di recharts con U1, `components/ui/charts/chartTip.ts` e le copie locali che spariscono
con U2 (trova le dichiarazioni dove stanno oggi: i grafici a richiesta ne hanno spostate alcune),
`CostumeChart` e la curva dell'eroe con U3, l'ornamento dell'anello con U4, poi X1 e X2; poi
il budget, il confronto pixel per pixel, i documenti del § 9 e la riga 40 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.
Il codice del § 4 è già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un grafico cambia di un pixel con le proprietà a «off» (oltre alle tre griglie FIRE); un
tooltip cambia in Default; la console stampa un avviso di stile shorthand/longhand; una serie sparisce o
si sbianca con un filtro (il filtro non è mai `url(#`); il tooltip di un grafico perde il bordo o il
raggio che aveva; l'svg della curva dell'eroe nella tessera di Patrimonio si deforma; una rotta sale
di più di 0,2 KB gz.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Con il commit in develop ricordami la PR develop → main (regola dell'indice § 8): la mia fase F è in
produzione, dopo il merge.

Oltre ad automatizzare le fasi B–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — one dress for twenty chart files through CSS on a library's
classes, a shared tooltip contract and the hero curve's parts, under a zero-pixel bound.
Estimated size: M (1 new source file, about 29 touched — twenty-one of them only swap a tooltip's dress for a
spread or a style —, 5 Vitest files, 3 E2E tests, 3 documents).

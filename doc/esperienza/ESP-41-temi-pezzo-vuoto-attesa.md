# ESP-41 — Temi: a costume's piece on the Panoramica, and its drawing beside an absence and in a wait

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39 (`CostumeParts`, `useCostumeParts`,
> `EmblemSvg`, the box that reserves a drawing's place), on ESP-40 (`CostumeParts.chart`), on ESP-36 (the
> Panoramica's body in `components/dashboard/overview/PanoramicaPage.tsx`, its seeded stage, `AuthWaitFallback`)
> and on ESP-04 (`EMPTY_OWNER_LINK_CLASS` in `empty-state.tsx`), all retired. Written on 2026-12-05; every
> `file:line` is cited @ a17ae44d, before those sessions moved the lines: the names are what to look for. Decisions **79**, **81**, **83** and **88** (a piece of its own on the Panoramica; a drawn empty
> state and a drawn wait, beside the words) and the cards «Il pezzo», «Lo stato vuoto», «L'attesa» of each approved
> comp. No costume is dressed here: Orbita's resource bar becomes the first piece, unchanged to the eye; Egeo and
> Orbita declare no drawing and their own specs (ESP-44, ESP-46) give them theirs.

## 1. The problem today (evidence on the code)

- **The one piece is a boolean.** `ThemeCostume` is `{ resourceBar: boolean }` (`lib/constants/colorTheme.ts:34-36`)
  and `ResourceBar` (`components/dashboard/overview/ResourceBar.tsx:15-33`) reads it: four figures, the same for
  whoever says `true`. Twelve costumes have twelve different pieces (a frieze, a T-account, a hundred seats, a
  moon), and a flag per piece would put every piece's code in the Panoramica's chunk for everyone.
- **The bar is in the page's graph.** The Panoramica's body (`components/dashboard/overview/PanoramicaPage.tsx`;
  `app/dashboard/page.tsx:63` and 522 @ a17ae44d) imports it statically and mounts it under the header; the
  Default theme pays for it. Nothing stands in its place in the page's loading branch (401-406 @ a17ae44d) nor in
  the auth wait (`components/layout/AuthWaitFallback.tsx`), and the seeded stage draws the bar at hydration only
  (the theme's server snapshot is `'default'`): in Orbita at 1440 the verdict lands 75px lower than it was first
  drawn, at every reload.
- **An absence has no place for a drawing.** `EmptyState` (`components/ui/empty-state.tsx:30-37`) is a `<p>` and an
  optional action in a column; DESIGN.md forbids the illustration three times (lines 262, 687 and 1476). Decision
  88 lets a costume put a small drawing BESIDE the words; twenty-two call sites in fourteen files rendered the
  shared `EmptyState` @ a17ae44d (`components/cashflow/AndamentoStoricoSection.tsx` keeps a local one of its own,
  untouched here) and the sessions before this one added more.
- **A wait has no place for one either.** `TileGridSkeleton` (`components/ui/tile-grid-skeleton.tsx:90-111`) is
  rendered in twenty-eight files @ a17ae44d, the auth wait included (`components/layout/AuthWaitFallback.tsx`,
  inside `CostumeScope`):
  the verdict's three bars, then the grid. Its `role="status"` is the one announcement of the wait.

## 2. Goal and acceptance criteria

1. A costume's piece is a component of its lazy module, drawn in a slot under the Panoramica's header at ≥ 1440
   only; the registry says, synchronously, whether a costume has one and how tall its slot is, and the costume's
   CSS says the same height (`--costume-piece-height`), so the slot's box needs no JavaScript. Proof: U1, U2.
2. The slot keeps its height from the document's first frame to the piece's arrival — the auth wait, the seeded
   stage and the page's loading branch included: nothing under it moves, at a first load and at a reload. Proof:
   X1.
3. Orbita's resource bar is that mechanism's first piece: same four figures, same text, same box. The Default
   theme no longer loads its code. Proof: U3, X1, the budget of § 7.A.
4. `EmptyState` in a costume that declares a drawing shows it at 64px beside the words; the words, the action and
   their order do not change by one character; in every other theme its DOM is today's. Proof: U4.
5. `TileGridSkeleton` in a costume that declares one shows the wait's drawing at the right of the verdict's bars,
   from `tablet:` up, inside the one `role="status"` and hidden from the reader; its five steps light one after
   another and stand still under `prefers-reduced-motion`. Proof: U5, U6, X2.
6. Below `desktop:` no piece is mounted and no first screen changes. Proof: U1, `mobile:census` and
   `mobile:budget` green (§ 7.A).

## 3. Decisions

**Owner's.** 79, 81 (every costume has a piece of its own on the Panoramica); 83, 88 (the drawing beside the
words, which stay word for word; Default does not change; DESIGN.md's rule becomes «never an illustration in
place of the words»); the Costume Rule's limit of 2026-11-12, kept: «nothing moves, or it stops under
`prefers-reduced-motion`», and the piece at ≥ 1440 only.

**Adopted, reversible.**
- The slot's height is a number in the registry, not a measure: the page cannot ask a module it has not fetched.
  The box itself is CSS: the costume's scope block declares the same number as `--costume-piece-height` and one
  gated rule sizes the slot with it, so the box is in the server's HTML, before hydration (the theme's server
  snapshot is `'default'`: a box that waited for `useThemeCostume()` would open at hydration, under a verdict
  already painted). `__tests__/costumeParts.test.ts` holds the two numbers equal. The piece fills the slot
  (`h-full`); a piece whose content is taller is a red test, not a taller page.
- A piece is drawn on an account with at least one asset and a total above zero — the bar's gate of today
  (`selectResourceBar`, `lib/utils/overviewSummary.ts:142`), now the slot's, for every costume: one synchronous
  rule the page can apply before the module arrives. Inside that gate a piece always fills its slot; what it
  lacks (no movement this month, no goal) it says in words, in place.
- While the Panoramica waits — for the session, for its data — the slot is reserved: the verdict's bars sit
  where the verdict will. An account with no asset sees it close at every load the persisted cache does not
  serve (the first one, another device, an expired copy).
- The piece reads a module of its own: `selectResourceBar` and the gate live in `lib/utils/costumePiece.ts`, so
  Orbita's chunk — fetched on every page by whoever wears Orbita — does not carry `overviewSummary.ts` and the
  verdict's builder with it.
- The boxes of the empty drawing and of the wait's drawing are React's (the registry's flags), not CSS: in the
  server's HTML of the auth wait the wait's drawing is absent and arrives at hydration — the verdict's bars get
  narrower, nothing moves vertically (the bars' block is 84px tall, the box 46). A blind spot of
  `doc/guide/temi.md`, not a defect.
- The wait's drawing has exactly FIVE steps, a cycle of six beats of 300ms (the fifth step stays two beats), and
  its still form is the first three lit — the comps' picture. One contract for twelve drawings; four `@keyframes`
  in all (the first step takes none).
- The wait's drawing is absent on a phone: beside a 288px bar on a 390px screen it has no room, and under the
  bars it would add a row the page does not have.
- The empty drawing is 64px at every width, on the left of the words, top-aligned.

**Overturned.** DESIGN.md «An empty state is never an illustration» (262), «No icon, no title, no centring» (687)
and «Don't draw an illustration for an empty state» (1476), for a costume theme only (§ 9). The 2026-09-01 removal of the centred, floating illustration
stands: this one is beside the words, still, and never the largest thing in the tile.

## 4. Solution

### 4.1 `lib/constants/colorTheme.ts`

```ts
/** A costume's piece on the Panoramica: its slot's height at ≥ 1440, in px (the piece fills it). */
export interface CostumePieceMeta {
  height: number;
}

/**
 * What a costume theme adds beyond its CSS, said HERE so the page knows it before the costume's module
 * arrives: a piece on the Panoramica at ≥ 1440 only (owner, 2026-11-12), a drawing beside an absence's
 * words, a drawing in the wait. `__tests__/costumeParts.test.ts` holds each equal to the module.
 */
export interface ThemeCostume {
  piece: CostumePieceMeta | null;
  emptyArt: boolean;
  waitArt: boolean;
}
```

`egeo: { …, costume: { piece: null, emptyArt: false, waitArt: false } }`,
`orbita: { …, costume: { piece: { height: 59 }, emptyArt: false, waitArt: false } }` — 59 is the bar's box of
today: 1 + 10 + 15 + 4 + 18 + 10 + 1 (the border, `py-2.5`, the eyebrow's 10px on a 1.5 line, `mt-1`, the
figure's `text-[18px] leading-none`). `resourceBar` is gone from the file and from
`__tests__/costumeScope.test.tsx` (its stub of a costume becomes `{ piece: null, emptyArt: false, waitArt: false }`).

The file also gains the slot's one class, read by the slot (§ 4.3) and by the auth wait, which must not import
the slot's module:

```ts
/** The box of a costume's piece: out of the flow (`hidden`) until the costume's gated rule sizes it. */
export const COSTUME_PIECE_SLOT_CLASS = 'costume-piece-slot hidden';
```

`COSTUME_SCOPE_PROPERTIES` (`lib/constants/themeCostume.ts`) gains `'--costume-piece-height'` at its end, after
`--costume-tip-shadow` — **sixty in all**. Orbita's scope block declares `--costume-piece-height: 59px;`, Egeo's
`--costume-piece-height: initial;` (a costume with no piece yet), and the print reset names it with the others.

### 4.2 `lib/constants/themeCostume.ts`

```ts
import type { ComponentType, ReactNode, SVGProps } from 'react';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

/** The hand of a drawing: width, caps, joins, never a colour. */
export type CostumeHand = Pick<SVGProps<SVGSVGElement>, 'strokeWidth' | 'strokeLinecap' | 'strokeLinejoin' | 'shapeRendering' | 'style'>;

/** A piece reads the Panoramica's payload and nothing else it is handed. */
export interface CostumePieceProps {
  overview: DashboardOverviewPayload;
}

/** The side of the drawing beside an absence's words, in px. */
export const EMPTY_ART_SIZE = 64;
export interface CostumeEmptyArt {
  hand: CostumeHand;
  art: EmblemArt;
}

/** The box every wait's drawing is right-aligned in: the widest and the tallest of the twelve. */
export const WAIT_ART_BOX = { width: 176, height: 46 } as const;
export interface CostumeWaitArt {
  viewBox: string;
  /** The drawing's own size, within `WAIT_ART_BOX`. */
  width: number;
  height: number;
  hand: CostumeHand;
  /** What is always drawn: the ground, the five steps unlit. */
  base: ReactNode;
  /** The five steps lit, drawn over `base` in reading order. */
  steps: readonly [ReactNode, ReactNode, ReactNode, ReactNode, ReactNode];
}

export interface CostumeParts {
  emblems: CostumeEmblems;
  chart?: CostumeChart;
  piece?: ComponentType<CostumePieceProps>;
  empty?: CostumeEmptyArt;
  wait?: CostumeWaitArt;
}
```

`CostumeEmblems['hand']` becomes `CostumeHand`. Both imports are `import type`: the module stays safe on the
server and in the node tests.

### 4.3 The slot — `components/dashboard/overview/CostumePieceSlot.tsx` (new)

```tsx
'use client';

import { useCostumeParts } from '@/contexts/ColorThemeContext';
import { COSTUME_PIECE_SLOT_CLASS } from '@/lib/constants/colorTheme';
import { useCompactLayout } from '@/lib/hooks/useCompactLayout';
import { hasCostumePiece } from '@/lib/utils/costumePiece';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

/**
 * The place of a costume's piece under the Panoramica's header, at ≥ 1440 only (DESIGN.md → The Costume
 * Rule). Its box is CSS — out of the flow in every theme but a costume that declares `--costume-piece-height`
 * (`app/globals.css`) — so it is in the server's HTML and the same before the piece's module arrives, while the
 * page waits for its data (`overview: null`) and after; an account a piece has nothing to draw for has no slot.
 */
export function CostumePieceSlot({ overview }: { overview: DashboardOverviewPayload | null }) {
  const Piece = useCostumeParts()?.piece;
  const compact = useCompactLayout();
  if (overview && !hasCostumePiece(overview)) return null;
  return (
    <div data-costume-piece="" className={COSTUME_PIECE_SLOT_CLASS}>
      {Piece && overview && !compact && <Piece overview={overview} />}
    </div>
  );
}
```

`app/globals.css`, in the gated section (1440px is `--breakpoint-desktop`, line 63):

```css
/* A costume's piece (CostumePieceSlot): in the flow only where the costume declares its height, on a screen of
   1440 and more. The bottom margin is the row gap of its parent (`space-y-4` writes it on this element), taken
   back where no height is declared: a costume without a piece shows no gap. */
@media screen and (min-width: 1440px) {
  [data-costume] [data-costume-scope] .costume-piece-slot {
    display: block;
    height: var(--costume-piece-height, 0px);
    margin-block-end: min(var(--costume-piece-height, 0px), 1rem);
  }
}
```

`lib/utils/costumePiece.ts` (new) takes `selectResourceBar` and `ResourceFigure` out of
`lib/utils/overviewSummary.ts` — its imports are types only — and adds the gate, above `selectResourceBar`, which
now opens with `if (!hasCostumePiece(overview)) return [];`:

```ts
/** Whether a costume's piece has something to draw: an asset, and a total above zero (Sintesi prints no rows below it). */
export function hasCostumePiece(overview: DashboardOverviewPayload): boolean {
  return overview.flags.assetCount > 0 && overview.metrics.totalValue > 0;
}
```

`components/dashboard/overview/PanoramicaPage.tsx` (the Panoramica's client body; `app/dashboard/(panoramica)/page.tsx`
is a server route this spec does not touch): the imports of `ResourceBar` and of `selectResourceBar` go; the mount
under the header becomes `<CostumePieceSlot overview={overview} />` under the same comment, reworded «A costume's
piece, at ≥ 1440 only: nothing in a theme without one»; the loading branch becomes

```tsx
      <PageContainer>
        {pageChrome}
        <CostumePieceSlot overview={null} />
        <TileGridSkeleton />
      </PageContainer>
```

(`PageContainer` and the ready branch's wrapper both space their children by `space-y-4`: the bars sit where the
verdict will.) The failed branch has no slot.

The frames before the page reserve the slot too:

- `PanoramicaSeedStage` (same file): `<ResourceBar figures={selectResourceBar(seed.overview)} />` becomes
  `<CostumePieceSlot overview={seed.overview} />` — the page's gate, on the seed; the piece itself arrives after
  hydration, into a box the HTML already holds.
- `components/layout/AuthWaitFallback.tsx` (`'use client'`) reads `usePathname()` and draws, between the header's
  silhouette and the skeleton, `{pathname === '/dashboard' && <div data-costume-piece="" className={COSTUME_PIECE_SLOT_CLASS} />}`
  — the bare box, not the slot's component: the dashboard layout's graph gains a class name and no module. The
  auth wait of every other route is today's.

An account with no asset has the box in the auth wait and loses it when its seed or its payload says so.

### 4.4 Orbita's piece

`components/dashboard/overview/ResourceBar.tsx` loses `useThemeCostume` and its gate, reads `selectResourceBar`
from `@/lib/utils/costumePiece` and takes the piece's props:

```tsx
export function ResourceBar({ overview }: CostumePieceProps) {
  const figures = selectResourceBar(overview);
  return (
    <dl aria-label="Quadro rapido" className="flex h-full gap-px border border-border bg-border">
      {/* …the cells, unchanged… */}
    </dl>
  );
}
```

and `components/costumes/orbita.tsx` gains `piece: ResourceBar` (a static import: the file now belongs to
Orbita's chunk). The `dl` is no longer `hidden desktop:flex`: the slot owns the width gate. The cells are the
file's of the day, the `dt`'s `costume-resource-label` class included.

### 4.5 The drawing beside an absence — `components/ui/empty-state.tsx`

The file gains `'use client'`; `EmptyState` becomes the function below and the rest of the file (`EmptyStateProps`,
`EMPTY_OWNER_LINK_CLASS`) stays. Its new imports: `useCostumeParts` and `useThemeCostume` from
`@/contexts/ColorThemeContext`, `EMPTY_ART_SIZE` from `@/lib/constants/themeCostume`, `EmblemSvg` from
`@/components/ui/theme-costume`.

```tsx
export function EmptyState({ message, action, className }: Readonly<EmptyStateProps>) {
  const drawn = useThemeCostume()?.emptyArt ?? false;
  const empty = useCostumeParts()?.empty;
  const words = (
    <>
      <p className="text-[13px] leading-[1.45] text-muted-foreground">{message}</p>
      {action && <div className="mt-3.5">{action}</div>}
    </>
  );
  if (!drawn) return <div className={cn('flex min-w-0 flex-col', className)}>{words}</div>;
  return (
    <div className={cn('flex min-w-0 items-start gap-4', className)}>
      <span aria-hidden="true" className="flex shrink-0 print:hidden" style={{ width: EMPTY_ART_SIZE, height: EMPTY_ART_SIZE }}>
        {empty && <EmblemSvg art={empty.art} hand={empty.hand} size={EMPTY_ART_SIZE} />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">{words}</div>
    </div>
  );
}
```

The box is there from the first frame (the registry's `emptyArt`), the art when the module arrives: the words
never move. The file's comment gains the costume's exception and keeps the 2026-09-01 paragraph.

### 4.6 The drawing in a wait

`components/ui/theme-costume.tsx` gains:

```tsx
/** A costume's drawing in a wait: decorative, silent — the wait is announced by the block that holds it. */
export function CostumeWait() {
  const drawn = useThemeCostume()?.waitArt ?? false;
  const wait = useCostumeParts()?.wait;
  if (!drawn) return null;
  return (
    <span
      aria-hidden="true"
      data-costume-wait=""
      className="ml-auto hidden shrink-0 items-end justify-end tablet:flex print:hidden"
      style={{ width: WAIT_ART_BOX.width, height: WAIT_ART_BOX.height }}
    >
      {wait && (
        <svg width={wait.width} height={wait.height} viewBox={wait.viewBox} focusable="false" fill="none" stroke={COSTUME_PAINT.ornament} {...wait.hand}>
          {wait.base}
          {wait.steps.map((step, index) => (
            <g key={index} className="costume-wait-step" data-step={index + 1}>
              {step}
            </g>
          ))}
        </svg>
      )}
    </span>
  );
}
```

`TileGridSkeleton` (`tile-grid-skeleton.tsx:100`) draws it beside the verdict's bars, inside its `role="status"`:

```tsx
      {verdict && (
        <div className="flex items-end gap-6">
          <VerdictSkeleton className="min-w-0 flex-1 pt-1" axis={axis} />
          <CostumeWait />
        </div>
      )}
```

`VerdictSkeleton` alone (a page that keeps its own controls beside the bars) draws none. In `app/globals.css`,
at the end of the gated section and before the print reset:

```css
/* A wait's five steps (components/ui/theme-costume.tsx → CostumeWait): still, the first three are lit; where
   motion is welcome they light one after another on six beats of 300ms and start again. */
[data-costume] [data-costume-scope] .costume-wait-step {
  opacity: 0;
}
[data-costume] [data-costume-scope] .costume-wait-step:is([data-step='1'], [data-step='2'], [data-step='3']) {
  opacity: 1;
}
@media (prefers-reduced-motion: no-preference) {
  [data-costume] [data-costume-scope] .costume-wait-step[data-step='2'] { animation: costume-wait-2 1800ms step-end infinite; }
  [data-costume] [data-costume-scope] .costume-wait-step[data-step='3'] { animation: costume-wait-3 1800ms step-end infinite; }
  [data-costume] [data-costume-scope] .costume-wait-step[data-step='4'] { animation: costume-wait-4 1800ms step-end infinite; }
  [data-costume] [data-costume-scope] .costume-wait-step[data-step='5'] { animation: costume-wait-5 1800ms step-end infinite; }
}
@keyframes costume-wait-2 { 0% { opacity: 0; } 16.67%, 100% { opacity: 1; } }
@keyframes costume-wait-3 { 0% { opacity: 0; } 33.33%, 100% { opacity: 1; } }
@keyframes costume-wait-4 { 0% { opacity: 0; } 50%, 100% { opacity: 1; } }
@keyframes costume-wait-5 { 0% { opacity: 0; } 66.67%, 100% { opacity: 1; } }
```

The first step is lit for the whole cycle and takes no animation.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **`useMediaQuery` answers `false` on the server and during hydration** (`lib/hooks/useMediaQuery.ts:5-6`), so
  `useCompactLayout()` says «not compact» for one frame on a phone. The piece is not there yet (its module and
  the payload both arrive after hydration) and the slot is `hidden` in CSS: the hook saves a phone the piece's
  render, the class is what hides it.
- **`toBeHidden()` on `dl[aria-label="Quadro rapido"]`** (`e2e/theme.orbita.mobile.spec.ts:49`,
  `theme.orbita.tablet.spec.ts:24`) stays green on an element that is no longer in the DOM; do not rewrite it as
  `not.toBeVisible()` on a count.
- **A `@keyframes` block is not a gated selector.** The scan of `__tests__/themeCostume.test.ts` «every selector
  of the section starts with the gate» reads `0%` and `16.67%, 100%` as selectors unless it skips the at-rule: the scan skips `@keyframes`
  bodies, and U6 holds that every `animation:` naming `costume-wait-` sits inside the motion query.
- **The theme's server snapshot is `'default'`.** In the server's HTML `useThemeCostume()` and `useCostumeParts()`
  answer `null`: whatever must hold its place before hydration is CSS behind the `data-costume` attribute the
  boot script writes — the slot is; the empty drawing's box and the wait's box are not (§ 3).
- **`space-y-4` writes its gap on the element itself** (`:where(.space-y-4 > :not(:last-child))`, `margin-block-end`,
  zero specificity — Tailwind 4.3): the slot's gated rule overrides it, and a `display: none` slot takes no gap.
- **`EmptyState` becomes a client component.** Its importers are client files already (fourteen @ a17ae44d;
  `git grep -l "components/ui/empty-state'"` lists the day's); a server file
  that imports it later still renders it. Its `className` callers pass margins only (`mt-2`, `mt-3`, `py-2`,
  and `TransactionFeed.tsx:550` a pass-through): none assumes the column.
- **The piece must not read the costume itself.** The slot renders the active costume's piece; a piece that
  called `useThemeCostume()` to decide whether to draw would repeat the gate the registry owns.
- **The bar's file leaves the Panoramica's graph only if nothing else imports it.** After § 4.4 its one importer
  is `components/costumes/orbita.tsx`; `npx knip` and the chunk listing of § 7.A hold it.
- **No figure of a piece is new.** A piece prints what a tile prints, with the tile's rounding (The Costume
  Rule's «printed twice» clause, which stays the one place it is allowed and stays above `desktop:`).

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/costumePieceSlot.test.tsx` (new, `dom`) | in Orbita, in scope, before the parts resolve: one `[data-costume-piece]` whose class is `COSTUME_PIECE_SLOT_CLASS`, with no inline style, empty; after: the `dl` inside it; `overview: null` → the slot, empty; no asset or a total of zero → no slot; Default, Egeo, out of scope → the slot, empty (CSS keeps it out of the flow); `useCompactLayout` stubbed `true` → the slot without the `dl`; `AuthWaitFallback` with `usePathname` mocked to `/dashboard` → one `[data-costume-piece]` before the `role="status"` block, to `/dashboard/assets` → none | drop `!compact`; return `null` while `Piece` is undefined; drop the pathname's condition |
| U2 | `__tests__/costumeParts.test.ts` (extended) | for every `COSTUME_THEMES` member: `Boolean(parts.piece)` equals `meta.piece !== null`, `Boolean(parts.empty)` equals `meta.emptyArt`, `Boolean(parts.wait)` equals `meta.waitArt`; a `wait` has five steps and a size within `WAIT_ART_BOX`; the costume's scope block in `app/globals.css` declares `--costume-piece-height` as the registry's height in px, `initial` where the registry has no piece | set Orbita's `piece` to `null` in the registry; declare `--costume-piece-height: 40px` in Orbita's block |
| U3 | `__tests__/resourceBar.test.tsx` (rewritten on the new props), `__tests__/costumePiece.test.ts` (new: the cases of `selectResourceBar` move here from `overviewSummary.test.ts`) | the `dl` named «Quadro rapido» lists the four figures of `selectResourceBar(overview)` and is `h-full`; `hasCostumePiece` is false on no asset and on a total of zero, and `selectResourceBar` is `[]` exactly there | `>= 0` in `hasCostumePiece` |
| U4 | `__tests__/emptyState.test.tsx` (new, `dom`) | Default and a costume with `emptyArt: false`: the DOM is `div.flex-col > p (+ div.mt-3.5)`, no `span`; a stubbed costume with `emptyArt: true`: a 64px `aria-hidden` box first, empty before the parts and holding one `svg` after, then the same `p` text and the same action; the message's text is equal in the three cases | render the art without the box (the box is gone before the parts) |
| U5 | `__tests__/tileGridSkeleton.dom.test.tsx` (new, `dom`) | a stubbed costume with `waitArt: true`: inside the one `role="status"`, an `aria-hidden` `[data-costume-wait]` of 176×46 holding an `svg` with five `.costume-wait-step` numbered 1–5; `verdict={false}` → none; Default → the skeleton's DOM of today under the new row wrapper | put `CostumeWait` outside the `role="status"` block |
| U6 | `__tests__/themeCostume.test.ts` (extended) | every `animation:` whose name starts `costume-wait-` is inside `@media (prefers-reduced-motion: no-preference)`; the four `@keyframes` exist; the still rule lights steps 1–3; the gate scan skips `@keyframes` bodies and still fails on an ungated selector; the list of scope properties ends with `--costume-piece-height` (sixty) and the print reset names it; the slot's rule sits inside `@media screen and (min-width: 1440px)` and reads the property for its height and, through `min(…, 1rem)`, for its bottom margin | move one `animation:` out of the media query; write the slot's margin as `1rem` |
| X1 | `e2e/theme.orbita.spec.ts` (one test more) | at 1440 on `/dashboard`, the piece's chunk held (`holdChunks` on a new entry of `CHUNK_SIGNATURES` in `e2e/chunkProbe.ts`, `orbitaPiece: { text: 'Quadro rapido', module: 'components/dashboard/overview/ResourceBar.tsx' }`, held by `__tests__/chunkSignatures.test.ts`): the slot's box is 59px and the verdict's top is read; released: the bar is in the slot, `scrollHeight <= clientHeight` on the slot, the verdict's top is the same and `layoutShiftSince` is 0; the bar's four texts equal the tiles' (the file's assertions of the day, 198-216 @ a17ae44d); then a reload on the persisted overview: from the first frame that holds `[data-costume-piece]` (the auth wait or the seeded stage) to the bar the box is 59px and `layoutShiftSince` is 0; in Egeo the slot's box is 0px high and its computed `margin-block-end` is `0px`; in the Default theme `probeChunks` finds the signature in no chunk `/dashboard` loads | set Orbita's `--costume-piece-height` to 40px; remove the box from `AuthWaitFallback` |
| X2 | `e2e/theme.costume.spec.ts` (one test more) | with a costume whose registry says `waitArt` — none until ESP-44: the test loops over `COSTUMES` filtered by the registry and is skipped on an empty list — the wait's drawing is in the skeleton at 1440 and at 768, absent at 390; under `reducedMotion: 'reduce'` no `.costume-wait-step` has a running animation (`getAnimations()` is empty). Seen red in this session on the § 7.D probe (Orbita with `waitArt: true` and five squares as art): green with the probe, red with the mutation; then the probe is undone by the inverse edit and the committed test skips on the empty list until a costume declares a wait | remove the media query around the four `animation:` |

The stubbed costume of U4 and U5, and the parts of U1: the real `ColorThemeProvider` with `color-theme = orbita` in
`localStorage`, `vi.mock('@/lib/constants/colorTheme')` overriding `COLOR_THEME_META.orbita.costume` (the way
`__tests__/costumeScope.test.tsx` does), `vi.mock('@/components/costumes/orbita')` returning parts whose `empty` and
`wait` are plain squares, behind a deferred promise so «before the parts» and «after» are both reached, and the three
mocks every test under the provider needs (`@/lib/firebase/config`, `AuthContext`, `userPreferencesService`).

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.2 KB gz above its value on the starting commit (the estimate; a ceiling that would be
crossed follows doc/guide/velocita.md § Il ratchet e il tetto alzato), `/dashboard` not above it at all;
`ResourceBar` in Orbita's chunk only is X1's last assertion. Then
`npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget` on the same :3200 build: green,
no entry widened. B. `npx playwright test e2e/theme e2e/overview e2e/panoramica e2e/coast e2e/bundle`, headless, in the app's
Terminal panel. C. A throwaway Playwright script on the fixtures, Orbita and Default, light and dark, at 1440, 1024 and
390: the Panoramica loading (the Firestore read held) and loaded, before (the starting commit) and after —
pixel by pixel, the only accepted difference is Orbita at 1440 before the piece is drawn (the auth wait on
`/dashboard`, the seeded stage, the loading frame), where what follows the header is now 75px lower.
An empty tile (Coast FIRE with no goal) in both themes: equal. D. With a costume stubbed to `emptyArt` and
`waitArt` on a branch-local probe (a box and five squares as art; undone by the inverse edit): the box beside the
words, the wait lighting, then still with the OS set to reduce motion. E. A print preview of the Panoramica from
Orbita: no bar, no slot's gap. F. **The owner, in production after the PR to `main`**: Orbita on his desktop —
the bar as before, and nothing jumping under it on a reload nor on a first visit of the day. G. Throwaway scripts deleted; processes stopped by
PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. The stored theme ids do not change.

## 9. Documentation

- `doc/guide/temi.md` § Il costume — «The resource bar» (344) rewritten as «A costume's piece»: the registry's
  `piece`, the slot and its height (the registry's number and the scope's `--costume-piece-height`, held equal;
  the box in the auth wait of `/dashboard` and in the seeded stage), the gate `hasCostumePiece`, ≥ 1440 only,
  Orbita's bar as the first one; the properties' table gains the sixtieth row;
  «A drawing beside an absence» and «A drawing in a wait» (the registry's flags, the reserved boxes, the five
  steps and the still form); § Files gains `CostumePieceSlot.tsx` and `lib/utils/costumePiece.ts`; «Suites to
  run» gains `costumePieceSlot`, `costumePiece`, `emptyState`, `tileGridSkeleton.dom`; § Per-page blind spots
  gains: the wait's drawing and the empty drawing's box are not in the server's HTML — in the auth wait the
  drawing arrives at hydration and the verdict's bars get narrower, nothing moves vertically.
- `doc/guide/panoramica.md` line 12 — «The resource bar» becomes «The costume's piece» and names the slot.
- `doc/guide/stati.md` — one line under «nothing recorded»: a costume may draw beside the words, never in place;
  one line on the wait: a costume's drawing at the right of the verdict's bars, from `tablet:` up, inside the one
  `role="status"` and `aria-hidden`.
- `doc/guide/motion.md` (58-62) — after «Every looping animation carries `motion-safe:`»: «a costume's wait, like
  the Assistente's waiting phrase, is a loop written in CSS inside `@media (prefers-reduced-motion:
  no-preference)`, and its still form is a drawing, not a blank».
- `doc/guide/e2e-playwright.md` — the signatures' list gains `orbitaPiece`.
- DESIGN.md, by hand, before/after. **The Costume Rule** (363): «a resource bar of four figures its tiles
  print, each with the tile's rounding» → «a piece of its own, drawn from figures its tiles print, each with the
  tile's rounding»; after it, added: «, a small drawing beside an absence's words and one in a wait's skeleton».
  Line 262, The Absence-Has-Three-Names Rule: «**An empty state is never an illustration**:» → «**An empty state
  is never an illustration in place of its words** (a costume theme draws 64px beside them, The Costume Rule):»,
  and in the same rule «`TileGridSkeleton` is the whole of it, its pulse behind `motion-safe:`» gains «, and a
  costume's drawing beside the verdict's bars, still under `prefers-reduced-motion`».
  Line 687: «No icon, no title, no centring» → «No icon, no title, no centring; a costume theme may draw 64px
  beside the words, never in their place (The Costume Rule)». Line 1476: «**Don't** draw an illustration for an
  empty state» → «**Don't** draw an illustration in place of an empty state's words — a costume theme draws
  beside them, the default theme not at all —».
- CLAUDE.md — «Latest» replaced; the Themes line: «the Panoramica's resource bar at ≥ 1440» → «a piece on the
  Panoramica at ≥ 1440».
- `doc/esperienza/README.md` § 6 — the row of 41 to `implemented`.

## 10. Declared out of scope

- Any costume's piece but Orbita's, every empty and wait drawing: each costume's own spec (ESP-44 … ESP-66).
- A piece below `desktop:`, on any page but the Panoramica, or inside a dialog.
- `ErrorNotice` and the «measured zero»: the second and third names of an absence keep their form in every theme.
- The spinner (`animate-spin`) and `Skeleton`'s pulse.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-41-temi-pezzo-vuoto-attesa.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ Il costume), doc/guide/panoramica.md, doc/guide/stati.md,
  doc/guide/motion.md, doc/guide/prima-schermata.md, la Costume Rule, la Absence-Has-Three-Names
  Rule e la Lifted-Figure Rule in DESIGN.md e doc/guide/e2e-playwright.md PRIMA di scrivere codice
  in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-39, ESP-40 ed ESP-36 siano implementate e
ritirate (le loro righe non sono più nell'indice § 6 e i ritiri sono nel git log di develop;
`CostumeParts` ha il campo `chart` e tu aggiungi gli altri tre accanto, `COSTUME_SCOPE_PROPERTIES` ha
cinquantanove nomi, la Panoramica vive in components/dashboard/overview/PanoramicaPage.tsx con il suo
stadio seminato e `components/layout/AuthWaitFallback.tsx` esiste); se una non lo è, fermati e dimmelo.
Due: misura a 1440, in Orbita, sulle fixture, l'altezza della barra di oggi: la spec dice 59px; se è un
altro numero, quello è il numero del registro e della proprietà CSS e me lo dici.

Implementa la spec così com'è scritta, nell'ordine: il registro e la proprietà `--costume-piece-height`
(§ 4.1) e i tipi (§ 4.2) con U2, lo slot, la sua regola CSS, `lib/utils/costumePiece.ts` e il riquadro
nell'attesa dell'accesso e nello stadio seminato (§ 4.3) con U1 e U3, la barra di Orbita come pezzo
(§ 4.4), `EmptyState` (§ 4.5) con U4, l'attesa e il suo CSS (§ 4.6) con U5 e U6, poi X1 e X2 (X2 va
visto rosso sulla sonda del § 7.D, poi la sonda si toglie con la modifica inversa); poi il budget
(`perf:build`, `perf:serve`, `perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`) e
`mobile:census` + `mobile:budget`, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 41 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.
Il codice del § 4 è già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: qualcosa sotto lo slot si sposta quando il pezzo arriva o a una ricarica; in Egeo
resta un vuoto sotto l'intestazione; la barra di Orbita
cambia di un pixel o di un carattere; uno stato vuoto nel tema Default o in un costume senza disegno
ha un DOM diverso da oggi; l'attesa si muove con «riduci movimento» acceso; `mobile:budget` chiede
di allargare una voce; una rotta sale di più di 0,2 KB gz.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Con il commit in develop ricordami la PR develop → main (regola dell'indice § 8): la mia fase F è in
produzione, dopo il merge.

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — a contract shared by twelve costumes (the piece's slot, the
two drawings) through two primitives rendered in forty files, with a no-shift proof.
Estimated size: M (2 new source files, about 12 touched, 4 new Vitest files and 4 extended, 2 E2E
tests, 6 documents).

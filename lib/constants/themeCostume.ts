/**
 * The costume contract's names (DESIGN.md → The Costume Rule; doc/guide/temi.md § Il costume): the
 * custom properties a costume theme declares in its scope blocks, and the shape of the parts it draws with
 * React (`CostumeParts`: one module per costume under `components/costumes/`, fetched on demand). A palette
 * theme declares none of the properties and draws nothing. Nothing here imports a component, so this module
 * is safe on the server and in the node tests.
 */
import type { ComponentType, ReactNode, SVGProps } from 'react';
import type { OverviewMonthWords } from '@/lib/utils/overviewDay';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

/**
 * Every property a costume theme declares in `[data-theme="<id>"] [data-costume-scope]` (the ones that
 * differ in dark go in `.dark[data-theme="<id>"] [data-costume-scope]`), in the guide's order. Each one's
 * «off» value — what a palette theme paints — is in doc/guide/temi.md § Il costume.
 */
export const COSTUME_SCOPE_PROPERTIES = [
  '--radius',
  '--radius-2xl',
  '--costume-ground',
  '--costume-ornament',
  '--costume-tile-image',
  '--costume-tile-image-position',
  '--costume-tile-image-size',
  '--costume-tile-shadow',
  '--costume-tile-radius',
  '--costume-tile-border-width',
  '--costume-tile-border-color',
  '--costume-heading-font',
  '--costume-heading-weight',
  '--costume-heading-tracking',
  '--costume-heading-case',
  '--costume-heading-size',
  '--costume-heading-style',
  '--costume-heading-shadow',
  '--costume-heading-initial-float',
  '--costume-heading-initial-size',
  '--costume-heading-initial-leading',
  '--costume-heading-initial-padding',
  '--costume-heading-initial-color',
  '--costume-eyebrow-color',
  '--costume-eyebrow-weight',
  '--costume-eyebrow-font',
  '--costume-eyebrow-size',
  '--costume-eyebrow-tracking',
  '--costume-eyebrow-case',
  '--costume-eyebrow-style',
  '--costume-eyebrow-shadow',
  '--costume-header-label-size',
  '--costume-shell-eyebrow-size',
  '--costume-wordmark-size',
  '--costume-header-band',
  '--costume-header-band-height',
  '--costume-primary-glow',
  '--costume-control-frame-radius',
  '--costume-control-pill-radius',
  '--costume-control-chip-radius',
  '--costume-control-button-radius',
  '--costume-control-switch-on',
  '--costume-page-generated-fill',
  '--costume-accent',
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
  '--costume-piece-height',
  '--costume-icon-stroke',
  '--costume-icon-cap',
  '--costume-icon-join',
] as const;

// The control properties, the generated fill, the tooltips' three (`components/ui/charts/chartTip.ts`) and the piece's height are read ONLY through a `var()` whose fallback is today's value: «off» is `initial`,
// guaranteed-invalid, so the fallback applies — a bare `var()` would make the declaration invalid (radius 0).
/** `rounded-full` unless a costume squares its pills (temi.md § Il costume). Same computed value as today. */
export const COSTUME_PILL_RADIUS_CLASS = 'rounded-[var(--costume-control-pill-radius,calc(infinity*1px))]';
/** `rounded-xl` unless a costume gives a card-like box the tile's radius. */
export const COSTUME_FRAME_RADIUS_CLASS = 'rounded-[var(--costume-control-frame-radius,calc(var(--radius)_+_4px))]';
/** `bg-muted/40` unless a costume needs the card for the AI accent's 4.5:1 (DESIGN.md → The AI-Accent Rule). */
export const COSTUME_GENERATED_FILL_CLASS =
  'bg-[color:var(--costume-page-generated-fill,color-mix(in_oklab,var(--muted)_40%,transparent))]';

export type EmblemPage =
  | 'panoramica'
  | 'patrimonio'
  | 'cashflow'
  | 'analisi'
  | 'rendimenti'
  | 'allocazione'
  | 'storico'
  | 'previdenza'
  | 'fire'
  | 'hall-of-fame'
  | 'assistente'
  | 'impostazioni';

/** An emblem's drawing on its own box; `body` is JSX whose paint is a scope token, never a literal. */
export interface EmblemArt {
  viewBox: string;
  body: ReactNode;
}

/** The scope tokens a costume's drawing may paint with (The Data Owns Color Rule). */
export const COSTUME_PAINT = {
  ornament: 'var(--costume-ornament)',
  accent: 'var(--costume-accent)',
  eyebrow: 'var(--costume-eyebrow-color)',
  primary: 'var(--primary)',
  primaryForeground: 'var(--primary-foreground)',
  foreground: 'var(--foreground)',
  muted: 'var(--muted-foreground)',
  background: 'var(--background)',
  card: 'var(--card)',
  border: 'var(--border)',
  positive: 'var(--positive)',
  destructive: 'var(--destructive)',
} as const;

/** A chart slot's colour, for a drawing that shows the classes (The Data Owns Color Rule). */
export const chartPaint = (slot: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9): string => `var(--chart-${slot})`;

/** A paint at an alpha: the token mixed with nothing, so it follows the theme and the mode. */
export const paintAt = (paint: string, percent: number): string => `color-mix(in oklch, ${paint} ${percent}%, transparent)`;

/** The hand of a drawing: width, caps, joins, never a colour. */
export type CostumeHand = Pick<SVGProps<SVGSVGElement>, 'strokeWidth' | 'strokeLinecap' | 'strokeLinejoin' | 'shapeRendering' | 'style'>;

export interface CostumeEmblems {
  /** The hand of every emblem. */
  hand: CostumeHand;
  /** The mark of a page without its own. */
  fallback: EmblemArt;
  pages: Partial<Record<EmblemPage, EmblemArt>>;
}

/** What a costume may draw on the hero curve (Panoramica, Patrimonio). Every part is decorative. */
export interface CostumeChart {
  /** SVG children laid inside the plot and clipped to the area under the curve; each stroke writes its own `vectorEffect="non-scaling-stroke"`. */
  heroArea?: (plot: { width: number; height: number; points: ReadonlyArray<readonly [number, number]>; color: string }) => ReactNode;
  /** A mark on each point but the last, on a 10 × 10 box, drawn only up to `HERO_POINT_MARKS_MAX` points. */
  heroPoint?: (color: string) => ReactNode;
  /** The mark on the last point, on a 16 × 16 box. */
  heroEnd?: (color: string) => ReactNode;
}

/** Past this many points the marks would touch one another: the line stays alone. */
export const HERO_POINT_MARKS_MAX = 24;

/** What the Panoramica hands to a piece. */
export interface CostumePieceProps {
  overview: DashboardOverviewPayload;
  /** How the page names the month and the year of these figures: on a clock of its own a piece left open past midnight would disagree. */
  words: OverviewMonthWords;
}

/** The side of the drawing beside an absence's words, in px. */
export const EMPTY_ART_SIZE = 64;

export interface CostumeEmptyArt {
  hand: CostumeHand;
  art: EmblemArt;
}

/** The box every wait's drawing is right-aligned in: no costume's drawing is wider or taller. */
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

/** What a costume draws with React: fetched with `import()` only by who wears it (ColorThemeContext). */
export interface CostumeParts {
  emblems: CostumeEmblems;
  chart?: CostumeChart;
  /** The Panoramica's piece, as tall as the registry's `piece.height`. */
  piece?: ComponentType<CostumePieceProps>;
  /** The drawing beside an absence's words (`EmptyState`). */
  empty?: CostumeEmptyArt;
  /** The drawing beside the verdict's bars while a page loads (`TileGridSkeleton`). */
  wait?: CostumeWaitArt;
}

/** The art beside a page's name: the page's own over the costume's; none while the parts load. */
export function resolveEmblem(parts: CostumeParts | null, page: EmblemPage | undefined): EmblemArt | null {
  if (!parts) return null;
  return (page && parts.emblems.pages[page]) || parts.emblems.fallback;
}

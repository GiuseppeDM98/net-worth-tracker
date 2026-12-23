/**
 * The strip under a phone's verdict: at most four figures, each READ from a tile's `*Summary`
 * (never recomputed), each opening the row that explains it (The First-Screen Rule, written into
 * DESIGN.md on 2026-10-17; the contract is this module's exports since 2026-10-10: The
 * Lifted-Figure Rule, the printed zero of AGENTS.md § Layout and Color Tokens, the packing of the
 * cells below `tablet:` of DESIGN.md → Page Verdict).
 *
 * A page's `select<Page>Strip(summary)` builds the figures; `VerdictStrip` renders them;
 * `formatStripFigure` is the ONE formatter, so a cell prints exactly what the tile's reading
 * prints (`__tests__/hallOfFameSummary.test.ts` holds the identity). Pure and SDK-free: it
 * imports from `formatters`, never from `chartService`.
 */

import { cachedFormatCurrencyEUR, formatCurrency, formatNumberIt, formatPercentageIt, isPrintedZero } from '@/lib/utils/formatters';
import type { NarrativeSegment } from '@/lib/utils/narrative';

export type StripFormat =
  | 'signed-currency'
  | 'currency'
  | 'approx-currency'
  | 'signed-percent'
  | 'percent'
  | 'points'
  | 'pp'
  | 'ratio'
  | 'rank';

export interface StripFigure {
  /** The cell's label, in the sub-eyebrow («Quest'anno», «Entrate record»). */
  label: string;
  /** `null` when the figure cannot be measured: the cell prints `reason`, never a zero. */
  value: number | null;
  format: StripFormat;
  /**
   * The sign colour. Absent, a `signed-*` format follows the value's sign and the others stay
   * uncoloured; `neutral` silences the colour on a signed format (a gap to a target).
   */
  tone?: 'positive' | 'negative' | 'neutral';
  /** The section the cell opens: a row id, `VERDICT_REST_SECTION`, or THE tile's id. */
  opens: string;
  /** What the cell says instead of a figure when `value` is `null`. Required then. */
  reason?: string;
  /** The block of a tile this figure repeats — hidden there on a phone (The Lifted-Figure Rule). */
  lifts?: { section: string; block: string };
  /** The decimals the tile prints with; absent = the format's default. */
  decimals?: number;
}

export const MAX_STRIP_FIGURES = 4;

const MINUS = '−';

/**
 * True when a formatted figure prints as a zero: the sign is decided on the TEXT (The Comma
 * Rule), so «−0,004» is a zero too. Since 2026-10-10 (AGENTS.md § Layout and Color Tokens): a printed zero takes
 * no sign anywhere — the strip here, the Panoramica's `signedCurrency`/`signedPercent` and the
 * shared `salesNarrative` since 2026-10-11, the tiles whose figure a cell repeats since
 * 2026-10-12 (`withTypographicMinus`, the same rule, in `lib/utils/formatters.ts`), Patrimonio's
 * since 2026-10-14. Defined there since 2026-10-12, so a tile and its cell read ONE definition.
 */
export { isPrintedZero } from '@/lib/utils/formatters';

/**
 * «+1,2 pt» — points of difference against a benchmark (`RendimentoTile`'s `formatPoints`): a
 * whole number bare, otherwise one decimal. With the tile's own `decimals` the raw value is
 * formatted directly — rounding to one decimal first printed «+1,20 pt» for 1,234 (2026-10-10).
 */
function formatPoints(value: number, decimals?: number): string {
  const magnitude = Math.abs(value);
  if (decimals !== undefined) return `${formatNumberIt(magnitude, decimals)} pt`;
  const points = Math.round(magnitude * 10) / 10;
  return `${formatNumberIt(points, points === Math.round(points) ? 0 : 1)} pt`;
}

/** The unsigned text of a figure, in the format's own face. */
function unsignedText(value: number, format: StripFormat, decimals?: number): string {
  const magnitude = Math.abs(value);
  switch (format) {
    case 'signed-currency':
    case 'currency':
      return decimals === undefined ? cachedFormatCurrencyEUR(magnitude, true) : formatCurrency(magnitude, 'EUR', decimals);
    case 'approx-currency':
      return `~${decimals === undefined ? cachedFormatCurrencyEUR(magnitude, true) : formatCurrency(magnitude, 'EUR', decimals)}`;
    case 'signed-percent':
    case 'percent':
      return formatPercentageIt(magnitude, decimals ?? 1);
    case 'points':
      return formatPoints(magnitude, decimals);
    case 'pp':
      return `${formatPercentageIt(magnitude, decimals ?? 1).replace('%', '')} pp`;
    case 'ratio':
      return formatNumberIt(magnitude, decimals ?? 2);
    case 'rank':
      return `${Math.round(magnitude)}°`;
  }
}

function isSignedFormat(format: StripFormat): boolean {
  return format === 'signed-currency' || format === 'signed-percent' || format === 'points';
}

/**
 * The cell's figure as ONE narrative segment, or `null` when there is no figure.
 *
 * Signs follow The Comma Rule: a negative amount takes the typographic «−» (U+2212) in front of
 * the absolute figure — `Intl` would print the hyphen-minus — and a `signed-*` format adds «+».
 * A printed zero is unsigned and uncoloured whatever its sign («0 €», «0,0%»: `isPrintedZero`);
 * «~» stays in front of the sign on an approximation.
 */
export function formatStripFigure(figure: StripFigure): NarrativeSegment | null {
  if (figure.value === null) return null;

  const { value, format, decimals } = figure;
  const unsigned = unsignedText(value, format, decimals);
  if (isPrintedZero(unsigned) || value === 0) return { text: unsigned, mono: true };

  const negative = value < 0;
  const sign = negative ? MINUS : isSignedFormat(format) ? '+' : '';
  // «~» precedes the sign: the approximation is of the signed figure, not of its magnitude.
  const text = format === 'approx-currency' ? `~${sign}${unsigned.slice(1)}` : `${sign}${unsigned}`;

  const toneSign =
    figure.tone === 'neutral'
      ? undefined
      : (figure.tone ?? (isSignedFormat(format) ? (negative ? 'negative' : 'positive') : undefined));

  return toneSign ? { text, mono: true, sign: toneSign } : { text, mono: true };
}

export type StripSpan = 'full' | 'half' | 'third' | 'quarter';

/** Columns of the phone's twelve-column strip. */
const SPAN_COLUMNS: Record<StripSpan, number> = { full: 12, half: 6, third: 4, quarter: 3 };

/**
 * The longest printed FIGURE each span holds, in glyphs (spaces not counted: the unit sits at 0.2em). Computed at
 * 360px — 328px of content, 8px gaps, a mono glyph 0.6em wide: a quarter is 76px (7 glyphs at 16px), a third
 * 104px (9 at 18px), a half 160px (14 at 18px). The caps are held by
 * __tests__/verdictStrip.test.ts; that what is drawn fits, by e2e/verdict-strip.mobile.spec.ts and, for a quarter,
 * e2e/overview.mobile.spec.ts.
 */
export const STRIP_FIGURE_MAX_GLYPHS = { quarter: 7, third: 9, half: 14 } as const;

/** The longest REASON of a `null` cell each span holds on two lines of 13px, in characters. */
export const STRIP_REASON_MAX_CHARS = { quarter: 18, third: 24, half: 44 } as const;

/** The narrowest span that holds what the cell prints: its figure, or its reason. */
export function minStripSpan(figure: StripFigure): StripSpan {
  const segment = formatStripFigure(figure);
  const length = segment ? segment.text.replace(/\s/g, '').length : (figure.reason ?? '').length;
  const caps = segment ? STRIP_FIGURE_MAX_GLYPHS : STRIP_REASON_MAX_CHARS;
  if (length <= caps.quarter) return 'quarter';
  if (length <= caps.third) return 'third';
  if (length <= caps.half) return 'half';
  return 'full';
}

/**
 * The span of each cell below `tablet:`, in the cells' own order (the DOM order is the reading order). Rows are
 * filled greedily: a cell joins the row while the row's needs fit twelve columns; then the row is drawn whole —
 * one cell full, two as halves, three as thirds (or a half and two quarters when one needs the half), four as
 * quarters. Three and one read worse than two and two: a lone figure on its own row.
 */
export function stripCellSpans(figures: readonly StripFigure[]): StripSpan[] {
  const needs = figures.map((figure) => SPAN_COLUMNS[minStripSpan(figure)]);
  const rows: number[][] = [];
  let used = 0;
  needs.forEach((need, index) => {
    const row = rows[rows.length - 1];
    if (!row || used + need > 12) {
      rows.push([index]);
      used = need;
    } else {
      row.push(index);
      used += need;
    }
  });
  if (rows.length === 2 && rows[0].length === 3 && rows[1].length === 1 && needs.every((need) => need <= 6)) {
    rows.splice(0, 2, [0, 1], [2, 3]);
  }
  const spans: StripSpan[] = [];
  for (const row of rows) {
    const half = row.findIndex((index) => needs[index] === 6);
    row.forEach((index, position) => {
      spans[index] =
        row.length === 1 ? 'full' : row.length === 2 ? 'half' : row.length === 4 ? 'quarter' : half === -1 ? 'third' : position === half ? 'half' : 'quarter';
    });
  }
  return spans;
}

/**
 * What a page's strip must respect, as a list of errors (empty = valid): at most four cells, each
 * opening a known section, no two opening the same one, and a `null` value always with its
 * `reason`. `sections` is the ids the page can open — its rows, `VERDICT_REST_SECTION`, and THE
 * tile's id when a cell targets it (the page handles that one in its own `onOpen`).
 */
export function validateStrip(figures: readonly StripFigure[], sections: readonly string[]): string[] {
  const errors: string[] = [];
  if (figures.length > MAX_STRIP_FIGURES) {
    errors.push(`${figures.length} cells: at most ${MAX_STRIP_FIGURES}`);
  }
  const seen = new Set<string>();
  for (const figure of figures) {
    if (!sections.includes(figure.opens)) errors.push(`«${figure.label}» opens an unknown section «${figure.opens}»`);
    if (seen.has(figure.opens)) errors.push(`two cells open «${figure.opens}»`);
    seen.add(figure.opens);
    if (figure.value === null && !figure.reason) errors.push(`«${figure.label}» has no value and no reason`);
  }
  return errors;
}

/**
 * The blocks of `section` that the strip repeats, to hide below `desktop:` (`LIFTED_FIGURE_CLASS`).
 * A cell without a figure lifts nothing: a tile keeps a block the strip could not print.
 */
export function liftedBlocks(figures: readonly StripFigure[], section: string): string[] {
  return figures
    .filter((figure) => figure.value !== null && figure.lifts?.section === section)
    .map((figure) => figure.lifts!.block);
}

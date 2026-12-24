/**
 * The words of Patrimonio › Andamento (2026-11-29): the verdict over the matrix and the phone's
 * two-cell strip. Both read `summarizeMatrix`'s figures, never the rows: what the headline counts is
 * what the strip prints. Pure and SDK-free (formatters only).
 */
import { largestWeightMove, type AndamentoSummary, type ClassMatrix, type ClassRow, type MonthKey } from '@/lib/utils/andamentoMatrix';
import { MONTH_NAMES } from '@/lib/constants/months';
import { formatNumberIt, formatSignedPercentIt, printedSign } from '@/lib/utils/formatters';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import type { Narrative, NarrativeSegment, PageVerdictModel } from '@/lib/utils/narrative';
import type { StripFigure } from '@/lib/utils/verdictStrip';

function prose(text: string): NarrativeSegment {
  return { text };
}

/** A YTD percent as the sentence prints it, signed and coloured on the PRINTED value. */
function percentSegment(pct: number): NarrativeSegment {
  const sign = printedSign(pct, 1);
  const segment: NarrativeSegment = { text: formatSignedPercentIt(pct, 1), mono: true };
  if (sign > 0) segment.sign = 'positive';
  if (sign < 0) segment.sign = 'negative';
  return segment;
}

/** «3 strumenti su 5 sono saliti», «1 strumento su 5 è salito», «nessuno strumento su 5 è salito». */
function upClause(up: number, priced: number): string {
  if (up === 0) return `nessuno strumento su ${priced} è salito`;
  if (up === 1) return `1 strumento su ${priced} è salito`;
  return `${up} strumenti su ${priced} sono saliti`;
}

/**
 * The page verdict of the tab. `rows` is the matrix's row count: with rows and nothing measured
 * the verdict sends the reader to «Valore €»; with no row at all the tab shows the «nothing
 * recorded» state instead, and never calls this. `period` is a year, or `{ from }` for «Storico»: the
 * history from its first month with a snapshot (owner, 2026-11-29).
 */
export function buildAndamentoVerdict(
  summary: AndamentoSummary,
  rows: number,
  period: number | { from: MonthKey },
  isCurrentYear: boolean,
): PageVerdictModel {
  const history = typeof period === 'object';
  if (summary.priced === 0 || !summary.best) {
    return {
      headline: `Nessuno strumento ha un prezzo da confrontare ${history ? 'nello storico' : `nel ${period}`}.`,
      tone: 'neutral',
      sentence: rows > 0 ? [prose('Guarda il Valore €.')] : [],
      staysWhole: true,
    };
  }

  const opening = history
    ? `Da ${MONTH_NAMES[period.from.month - 1].toLowerCase()} ${period.from.year}`
    : isCurrentYear
      ? 'Da inizio anno'
      : `Nel ${period}`;
  const sentence: Narrative = [prose(`Il migliore: ${summary.best.label} `), percentSegment(summary.best.pct), prose('.')];
  if (summary.worst) {
    sentence.push(prose(` Il peggiore: ${summary.worst.label} `), percentSegment(summary.worst.pct), prose('.'));
  }

  return {
    headline: `${opening} ${upClause(summary.up, summary.priced)}.`,
    tone: summary.up > summary.down ? 'positive' : summary.down > summary.up ? 'negative' : 'neutral',
    sentence,
    // Title only on a phone: the best is the strip's cell, the worst waits behind «Il perché».
    leadLength: 0,
    restLabel: summary.worst ? 'il migliore e il peggiore' : 'il migliore',
  };
}

/**
 * The phone's strip (owner, 2026-11-23): «Saliti su {priced}», which opens THE tile, and
 * «Migliore», which opens «Il perché» — two cells, two sections, as `validateStrip` wants.
 */
export function selectAndamentoStrip(summary: AndamentoSummary, tileId: string): StripFigure[] {
  return [
    { label: `Saliti su ${summary.priced}`, value: summary.up, format: 'ratio', decimals: 0, opens: tileId },
    summary.best
      ? { label: 'Migliore', value: summary.best.pct, format: 'signed-percent', opens: VERDICT_REST_SECTION }
      : { label: 'Migliore', value: null, format: 'signed-percent', opens: VERDICT_REST_SECTION, reason: 'nessuno strumento misurato' },
  ];
}

/* ───────────────────────── The classes' view (2026-11-30) ───────────────────────── */

/** «+2,3», «−1,7», «0,0» — a weight's move in points, signed on the printed value. */
function pointsText(points: number): string {
  const sign = printedSign(points, 1);
  const magnitude = formatNumberIt(Math.abs(points), 1);
  return sign > 0 ? `+${magnitude}` : sign < 0 ? `−${magnitude}` : magnitude;
}

/**
 * The verdict of the «Classi» view: the class whose weight moved most since the base. Always neutral:
 * a weight that rises is not a judgement, it says how the net worth shifted (owner, 2026-11-23). The window
 * measured is named — «Da inizio anno», «Da marzo» when the base is not the previous December, «Nel
 * 2025» on a past year, «Da gen 2024» over the whole history.
 */
export function buildClassVerdict(matrix: ClassMatrix, isCurrentYear: boolean): PageVerdictModel {
  const move = largestWeightMove(matrix);
  if (!move || move.ytdPoints === null || move.endWeight === null) {
    return { headline: 'Servono due mesi di storia per leggere i pesi', tone: 'neutral', sentence: [], leadLength: 0 };
  }
  const { period, baseMonth } = matrix;
  const history = period === 'all';
  const baseIsDecember = baseMonth !== null && typeof period === 'number' && baseMonth.year === period - 1 && baseMonth.month === 12;
  const monthName = baseMonth ? MONTH_NAMES[baseMonth.month - 1].toLowerCase() : '';
  const opening = history
    ? `Da ${monthName} ${baseMonth?.year}`
    : !baseIsDecember
      ? `Da ${monthName}`
      : isCurrentYear
        ? 'Da inizio anno'
        : `Nel ${period}`;
  // The history ends at the newest snapshot, so it reads «ora» like the current year.
  const ongoing = history || isCurrentYear;
  const end = `${formatNumberIt(move.endWeight, 1)}%`;
  return {
    headline: `${opening} il peso che si è mosso di più è ${move.label}: ${pointsText(move.ytdPoints)} punti`,
    tone: 'neutral',
    sentence: [prose(ongoing ? `Ora è al ${end} del patrimonio netto.` : `A fine ${period} era al ${end} del patrimonio netto.`)],
    leadLength: 0,
    restLabel: ongoing ? 'il peso di oggi' : `il peso a fine ${period}`,
  };
}

/**
 * The strip of the «Classi» view (decision (d)): two cells, the class that rose most — it opens THE tile —
 * and the one that fell most — it opens «Il perché» —, neutral. `validateStrip` allows one cell per section.
 */
export function selectClassStrip(matrix: ClassMatrix, tileId: string): StripFigure[] {
  const measured = matrix.rows.filter((row): row is ClassRow & { ytdPoints: number } => row.ytdPoints !== null);
  const rose = measured.filter((row) => row.ytdPoints > 0).sort((a, b) => b.ytdPoints - a.ytdPoints)[0];
  const fell = measured.filter((row) => row.ytdPoints < 0).sort((a, b) => a.ytdPoints - b.ytdPoints)[0];
  const cell = (row: (ClassRow & { ytdPoints: number }) | undefined, label: string, opens: string): StripFigure =>
    row
      ? { label: `${label}: ${row.label}`, value: row.ytdPoints, format: 'points', tone: 'neutral', opens }
      : { label, value: null, format: 'points', tone: 'neutral', opens, reason: 'nessuna classe' };
  return [cell(rose, 'Più su', tileId), cell(fell, 'Più giù', VERDICT_REST_SECTION)];
}

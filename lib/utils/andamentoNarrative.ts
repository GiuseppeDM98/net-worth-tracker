/**
 * The words of Patrimonio › Andamento (2026-11-29): the verdict over the matrix and the phone's
 * two-cell strip. Both read `summarizeMatrix`'s figures, never the rows: what the headline counts is
 * what the strip prints. Pure and SDK-free (formatters only).
 */
import type { AndamentoSummary, MonthKey } from '@/lib/utils/andamentoMatrix';
import { MONTH_NAMES } from '@/lib/constants/months';
import { formatSignedPercentIt, printedSign } from '@/lib/utils/formatters';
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
    // The sentence reprints the strip's two cells: title only on a phone (The Binding-Clause Rule).
    leadLength: 0,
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

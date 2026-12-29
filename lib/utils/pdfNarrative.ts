/**
 * The narrative layer of the PDF export: the verdict the report opens on, and the one-line
 * reading that opens each of its seven sections.
 *
 * Same contract as every other `*Narrative.ts` in the app — pure, tested clause by clause,
 * returning a `Narrative` rather than a string — with one difference forced by the medium:
 * `@react-pdf/renderer` has no Geist, so the segments' `mono` flag does not change the face
 * (see `PDF_FONTS` in `lib/constants/printTokens.ts`). It still marks which words are figures,
 * which is what `PDFNarrative` uses to set them in the bold weight and the sign colour.
 *
 * Nothing here computes a new quantity: every figure below is already in `PDFSectionData`,
 * built by `lib/services/pdfDataService.ts`. A reading that needed arithmetic of its own would
 * belong there, behind a test, not in a sentence builder.
 */

import { cachedFormatCurrencyEUR, formatPercentageIt as formatPercentage, withTypographicMinus } from '@/lib/utils/formatters';
import { articleForPercent, atThePercent, buildCountClause, ofThePercent } from '@/lib/utils/patrimonioNarrative';
import { hasNoFlow, isIncomeBelowZero, meaningfulSavingsRate } from '@/lib/utils/savingsRate';
import { MONTH_NAMES } from '@/lib/constants/months';
import type { Narrative, NarrativeSegment, PageVerdictModel, VerdictTone } from '@/lib/utils/narrative';
import type { HoldingCounts } from '@/lib/utils/patrimonioSummary';
import type {
  AllocationData,
  CashflowData,
  FireData,
  HistoryData,
  PerformanceData,
  PortfolioData,
  SummaryData,
  TimeFilter,
} from '@/types/pdf';

export type { Narrative, PageVerdictModel } from '@/lib/utils/narrative';

// ─── The WinAnsi boundary ─────────────────────────────────────────────────────

/**
 * Makes a string printable by a standard PDF font.
 *
 * `@react-pdf/renderer` sets the standard-14 faces in WinAnsiEncoding, which covers Latin-1
 * plus a handful of typographic characters — but NOT U+2212, the typographic minus the rest of
 * the app uses for a negative figure. react-pdf drops what it cannot encode SILENTLY: the
 * Allocazione gaps printed «620» and «7500» where they meant «−620 €» and «−7500 €», which is
 * the same figure with the opposite meaning. Caught only by reading a rendered PDF.
 *
 * So the narrative keeps producing the typographic minus — it is the right character, and the
 * email and the DOM print it — and this function converts it at the boundary, once, for every
 * string that reaches a PDF text node. It maps ONLY what WinAnsi lacks; the apostrophe, the
 * dashes, «», · and × are all encodable and are left alone.
 */
export function pdfSafeText(text: string): string {
  return text.replace(/−/g, '-');
}

// ─── Segment helpers ──────────────────────────────────────────────────────────

const prose = (text: string): NarrativeSegment => ({ text });
const figure = (text: string): NarrativeSegment => ({ text, mono: true });

/** Through the magnitude: a few cents below zero print «0 €», never «-0 €». */
const euro = (value: number, compact = true): NarrativeSegment => figure(withTypographicMinus(value, cachedFormatCurrencyEUR(Math.abs(value), compact)));

function signedEuro(value: number, compact = true): NarrativeSegment {
  return {
    text: `${value >= 0 ? '+' : '−'}${cachedFormatCurrencyEUR(Math.abs(value), compact)}`,
    mono: true,
    sign: value >= 0 ? 'positive' : 'negative',
  };
}

function signedPercent(value: number, decimals = 2): NarrativeSegment {
  return {
    text: `${value >= 0 ? '+' : '−'}${formatPercentage(Math.abs(value), decimals)}`,
    mono: true,
    sign: value >= 0 ? 'positive' : 'negative',
  };
}

function pluralise(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

// ─── The report's own vocabulary ──────────────────────────────────────────────

/**
 * What the report covers, as its eyebrow: "Report su tutto lo storico", "Report annuale · 2026".
 *
 * Sentence case, not the Title Case the cover used to shout in: the eyebrow is a label, and
 * DESIGN.md gives it 10px uppercase with letter-spacing — shouting twice is once too many.
 */
export function reportScopeLabel(
  timeFilter: TimeFilter | undefined,
  selectedYear?: number,
  selectedMonth?: number,
  now: Date = new Date(),
): string {
  const year = selectedYear ?? now.getFullYear();
  switch (timeFilter) {
    case 'monthly': {
      const monthIndex = (selectedMonth ?? now.getMonth() + 1) - 1;
      return `Report mensile · ${MONTH_NAMES[monthIndex]} ${year}`;
    }
    case 'yearly':
      return `Report annuale · ${year}`;
    default:
      return 'Report su tutto lo storico';
  }
}

/**
 * The Italian name of each section — the same words the app's navigation uses.
 *
 * The PDF used to mix registers: "Portfolio Assets" and "FIRE Calculator" beside "Entrate e
 * Uscite" and "Storico Patrimonio". Italian is the product's language for anything the user
 * reads (CLAUDE.md), and a report is read.
 */
export const PDF_SECTION_TITLES = {
  portfolio: 'Patrimonio',
  allocation: 'Allocazione',
  history: 'Storico',
  cashflow: 'Cashflow',
  performance: 'Rendimenti',
  fire: 'FIRE',
  summary: 'Riepilogo',
} as const;

export type PdfSectionKey = keyof typeof PDF_SECTION_TITLES;

// ─── The cover verdict ────────────────────────────────────────────────────────

export interface ReportVerdictInput {
  /** Present when the Storico section was selected — the only source of a growth figure. */
  history?: Pick<HistoryData, 'totalGrowth' | 'totalGrowthAbsolute'> | null;
  portfolio?: Pick<PortfolioData, 'totalValue' | 'holdings'> | null;
  summary?: Pick<SummaryData, 'totalNetWorth' | 'holdings'> | null;
  timeFilter?: TimeFilter;
}

const isEmptyPortfolio = ({ instruments, accounts, loans }: HoldingCounts): boolean => instruments + accounts + loans === 0;

/** «il », «lo », «l’»: the app's article, with the apostrophe the report prints. */
const articleOf = (percent: number): string => articleForPercent(percent, 1).replace("'", '’');
const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The report's opening sentence.
 *
 * The cover is the one page a reader always sees, and it used to carry a 36px blue "Portfolio
 * Report" and a badge — a title page that said nothing the file name did not. Now it answers
 * the report's question before the sections argue it, and it degrades honestly: without the
 * Storico section there is no growth to state, so the headline states the position instead.
 */
export function buildReportVerdict(input: ReportVerdictInput): PageVerdictModel {
  const totalValue = input.portfolio?.totalValue ?? input.summary?.totalNetWorth ?? null;
  const holdings = input.portfolio?.holdings ?? input.summary?.holdings ?? null;
  const growth = input.history?.totalGrowth ?? null;
  const growthAbs = input.history?.totalGrowthAbsolute ?? null;

  const window =
    input.timeFilter === 'monthly' ? 'nel mese' : input.timeFilter === 'yearly' ? 'nell’anno' : 'da quando lo registri';

  let headline: string;
  let tone: VerdictTone;
  if (growth === null) {
    headline = 'Il patrimonio, come si presenta oggi.';
    tone = 'neutral';
  } else if (growth >= 0) {
    headline = `Il patrimonio è cresciuto ${ofThePercent(growth, 1)}${formatPercentage(growth, 1)} ${window}.`;
    tone = 'positive';
  } else {
    headline = `Il patrimonio è sceso ${ofThePercent(Math.abs(growth), 1)}${formatPercentage(Math.abs(growth), 1)} ${window}.`;
    tone = 'negative';
  }

  const sentence: Narrative = [];
  // Nothing recorded is not a worth of zero (DESIGN.md → The Absence-Has-Three-Names Rule).
  if (totalValue !== null && !(holdings && isEmptyPortfolio(holdings))) {
    sentence.push(prose('Oggi vale '), euro(totalValue));
    // The clause opens with «, »: «su» takes its place.
    const [, ...counts] = holdings ? buildCountClause(holdings.instruments, holdings.accounts, holdings.loans) : [];
    if (counts.length > 0) sentence.push(prose(' su '), ...counts);
    sentence.push(prose('.'));
  }
  if (growthAbs !== null) {
    sentence.push(
      prose(sentence.length ? ' La variazione del periodo vale ' : 'La variazione del periodo vale '),
      signedEuro(growthAbs),
      prose('.'),
    );
  }
  if (sentence.length === 0) {
    sentence.push(prose('Le sezioni che seguono riportano i dati alla data di generazione.'));
  }

  return { headline, tone, sentence };
}

// ─── Section readings ─────────────────────────────────────────────────────────

/** Patrimonio: what it is worth, how much of it is liquid, and what is unrealised. */
export function describePortfolioSection(data: PortfolioData): Narrative {
  const narrative: Narrative = [prose('Il patrimonio vale '), euro(data.totalValue)];
  // With no value and no gain every optional clause drops, and the sentence must still close
  // on exactly one full stop — appending it up front left "0 €.." on an empty portfolio.
  // A gain that prints as zero is not spoken, as the figure beside it takes no sign.
  const gain = Math.round(data.totalUnrealizedGains ?? 0);
  const hasClause = data.totalValue > 0 || gain !== 0;
  if (!hasClause) return [...narrative, prose('.')];
  narrative.push(prose('.'));

  if (data.totalValue > 0) {
    const liquidShare = (data.liquidValue / data.totalValue) * 100;
    narrative.push(
      prose(` ${capitalized(articleOf(liquidShare))}`),
      figure(formatPercentage(liquidShare, 1)),
      prose(' è liquidabile entro pochi giorni'),
    );
  }
  // A gain is only "unrealised" against a cost basis; with nothing invested there is none.
  if (gain !== 0) {
    narrative.push(
      prose(data.totalValue > 0 ? '; il guadagno non realizzato è ' : ' Il guadagno non realizzato è '),
      signedEuro(gain),
    );
    if (data.totalUnrealizedGainsPercent !== null) {
      narrative.push(prose(', il '), signedPercent(data.totalUnrealizedGainsPercent), prose(' sul prezzo di carico'));
    }
  }
  narrative.push(prose('.'));
  return narrative;
}

/** Allocazione: how far the portfolio sits from its plan, and whether that needs an action. */
export function describeAllocationSection(data: AllocationData): Narrative {
  if (!data.hasTargets) {
    return [prose('Nessun obiettivo di allocazione è impostato: le quote qui sotto sono quelle correnti, senza un piano con cui confrontarle.')];
  }

  const drifted = data.byAssetClass
    .filter((entry) => entry.differencePercent !== undefined)
    .sort((a, b) => Math.abs(b.differencePercent ?? 0) - Math.abs(a.differencePercent ?? 0));
  const worst = drifted[0];

  if (!data.rebalancingNeeded || !worst) {
    return [prose('Il portafoglio è allineato al piano: nessuna classe richiede un intervento.')];
  }

  const gap = worst.differencePercent ?? 0;
  return [
    prose(`Lo scarto più grande è su ${worst.displayName.toLowerCase()}, `),
    signedPercent(gap, 1),
    prose(' rispetto al bersaglio; '),
    figure(`${data.rebalancingActions.length}`),
    prose(` ${pluralise(data.rebalancingActions.length, 'operazione riporterebbe', 'operazioni riporterebbero')} il portafoglio in banda.`),
  ];
}

/**
 * Storico: the distance between the first point of the window and the last.
 *
 * `HistoryData` carries TWO windows — `netWorthEvolution` is the filtered one the page
 * tabulates, while `totalGrowth` is measured between `oldestSnapshot` and `latestSnapshot`,
 * which on anything but a Totale export is a different pair. The first draft of this reading
 * took its endpoints from one and its delta from the other and printed «da 289.400 € a
 * 312.480 €: +222.480 €», three numbers that cannot all be true at once.
 *
 * It now measures ONE window: the endpoints of the series it is describing, and the delta
 * between exactly those two points.
 */
export function describeHistorySection(data: HistoryData): Narrative {
  const points = data.netWorthEvolution.length;
  if (points === 0) {
    return [prose('Non ci sono ancora snapshot da cui ricostruire uno storico.')];
  }
  if (points === 1) {
    return [
      prose('È registrato un solo snapshot, '),
      euro(data.netWorthEvolution[0].totalNetWorth),
      prose(': uno solo non basta per misurare una crescita.'),
    ];
  }

  const first = data.netWorthEvolution[0].totalNetWorth;
  const last = data.netWorthEvolution[points - 1].totalNetWorth;
  const change = last - first;

  const narrative: Narrative = [
    prose('Su '),
    figure(`${points}`),
    prose(' snapshot il patrimonio è passato da '),
    euro(first),
    prose(' a '),
    euro(last),
    prose(': '),
    signedEuro(change),
  ];
  // A percentage needs a base: from zero (or from a debt) there is no growth rate to state.
  if (first > 0) {
    narrative.push(prose(', il '), signedPercent((change / first) * 100, 1));
  }
  narrative.push(prose('.'));
  return narrative;
}

/**
 * The note under the PDF's «Risparmio netto»: «28,2% di quanto è entrato», «−30,0% …» with the
 * typographic minus; `null` — no note — when it is not a rate (no income, or a deficit beyond
 * the savings floor, `meaningfulSavingsRate`, 2026-11-12): the euro figure above says it.
 */
export function describeNetSavingsNote(income: number, spending: number): string | null {
  const rate = meaningfulSavingsRate(income, spending);
  if (rate === null) return null;
  return `${withTypographicMinus(rate, formatPercentage(Math.abs(rate), 1))} di quanto è entrato`;
}

/**
 * Cashflow: what was saved over the window, and at what rate.
 *
 * The window itself is NOT stated here — the section's scope line says it, because on a Totale
 * export it is not "everything": `cashflowHistoryStartYear` floors it, and the caption that
 * names that floor is the one thing standing between the reader and a wrong conclusion.
 */
export function describeCashflowSection(data: CashflowData): Narrative {
  if (hasNoFlow(data.totalIncome, data.totalExpenses)) {
    // Rows in the calendar are recorded: what is missing is the day.
    return [prose(data.scheduledCount > 0 ? 'Nessun movimento di cassa è ancora avvenuto in questa finestra.' : 'Nessun movimento di cassa è registrato in questa finestra.')];
  }
  if (isIncomeBelowZero(data.totalIncome)) {
    return [prose('Le entrate sono sotto zero, '), signedEuro(data.totalIncome), prose('; con '), euro(data.totalExpenses), prose(' di spese il periodo chiude a '), signedEuro(data.netCashflow), prose('.')];
  }
  if (data.totalIncome <= 0) {
    return [prose('Sono uscite '), euro(data.totalExpenses), prose(', senza entrate registrate.')];
  }

  const narrative: Narrative = [];
  if (data.netCashflow >= 0 || Math.round(Math.abs(data.netCashflow)) === 0) {
    narrative.push(prose('Hai messo da parte '), euro(Math.abs(data.netCashflow)));
  } else {
    narrative.push(prose('Sono usciti '), euro(Math.abs(data.netCashflow)), prose(' più di quanto è entrato'));
  }

  if (data.numberOfMonthsTracked > 0) {
    narrative.push(
      prose(' su '),
      figure(`${data.numberOfMonthsTracked}`),
      prose(` ${pluralise(data.numberOfMonthsTracked, 'mese', 'mesi')}, in media `),
      euro(data.averageMonthlySavings),
      prose(' al mese'),
    );
  }
  // With nothing spent there is no euro to divide by.
  if (data.totalExpenses > 0) narrative.push(prose(': per ogni euro speso ne sono entrati '), figure(data.incomeToExpenseRatio.toFixed(2).replace('.', ',')));
  narrative.push(prose('.'));
  return narrative;
}

/**
 * Rendimenti: the one figure the page itself calls the recommended one, named for what it is —
 * the TWR the service returns is ANNUALISED, and the CAGR beside it is a different correction for
 * the cash flows (added to the starting capital), not the annualised form of the TWR; until
 * 2026-09-07 the sentence called the first «del periodo» and the second «pari al … annualizzato».
 * The base is on the section's scope line, not repeated here.
 */
export function describePerformanceSection(data: PerformanceData): Narrative {
  const twr = data.metrics.timeWeightedReturn;
  if (twr === undefined || twr === null) {
    return [prose('Il rendimento non è calcolabile su questa finestra.')];
  }
  const narrative: Narrative = [
    prose('Il rendimento time-weighted annualizzato è '),
    signedPercent(twr, 2),
    prose(` su ${data.periodLabel.replace(/^Tutto/, 'tutto')}`),
  ];
  if (data.metrics.cagr !== undefined && data.metrics.cagr !== null) {
    narrative.push(prose('; il CAGR, con i versamenti nel capitale iniziale, è '), signedPercent(data.metrics.cagr, 2));
  }
  narrative.push(prose('.'));
  return narrative;
}

/** FIRE: how far along the path, in one figure and one horizon. */
export function describeFireSection(data: FireData): Narrative {
  if (data.fireNumber <= 0) {
    return [prose('Il numero FIRE non è calcolabile: manca una stima di spesa annuale su cui poggiarlo.')];
  }
  const remaining = Math.max(0, data.fireNumber - data.currentNetWorth);
  const narrative: Narrative = [
    prose('Il numero FIRE è '),
    euro(data.fireNumber),
    prose(` ${atThePercent(data.safeWithdrawalRate, 1).replace("'", '’')}`),
    figure(formatPercentage(data.safeWithdrawalRate, 1)),
    prose(` di prelievo: sei ${atThePercent(data.progressToFI, 1).replace("'", '’')}`),
    figure(formatPercentage(data.progressToFI, 1)),
    prose('.'),
  ];
  if (remaining > 0) {
    narrative.push(prose(' Mancano '), euro(remaining), prose('.'));
  } else {
    narrative.push(prose(' Il traguardo è raggiunto.'));
  }
  return narrative;
}

/** «12 movimenti già in calendario…»: what the Cashflow section leaves out, said where its figures are. */
export function describeScheduledLeftOut(count: number): string {
  return count === 1
    ? 'Un movimento già in calendario, con una data successiva a quella del report, non è contato.'
    : `${count} movimenti già in calendario, con una data successiva a quella del report, non sono contati.`;
}

/** Riepilogo: the two facts that judge the whole report. */
export function describeSummarySection(data: SummaryData): Narrative {
  const { allocationScore, incomeToExpenseRatio, fireProgress } = data;
  const narrative: Narrative = [];
  if (allocationScore !== null) {
    narrative.push(prose('L’allocazione è a '), figure(`${Math.round(allocationScore)}`), prose(' su 100 dal bersaglio'));
  }
  if (incomeToExpenseRatio !== null) {
    narrative.push(
      prose(allocationScore !== null ? ' e per ogni euro speso ne entrano ' : 'Per ogni euro speso ne entrano '),
      figure(incomeToExpenseRatio.toFixed(2).replace('.', ',')),
    );
  }
  if (narrative.length > 0) narrative.push(prose('.'));
  if (fireProgress !== null) {
    const missing = Math.max(0, 100 - fireProgress);
    narrative.push(
      prose(`${narrative.length > 0 ? ' ' : ''}Alla FIRE manca ${articleOf(missing)}`),
      figure(formatPercentage(missing, 1)),
      prose(' del percorso.'),
    );
  }
  // None of the three was measured: the portfolio is what the page can answer.
  if (narrative.length > 0) return narrative;
  if (isEmptyPortfolio(data.holdings)) return [prose('Nessuna voce è registrata in portafoglio.')];
  return [prose('Il patrimonio vale '), euro(data.totalNetWorth), prose('.')];
}

/**
 * The Cashflow section's scope line — the ONE place the export's floor is spoken.
 *
 * On a Totale export `cashflowHistoryStartYear` floors the window (doc/guide/email-pdf.md § PDF Export);
 * Storico, Rendimenti and FIRE stay unbounded. That asymmetry is deliberate — the cashflow
 * before the floor is bulk-imported noise — but a reader who is not told will read "Totale" as
 * "everything" and conclude their first years had no spending.
 */
export function cashflowScopeLine(months: string[], floorYear: number | null, monthCount?: number, scheduledCount = 0): string {
  const window = months.length > 0 ? `${months[0]} – ${months[months.length - 1]}` : scheduledCount > 0 ? 'nessun mese ancora trascorso' : 'nessun mese registrato';
  // The count comes from `numberOfMonthsTracked` when the caller has it, so the range and the
  // number can never disagree about the same window.
  const count = monthCount ?? months.length;
  const base = `${window} · ${count} ${pluralise(count, 'mese', 'mesi')}`;
  return floorYear === null ? base : `${base} · da ${floorYear}, l’anno da cui lo storico è attendibile`;
}

/**
 * The Consulente's bond block (2026-11-08, the owner's addition after the interview's phase F on the mirror):
 * «--- OBBLIGAZIONI: SCADENZE ---», the one place the interview, the strategy and the instrument
 * search read what the bond part is made of — every single bond with its redemption date and the
 * years to it, every bond ETF with its value and role — so the strategy can tie each bond
 * sub-target to a goal's horizon and name the maturity nobody covers.
 *
 * No duration (owner, 2026-11-20, on the mirror tour of the one-click «Applica»): Yahoo's
 * `topHoldings.bondHoldings` proved wrong on real ETFs — an inflation-linked fund at 1,08 years of
 * duration against about 7, a 1-3 year fund at 9,8 years of average maturity — and the strategy
 * built its reasoning on the wrong figure. Only the second agent writes a duration, verified with
 * the web search; the block says so instead of printing one.
 *
 * Pure: the server hands it the holdings, the coupon facts and today's date. Nothing here reaches
 * Firestore (the server does, in `run.ts`).
 */
import type { AssistantCouponFact, AssistantHoldingRow } from '@/lib/utils/assistantPortfolioContext';
import { formatNumberIt } from '@/lib/utils/formatters';

export const BOND_TERMS_HEADER = 'OBBLIGAZIONI: SCADENZE';

/** The line over the funds: no duration here, and nobody writes one in figures before the search (2026-11-20). */
export const BOND_FUNDS_LINE =
  'ETF e fondi obbligazionari (nessuna duration qui: la verifica il secondo agente con la ricerca web, e nessuno ne scrive una in numeri prima):';

/**
 * The line under the single bonds, when one carries a premium (owner, 2026-12-08). A retail government bond is placed
 * under one code, which carries the right to the premium, and quoted under another, which the units take when they are
 * sold: the code a user saves is the quoted one, the only one a price is read on. A real report read that code beside
 * the premium and wrote that the bond does not give it — the premium is the app's count on the units bought at issue,
 * and the code says nothing against it.
 */
export const BOND_PREMIUM_NOTE =
  "Il premio finale è un dato dell'app, contato sulle unità comprate in collocamento che il registro riporta. L'ISIN salvato è quello con cui il titolo è quotato: un titolo di Stato collocato con un codice suo e quotato con un altro non perde per questo il premio, e il codice non è un motivo per metterlo in dubbio.";

const ROLE_LABELS: Record<AssistantHoldingRow['role'], string> = {
  tradable: 'negoziabile',
  frozen: 'non negoziabile',
  excluded: "fuori dall'allocazione",
};

export interface BondHoldings {
  /** Held `bond` assets, whatever class they sit in. */
  singles: AssistantHoldingRow[];
  /** Held funds classified under Obbligazioni — an ETF, never a single bond, an account or a loan. */
  funds: AssistantHoldingRow[];
}

/** The bond part of the held portfolio: singles by TYPE, funds by CLASS. A sold-out or negative row is not held. */
export function selectBondHoldings(holdings: AssistantHoldingRow[]): BondHoldings {
  const held = holdings.filter((row) => row.valueEur > 0);
  return {
    singles: held.filter((row) => row.type === 'bond'),
    funds: held.filter((row) => row.assetClass === 'bonds' && row.type !== 'bond' && row.type !== 'cash' && row.type !== 'loan'),
  };
}

export interface BondTermsInput {
  holdings: AssistantHoldingRow[];
  coupons: AssistantCouponFact[];
  /** The Italian day, ISO, the years to maturity are counted from. */
  todayIso: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Years between two ISO days, one decimal; negative past the date. */
export function yearsBetweenIso(fromIso: string, toIso: string): number | null {
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  if (Number.isNaN(from) || Number.isNaN(to)) return null;
  return (to - from) / (365.25 * DAY_MS);
}

const eur = (value: number): string => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
const eurCents = (value: number): string => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(value);
const units = (value: number): string => new Intl.NumberFormat('it-IT', { maximumFractionDigits: 6 }).format(value);
const years = (value: number): string => `${formatNumberIt(value, 1)} anni`;
const label = (row: AssistantHoldingRow): string => `${row.name}${row.ticker ? ` (${row.ticker})` : ''}`;

/**
 * The block, as lines. Nothing held → one sentence; a single bond → the ISIN the user saved, its maturity and the years to
 * it (plus the coupon when the registry knows it, and the final premium not yet lost, with `BOND_PREMIUM_NOTE` once
 * under the singles); a fund → its value and role, never a duration.
 */
export function formatBondTermsBlock(input: BondTermsInput): string[] {
  const { singles, funds } = selectBondHoldings(input.holdings);
  if (singles.length === 0 && funds.length === 0) {
    return [`--- ${BOND_TERMS_HEADER} ---`, 'Nessun titolo né ETF obbligazionario in portafoglio.'];
  }
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const lines: string[] = [
    `--- ${BOND_TERMS_HEADER} (${count(singles.length, 'titolo', 'titoli')}, ${count(funds.length, 'ETF o fondo', 'ETF o fondi')}; le scadenze degli obiettivi sono nelle risposte del percorso) ---`,
  ];

  if (singles.length > 0) {
    lines.push('Titoli singoli:');
    let premiumPrinted = false;
    for (const row of singles) {
      const coupon = input.coupons.find((fact) => fact.assetName === row.name);
      const parts: string[] = [];
      // The ISIN on record (2026-12-08): what a reader checks a tranche or a listing against — never a premium
      // (`BOND_PREMIUM_NOTE`).
      if (row.isin) parts.push(`ISIN salvato ${row.isin}`);
      if (row.maturityIso) {
        const toGo = yearsBetweenIso(input.todayIso, row.maturityIso);
        parts.push(`scade il ${row.maturityIso}${toGo !== null ? ` (${toGo < 0 ? 'scaduto' : years(toGo)})` : ''}`);
      } else {
        parts.push('scadenza non registrata');
      }
      if (coupon) {
        parts.push(coupon.annualRatePct !== null ? `cedola ${formatNumberIt(coupon.annualRatePct, 2)}% ${coupon.frequency}` : `cedola ${coupon.frequency}`);
        if (coupon.indexation) parts.push(coupon.indexation);
      }
      // Owed at maturity on the units bought at issue alone (owner, 2026-11-23): a sale gives it up, a purchase does not earn it.
      const premium = row.finalPremium;
      if (premium && row.maturityIso && row.maturityIso > input.todayIso) {
        const gross = premium.grossEur !== undefined ? ` (${eurCents(premium.grossEur)} lordi)` : '';
        parts.push(`premio finale ${formatNumberIt(premium.ratePct, 2)}% a scadenza su ${units(premium.units)} unità${gross}, perso sulle unità vendute prima, non dovuto su un nuovo acquisto`);
        premiumPrinted = true;
      }
      parts.push(`valore ${eur(row.valueEur)}`, ROLE_LABELS[row.role]);
      lines.push(`- ${label(row)}: ${parts.join(', ')}`);
    }
    if (premiumPrinted) lines.push(BOND_PREMIUM_NOTE);
  }

  if (funds.length > 0) {
    lines.push(BOND_FUNDS_LINE);
    for (const row of funds) lines.push(`- ${label(row)}: valore ${eur(row.valueEur)}, ${ROLE_LABELS[row.role]}`);
  }
  return lines;
}

/**
 * The sentences of a month's jolts: every figure comes from `MonthShockResult`, the words are fixed.
 * The headline is rendered at READ time from the stored facts, so a wording fix reaches the notes
 * already written. A property's sentence takes no gender (owner, 2026-12-19): its name is the
 * user's word, «Casa» or «Garage».
 */

import { MONTH_NAMES } from '@/lib/constants/months';
import { cachedFormatCurrencyEUR, formatSignedPercentIt } from '@/lib/utils/formatters';
import type { MonthPurchase, MonthShock, MonthShockDetail, MonthShockResult } from '@/lib/utils/monthShock';

const euro = (value: number) => cachedFormatCurrencyEUR(Math.abs(value), true);
const listOf = (items: readonly string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`);
const detailsOf = (details: readonly MonthShockDetail[]) => listOf(details.map((detail) => `${detail.label} (${euro(detail.amount)})`));

/** «Dicembre 2026». */
export function describeShockMonth(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** One jolt as a clause with no capital and no full stop. */
export function describeShockClause(shock: MonthShock): string {
  switch (shock.kind) {
    case 'market':
      return `i mercati hanno ${shock.amount < 0 ? 'tolto' : 'aggiunto'} ${euro(shock.amount)} agli investimenti (${formatSignedPercentIt(shock.share * 100)})`;
    case 'spending':
      return `spese per ${euro(shock.total)}, ${euro(shock.amount)} più di un mese tipico (${euro(shock.typical)})`;
    case 'income':
      return `entrate per ${euro(shock.total)}, ${euro(shock.amount)} più di un mese tipico (${euro(shock.typical)})`;
    case 'property': {
      const side = shock.amount >= 0 ? 'sopra' : 'sotto';
      return shock.salePrice !== null
        ? `vendita di ${shock.name} a ${euro(shock.salePrice)}, ${euro(shock.amount)} ${side} il valore registrato (${euro(shock.registered)})`
        : `il nuovo valore di ${shock.name} è ${euro(shock.amount)} ${side} quello registrato (${euro(shock.registered)})`;
    }
    case 'unexplained':
      return `${euro(shock.amount)} in ${shock.amount >= 0 ? 'più' : 'meno'} che i movimenti registrati non spiegano`;
  }
}

/** The note's first line: the month and its largest jolt. Null for a month with none. */
export function describeShockHeadline(result: Pick<MonthShockResult, 'year' | 'month' | 'shocks'>): string | null {
  const [primary] = result.shocks;
  return primary ? `${describeShockMonth(result.year, result.month)}: ${describeShockClause(primary)}.` : null;
}

/** What the largest jolt is made of, or where to look; null when there is nothing to name. */
export function describeShockDetail(shock: MonthShock): string | null {
  switch (shock.kind) {
    case 'market':
      return shock.movers.length > 0 ? `Pesano di più: ${detailsOf(shock.movers)}.` : null;
    case 'spending':
    case 'income':
      return shock.rows.length > 0 ? `Le voci più grandi: ${detailsOf(shock.rows)}.` : null;
    case 'property':
      return null;
    case 'unexplained':
      return shock.where === 'holdings'
        ? 'Guarda le quantità degli strumenti e le operazioni del registro.'
        : shock.where === 'pension'
          ? 'Guarda i versamenti registrati in Previdenza.'
          : 'Guarda i saldi dei conti, i prestiti e il valore degli immobili.';
  }
}

/** What else the month held — the houses bought, then the other jolts — in one sentence; null when there is nothing. */
export function describeShockAlso(shocks: readonly MonthShock[], purchases: readonly MonthPurchase[] = []): string | null {
  const clauses = [...purchases.map((purchase) => `acquisto di ${purchase.name}`), ...shocks.slice(1).map(describeShockClause)];
  return clauses.length > 0 ? `Nello stesso mese: ${clauses.join('; ')}.` : null;
}

/** The market sentence, placed by code around the fact the press reported: a coincidence, never a cause. */
export function describeMarketFact(fact: string): string {
  return `È il mese in cui ${fact}.`;
}

/** «Fonte: ansa.it». */
export function describeMarketFactSource(domain: string): string {
  return `Fonte: ${domain}`;
}

/**
 * What a year's figure of the FIRE pages and of the PDF stands on, and the words that say it. The rule that
 * picks the months is `resolveCashflowBase` (lib/services/fireService.ts; doc/guide/fire.md).
 */

export interface CashflowBasis {
  /** Last year, when every one of its months was recorded; null on the last recorded months. */
  wholeYear: number | null;
  /** The months behind the figure, 12 at most; 0 without a row. */
  months: number;
}

/** Up to this many months a one-off weighs enough to be said beside the figure. */
const FEW_MONTHS = 3;

const countMonths = (months: number) => (months === 1 ? '1 mese' : `${months} mesi`);

/** «cashflow 2025» · «cashflow di 12 mesi» · «cashflow di 3 mesi, annualizzato»; null without a row. */
export function describeCashflowBasis(basis: CashflowBasis): string | null {
  if (basis.months === 0) return null;
  if (basis.wholeYear !== null) return `cashflow ${basis.wholeYear}`;
  return `cashflow di ${countMonths(basis.months)}${basis.months < 12 ? ', annualizzato' : ''}`;
}

/** «Stima su 2 mesi: una spesa o un'entrata una tantum pesa 6 volte.» — null from the fourth month on. */
export function describeFewMonths(basis: CashflowBasis): string | null {
  if (basis.months === 0 || basis.months > FEW_MONTHS) return null;
  return `Stima su ${countMonths(basis.months)}: una spesa o un'entrata una tantum pesa ${12 / basis.months} volte.`;
}

/**
 * What can be said about «how much of the income was saved». A percentage of the income stops
 * being readable when the deficit is larger than the income itself (rate < −100%) or there is
 * no income at all: below that line the app speaks in euros (owner, 2026-11-12).
 *
 * The ONE door for a savings rate: every surface that prints one reads it here, never divides
 * `(income − spending) / income` on its own. The module has no imports on purpose — the server's
 * narrative modules (AI block, emails, PDF) read it beside the client's.
 */
export const SAVINGS_RATE_FLOOR = -100;

export type SavingsReading =
  | { kind: 'none' }
  | { kind: 'no-income'; spending: number }
  /** `income` is below zero when the period's income is (`isIncomeBelowZero`): the sentence then says so. */
  | { kind: 'deficit'; deficit: number; income: number; spending: number }
  | { kind: 'rate'; rate: number; savings: number; income: number; spending: number };

/**
 * An income that PRINTS below zero, in whole euros: a bond's accrued interest paid, a salary given back,
 * larger than what came in. Money that left, never «nessuna entrata» (owner, 2026-12-27).
 */
export function isIncomeBelowZero(income: number): boolean {
  // On the magnitude: `Math.round(-0.5)` is 0, and the figure prints «−1 €».
  return income < 0 && Math.round(-income) > 0;
}

/** A deficit whose income is itself below zero: the words then name the income, since the spending may be zero. */
export function isDeficitOfIncome(reading: SavingsReading): boolean {
  return reading.kind === 'deficit' && isIncomeBelowZero(reading.income);
}

/** Nothing came in, nothing went out: the one case that reads as «nessun movimento». */
export function hasNoFlow(income: number, spending: number): boolean {
  return income <= 0 && spending <= 0 && !isIncomeBelowZero(income);
}

/**
 * `income` is SIGNED, `spending` a magnitude. An income below zero is a deficit in euros, the income
 * included (the net every trio prints), also with no spending; a few cents below zero count as none.
 */
export function readSavings(income: number, spending: number): SavingsReading {
  const outflow = Math.max(spending, 0);
  if (isIncomeBelowZero(income)) return { kind: 'deficit', deficit: outflow - income, income, spending: outflow };
  const inflow = Math.max(income, 0);
  if (inflow === 0) return outflow === 0 ? { kind: 'none' } : { kind: 'no-income', spending: outflow };
  const savings = inflow - outflow;
  const rate = (savings / inflow) * 100;
  if (rate < SAVINGS_RATE_FLOOR) return { kind: 'deficit', deficit: -savings, income: inflow, spending: outflow };
  return { kind: 'rate', rate, savings, income: inflow, spending: outflow };
}

/** The rate when it can be printed as a percentage, else `null`. */
export function meaningfulSavingsRate(income: number, spending: number): number | null {
  const reading = readSavings(income, spending);
  return reading.kind === 'rate' ? reading.rate : null;
}

/** Σ savings / Σ income over the periods that are rates; `null` when none is. */
export function weightedSavingsRate(periods: readonly { income: number; spending: number }[]): number | null {
  let income = 0;
  let savings = 0;
  for (const period of periods) {
    const reading = readSavings(period.income, period.spending);
    if (reading.kind !== 'rate') continue;
    income += reading.income;
    savings += reading.savings;
  }
  return income > 0 ? (savings / income) * 100 : null;
}

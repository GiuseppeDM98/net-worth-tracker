/**
 * The labels of a chart's axis. A module of its own: `formatters.ts` is loaded by the public landing,
 * which draws no axis (2026-12-24).
 */

/** A figure with the decimals it needs, down to the price of a cent's fraction: «8», «7,5», «1,35», «100,065», «−2,5». */
export function formatTickNumber(value: number): string {
  // `+ 0` turns the −0 of a rounded tick into 0; Intl prints a hyphen, the page's minus is U+2212.
  return (Math.round(value * 1e8) / 1e8 + 0).toLocaleString('it-IT', { maximumFractionDigits: 8 }).replace(/^-/, '\u2212');
}

/** The label of a tick in euro written out, never compact and never rounded: «1200 €», «0,5 €», «30.250 €». */
export function formatEuroTick(value: number): string {
  return `${formatTickNumber(value)}\u00A0€`;
}

/**
 * The label of a tick on an axis of euro: compact, and EXACT — «7,5k €», «1,35k €», «8k €», «1,25 Mln €».
 * Recharts puts its ticks at 0, 2500, 5000, 7500: rounded to whole thousands they read 3k, 5k, 8k, and a
 * line at 8000 € was drawn above «8k €» (2026-12-24). A figure that needs a third decimal goes back to
 * the unit below («1035k €», «1575 €»), and a unit price keeps the decimals of its ticks. The labels differ in length: the axis takes `width="auto"`.
 */
export function formatCurrencyTick(value: number): string {
  const magnitude = Math.abs(value);
  const isExactAt = (unit: number) => Math.abs((value / unit) * 100 - Math.round((value / unit) * 100)) < 1e-6;
  if (magnitude >= 1_000_000 && isExactAt(1_000_000)) return `${formatTickNumber(value / 1_000_000)} Mln\u00A0€`;
  if (magnitude >= 1_000 && isExactAt(1_000)) return `${formatTickNumber(value / 1_000)}k\u00A0€`;
  if (magnitude >= 1_000_000) return `${formatTickNumber(value / 1_000)}k\u00A0€`;
  return `${formatTickNumber(value)}\u00A0€`;
}

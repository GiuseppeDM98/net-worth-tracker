/**
 * THE rule of a holding's weight in a list by asset (owner, 2026-12-28): a share of what is OWNED, the
 * sum of the values above zero. A debt is a share of nothing owned — it has no weight and reads «debito»
 * — and never lowers the base: on the total net of the loans a house beside its mortgage weighed over
 * 100%. Read by Patrimonio › Strumenti, Storico › Valore per strumento, the Panoramica's «Asset
 * principali» and the PDF. The shares by CLASS and by Intestatario stay on the net total.
 */

/** The base: what stands above zero. */
export function sumPositive(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + Math.max(value, 0), 0);
}

/** A value's weight on what is owned, 0-100; null for a debt, and without a base. */
export function computeWeight(value: number, ownedValue: number): number | null {
  return value < 0 || ownedValue <= 0 ? null : (value / ownedValue) * 100;
}

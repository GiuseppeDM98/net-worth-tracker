/**
 * The vertical scale of the in-tile bars (DESIGN.md → In-tile Bars), hand-written SVG whose y grows
 * downward. Zero sits on the bottom edge until a value is below it — a bond's rateo paid can take a
 * month of income there — and rises then as far as the lowest bar needs. Pure.
 */

export interface BarScale {
  /** Where zero is drawn: the baseline every bar starts from. */
  zeroY: number;
  yOf: (value: number) => number;
  /** The rect of one bar: up from the baseline, or down from it below zero. */
  barOf: (value: number) => { y: number; height: number };
}

/** `headRoom` is kept free above the tallest bar and, when a value is below zero, under the lowest one. */
export function buildBarScale(values: readonly number[], viewHeight: number, headRoom: number): BarScale {
  const top = Math.max(...values, 0);
  const bottom = Math.min(...values, 0);
  const room = viewHeight - (bottom < 0 ? headRoom * 2 : headRoom);
  const unit = room / Math.max(top - bottom, 1);
  const zeroY = bottom < 0 ? viewHeight - headRoom + bottom * unit : viewHeight;
  const yOf = (value: number) => zeroY - value * unit;
  return { zeroY, yOf, barOf: (value) => ({ y: Math.min(yOf(value), zeroY), height: Math.abs(value) * unit }) };
}

/**
 * How a plan's first months bring the cash back to its reserve (owner, 2026-11-17 and 2026-11-19):
 * the ONE loop the plan of accumulation's engine (`computeUsableLiquidity`) and the Consulente's
 * operating plan (`reconcileOperatingPlan`) both count the «solo riserva» instalments with, so the
 * months a report announces are the months the Calendario will show.
 *
 * The order is the order the money arrives: the sales due by the first month, then, month by month,
 * a later sale BEFORE that month's inflow. A month whose inflow still refills buys nothing.
 */

const EPSILON = 1e-9;

/** A sale's proceeds and the month they arrive in, 0-based inside the months scheduled (0 = due at once). */
export interface RefillSale {
  offset: number;
  eur: number;
}

export interface ReserveRefill {
  /** The months whose inflow refills the reserve and buys nothing (0..months). */
  refillMonths: number;
  /** What each later sale has left once it refilled: its tranche, spent from its own month. */
  later: RefillSale[];
}

export function refillReserve(shortfallEur: number, monthlyInflowEur: number, months: number, sales: readonly RefillSale[]): ReserveRefill {
  const dueEur = sales.filter((sale) => sale.offset === 0).reduce((sum, sale) => sum + sale.eur, 0);
  let gapEur = Math.max(0, shortfallEur - dueEur);
  let refillMonths = 0;
  const later: RefillSale[] = [];
  for (let m = 0; m < months; m++) {
    for (const sale of sales) {
      if (m === 0 || sale.offset !== m) continue;
      const refillEur = Math.min(gapEur, sale.eur);
      gapEur -= refillEur;
      if (sale.eur - refillEur > EPSILON) later.push({ offset: m, eur: sale.eur - refillEur });
    }
    if (gapEur > EPSILON) {
      gapEur -= Math.min(gapEur, monthlyInflowEur);
      refillMonths = m + 1;
    }
  }
  return { refillMonths, later };
}

/**
 * Client reader of the ten-year BTP's monthly yield: `GET /api/benchmarks/btp-yield`, which answers
 * the series the snapshot cron stored (lib/server/btpYieldService.ts) — the default risk-free rate
 * of Rendimenti (lib/utils/riskFreeRate.ts). Read by the page's hook and by the PDF.
 */

import { authenticatedFetch } from '@/lib/utils/authFetch';
import type { RiskFreeMonth } from '@/lib/utils/riskFreeRate';
import type { BtpYieldResponse } from '@/types/benchmarks';

/**
 * The stored series, oldest month first; empty before the cron's first run.
 *
 * Rejects when the route does not answer 200: the caller reads that as «no series» and falls back
 * to the account's fixed rate — a risk-free rate that cannot be read never fails a page.
 */
export async function fetchBtpYieldSeries(): Promise<RiskFreeMonth[]> {
  const response = await authenticatedFetch('/api/benchmarks/btp-yield');
  if (!response.ok) {
    throw new Error(`BTP yield not read: ${response.status} ${response.statusText}`);
  }
  const body = (await response.json()) as BtpYieldResponse;
  return Array.isArray(body.monthlyRates) ? body.monthlyRates : [];
}

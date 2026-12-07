import 'server-only';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import type { RiskFreeMonth } from '@/lib/utils/riskFreeRate';

/**
 * The yield of the ten-year BTP, month by month (owner, 2026-12-07): the default risk-free rate of
 * Rendimenti (lib/utils/riskFreeRate.ts).
 *
 * The source is the ECB Data Portal — the long-term interest rate for convergence purposes, Italy,
 * a monthly average published one to two months behind, history from 1991. No key. It is public
 * data shared by every account: one document, `ecb-rate-cache/italy-10y`, beside the deposit
 * facility rate (ecbRatesService.ts) and under the same Firestore rule (signed-in read, no client
 * write).
 *
 * Only the snapshot cron calls the ECB (`refreshBtpYieldIfStale`); the route a page reads
 * (`/api/benchmarks/btp-yield`) reads the document and nothing else, so a user's request never
 * waits on a third party and the emulators answer what the seed planted.
 */

const CACHE_COLLECTION = 'ecb-rate-cache';
const CACHE_DOC = 'italy-10y';

// The cron runs once a day: twenty hours, not twenty-four, so a run a few minutes early still refreshes.
const REFRESH_AFTER_MS = 20 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;

export const BTP_YIELD_SERIES_URL =
  'https://data-api.ecb.europa.eu/service/data/IRS/M.IT.L.L40.CI.0000.EUR.N.Z?format=csvdata&detail=dataonly';

export interface StoredBtpYield {
  months: RiskFreeMonth[];
  cachedAt: Date;
}

/**
 * The portal's CSV as months, oldest first. The columns are found by NAME (`TIME_PERIOD`,
 * `OBS_VALUE`): their position is the portal's to change. A row without a month or a number is
 * skipped; an answer with no such column or no such row throws — the portal answers a maintenance
 * page in HTML with a 200 often enough (a 503 was seen on 2026-12-07) that «it parsed to nothing»
 * must never overwrite the stored series.
 */
export function parseBtpYieldCsv(csv: string): RiskFreeMonth[] {
  const lines = csv.split(/\r?\n/).filter((line) => line.trim() !== '');
  const header = (lines[0] ?? '').split(',').map((cell) => cell.trim());
  const periodAt = header.indexOf('TIME_PERIOD');
  const valueAt = header.indexOf('OBS_VALUE');
  if (periodAt < 0 || valueAt < 0) throw new Error('BTP yield: the answer is not the expected CSV');

  const months: RiskFreeMonth[] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(',');
    const period = /^(\d{4})-(\d{2})$/.exec((cells[periodAt] ?? '').trim());
    const raw = (cells[valueAt] ?? '').trim();
    const rate = Number(raw);
    if (!period || raw === '' || !Number.isFinite(rate)) continue;
    months.push({ year: Number(period[1]), month: Number(period[2]), rate });
  }
  if (months.length === 0) throw new Error('BTP yield: the CSV holds no month');
  return months.sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));
}

/** Reads the series from the ECB Data Portal. Throws on anything but a CSV with months in it. */
export async function fetchBtpYield(): Promise<RiskFreeMonth[]> {
  const response = await fetch(BTP_YIELD_SERIES_URL, {
    headers: { Accept: 'text/csv' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`BTP yield: ECB Data Portal answered ${response.status}`);
  return parseBtpYieldCsv(await response.text());
}

/** The stored series, or `null` before the cron's first run. */
export async function readBtpYield(): Promise<StoredBtpYield | null> {
  const snap = await adminDb.collection(CACHE_COLLECTION).doc(CACHE_DOC).get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  const months = Array.isArray(data.monthlyRates) ? (data.monthlyRates as RiskFreeMonth[]) : [];
  // A document planted by a seed may carry a Date or nothing: epoch, i.e. «refresh at the next run».
  const cachedAt = data.cachedAt instanceof Timestamp ? data.cachedAt.toDate() : new Date(0);
  return { months, cachedAt };
}

async function writeBtpYield(months: RiskFreeMonth[]): Promise<void> {
  await adminDb.collection(CACHE_COLLECTION).doc(CACHE_DOC).set({
    monthlyRates: months,
    cachedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * The cron's step: refresh the stored series when it is older than a day.
 *
 * Throws when the portal cannot be read or answers a history SHORTER than the stored one (a
 * truncated answer: a published month is never withdrawn) — the caller logs and goes on, and the
 * stored series stays as it was.
 */
export async function refreshBtpYieldIfStale(now: number = Date.now()): Promise<'fresh' | 'refreshed'> {
  const stored = await readBtpYield();
  if (stored && stored.months.length > 0 && now - stored.cachedAt.getTime() < REFRESH_AFTER_MS) return 'fresh';

  const months = await fetchBtpYield();
  if (stored && months.length < stored.months.length) {
    throw new Error(`BTP yield: ${months.length} months answered, ${stored.months.length} stored — kept the stored series`);
  }
  await writeBtpYield(months);
  return 'refreshed';
}

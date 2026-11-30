/**
 * The daily archive's rows for the base account (2026-11-30): the last `count` Italian days ending today,
 * written to the Firestore emulator on the wire (`Authorization: Bearer owner`, the pattern of
 * `accumuloFixture.ts`) under `dailySnapshots/{test-user-1}/months/{YYYY-MM}` and removed after. The
 * archive is read by the client SDK, not through a route: `page.route` cannot stub it, only the
 * emulator holds it. The values are invented and round; the instruments are the base seed's.
 *
 * A helper, not a spec: no project collects it (`testMatch`), it only exports.
 */

import { expect } from '@playwright/test';
import { FIRESTORE_DOCUMENTS } from './emulator';

const HEADERS = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const OWNER = 'test-user-1';
/** The instruments whose days are written: the base seed's, so whichever row the tab selects has a daily line. */
const SEED_ASSETS: Record<string, number> = { 'seed-vwce': 110, 'seed-aapl': 175, 'seed-btp': 101, 'seed-btc': 55_000 };

type Json = Record<string, unknown>;

function toValue(value: unknown): Json {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  return { mapValue: { fields: toFields(value as Json) } };
}

function toFields(object: Json): Json {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, toValue(value)]));
}

/** The Italian calendar day `back` days before today, as YYYY-MM-DD. */
function italyDay(back: number): string {
  const now = new Date(Date.now() - back * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** The month documents a window of `count` days touches, as `YYYY-MM` keys. */
function monthKeys(count: number): string[] {
  return [...new Set(Array.from({ length: count }, (_, back) => italyDay(back).slice(0, 7)))];
}

export async function seedDailyArchive(count = 25): Promise<void> {
  const months = new Map<string, Record<string, Json>>();
  for (let back = count - 1; back >= 0; back--) {
    const iso = italyDay(back);
    const key = iso.slice(0, 7);
    const step = count - back;
    const assets = Object.fromEntries(Object.entries(SEED_ASSETS).map(([id, price]) => [id, { q: 10, v: 10 * price + step * 10 }]));
    const day = { netWorth: 100_000 + step * 100, liquid: 10_000, byClass: { equity: 60_000 + step * 100, bonds: 30_000, cash: 10_000 }, assets, at: `${iso}T20:00:00Z` };
    months.set(key, { ...(months.get(key) ?? {}), [iso.slice(8, 10)]: day });
  }
  for (const [key, days] of months) {
    const res = await fetch(`${FIRESTORE_DOCUMENTS}/dailySnapshots/${OWNER}/months/${key}`, {
      method: 'PATCH',
      headers: HEADERS,
      body: JSON.stringify({ fields: toFields({ userId: OWNER, month: key, updatedAt: new Date(), days }) }),
    });
    expect(res.ok, `dailySnapshots/${key}: ${res.status}`).toBe(true);
  }
}

export async function removeDailyArchive(count = 25): Promise<void> {
  for (const key of monthKeys(count)) {
    await fetch(`${FIRESTORE_DOCUMENTS}/dailySnapshots/${OWNER}/months/${key}`, { method: 'DELETE', headers: HEADERS });
  }
}

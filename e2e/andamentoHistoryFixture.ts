/**
 * An account of its own for the days of a past year and of «Storico» (Patrimonio › Andamento, 2027-01-01): sixteen
 * monthly snapshots, October 2025 → January 2027, and the daily archive from 12 November 2026 to 15 January 2027
 * (26 December skipped). «ETF Alfa» is held throughout and bought again on 10 December; «ETF Beta» is sold whole
 * on 5 December, so its last day is the 4th. Invented, round figures.
 *
 * It is shared with the base account, as `secondAccount.ts`: the page opens on it through the key the app remembers the
 * chosen account under, at any width and with the base session. The story is dated, so the clock is stopped inside it.
 *
 * A helper, not a spec: no project collects it (`testMatch`), it only exports.
 */

import { expect, type Page } from '@playwright/test';
import { FIRESTORE_DOCUMENTS } from './emulator';

const ACCOUNT = 'e2e-andamento-history';
const HEADERS = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const NOW = '2027-01-15T21:30:00+01:00';
const LAST_DAY = '2027-01-15';
const FIRST_ARCHIVED = '2026-11-12';
const SKIPPED = '2026-12-26';
const WRITTEN = new Date('2026-12-31T11:00:00Z');

type Json = Record<string, unknown>;

function toValue(value: unknown): Json {
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'number') return { doubleValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } };
  return { mapValue: { fields: toFields(value as Json) } };
}

function toFields(object: Json): Json {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, toValue(value)]));
}

/** Days since 1 October 2025; the price rises a cent of its base a day and dips every seventh. */
const dayIndex = (iso: string) => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse('2025-10-01T12:00:00Z')) / 86_400_000);
const priceOn = (base: number, iso: string) => Math.round(base * (1 + dayIndex(iso) * 0.001 - (dayIndex(iso) % 7 === 0 ? 0.01 : 0)) * 100) / 100;

const INSTRUMENTS = [
  { id: `${ACCOUNT}-alfa`, name: 'ETF Alfa', ticker: 'ALFA', base: 100, quantityOn: (iso: string) => (iso >= '2026-12-10' ? 110 : 100) },
  { id: `${ACCOUNT}-beta`, name: 'ETF Beta', ticker: 'BETA', base: 50, quantityOn: (iso: string) => (iso >= '2026-12-05' ? 0 : 100) },
];

function holdings(iso: string) {
  return INSTRUMENTS.map((item) => ({ ...item, quantity: item.quantityOn(iso), price: priceOn(item.base, iso) })).filter((item) => item.quantity > 0);
}

function documents(): Map<string, Json> {
  const docs = new Map<string, Json>();
  docs.set(`account-access/${ACCOUNT}`, { ownerUid: ACCOUNT, ownerEmail: 'andamento@example.com', ownerDisplayName: 'Andamento Prova', memberUids: ['test-user-1'], members: [] });
  docs.set(`assetAllocationTargets/${ACCOUNT}`, { userId: ACCOUNT, targets: { equity: { targetPercentage: 100 } } });
  docs.set(`assetTransactionsMeta/${ACCOUNT}`, { userId: ACCOUNT, baselineMigratedAt: WRITTEN });
  for (const item of INSTRUMENTS) {
    docs.set(`assets/${item.id}`, {
      userId: ACCOUNT, ticker: item.ticker, name: item.name, type: 'etf', assetClass: 'equity', currency: 'EUR',
      quantity: item.quantityOn(LAST_DAY), averageCost: item.base, currentPrice: priceOn(item.base, LAST_DAY), lastPriceUpdate: WRITTEN, createdAt: WRITTEN, updatedAt: WRITTEN,
    });
  }
  const trades = [
    { id: 'buy', asset: INSTRUMENTS[0], type: 'buy', iso: '2026-12-10', quantity: 10 },
    { id: 'sell', asset: INSTRUMENTS[1], type: 'sell', iso: '2026-12-05', quantity: 100 },
  ];
  for (const { id, asset, type, iso, quantity } of trades) {
    const price = priceOn(asset.base, iso);
    docs.set(`assetTransactions/${ACCOUNT}-${id}`, { userId: ACCOUNT, assetId: asset.id, type, date: new Date(`${iso}T11:00:00Z`), quantity, pricePerUnit: price, priceEur: price, createdAt: WRITTEN, updatedAt: WRITTEN });
  }
  for (let ordinal = 2025 * 12 + 9; ordinal <= 2027 * 12; ordinal++) {
    const year = Math.floor(ordinal / 12);
    const month = (ordinal % 12) + 1;
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const iso = end > LAST_DAY ? LAST_DAY : end;
    const rows = holdings(iso).map((item) => ({ assetId: item.id, ticker: item.ticker, name: item.name, quantity: item.quantity, price: item.price, totalValue: item.quantity * item.price }));
    const total = rows.reduce((sum, row) => sum + row.totalValue, 0);
    docs.set(`monthly-snapshots/${ACCOUNT}-${year}-${month}`, {
      userId: ACCOUNT, year, month, totalNetWorth: total, liquidNetWorth: total, illiquidNetWorth: 0, byAssetClass: { equity: total }, byAsset: rows, assetAllocation: { equity: 100 }, createdAt: new Date(`${iso}T20:00:00Z`),
    });
  }
  const months = new Map<string, Json>();
  for (let time = Date.parse(`${FIRST_ARCHIVED}T12:00:00Z`); time <= Date.parse(`${LAST_DAY}T12:00:00Z`); time += 86_400_000) {
    const iso = new Date(time).toISOString().slice(0, 10);
    if (iso === SKIPPED) continue;
    const held = holdings(iso);
    const total = held.reduce((sum, item) => sum + item.quantity * item.price, 0);
    const day = { netWorth: total, liquid: total, byClass: { equity: total }, assets: Object.fromEntries(held.map((item) => [item.id, { q: item.quantity, v: item.quantity * item.price }])), at: `${iso}T20:00:00Z` };
    months.set(iso.slice(0, 7), { ...months.get(iso.slice(0, 7)), [iso.slice(8)]: day });
  }
  for (const [month, days] of months) docs.set(`dailySnapshots/${ACCOUNT}/months/${month}`, { userId: ACCOUNT, month, updatedAt: WRITTEN, days });
  return docs;
}

export async function plantAndamentoHistory(): Promise<void> {
  await Promise.all(
    [...documents()].map(async ([path, data]) => {
      const res = await fetch(`${FIRESTORE_DOCUMENTS}/${path}`, { method: 'PATCH', headers: HEADERS, body: JSON.stringify({ fields: toFields(data) }) });
      expect(res.ok, `${path}: ${res.status}`).toBe(true);
    }),
  );
}

/** What was planted, and what the app computes for the account when its page is opened. */
export async function removeAndamentoHistory(): Promise<void> {
  const computed = ['performance-cache', 'dashboardOverviewSummaries', 'storicoSummaries', 'analisiSummaries'].map((name) => `${name}/${ACCOUNT}`);
  await Promise.all([...documents().keys(), ...computed].map((path) => fetch(`${FIRESTORE_DOCUMENTS}/${path}`, { method: 'DELETE', headers: HEADERS })));
}

/** Opens Andamento of that account on a period, on the evening of 15 January 2027. */
export async function openAndamentoHistory(page: Page, period: string): Promise<void> {
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript((account) => window.localStorage.setItem('activeAccount:test-user-1', account), ACCOUNT);
  await page.goto(`/dashboard/assets?tab=andamento&anno=${period}`, { waitUntil: 'load' });
}

export const HISTORY_ROW = { alfa: INSTRUMENTS[0].id, beta: INSTRUMENTS[1].id };

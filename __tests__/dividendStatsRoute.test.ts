/**
 * Tests for app/api/dividends/stats/route.ts — the route's ANSWER, pinned on a fixture.
 *
 * The fixture is the mirror's shape (2026-10-05: 7 dividends, received and announced, a coupon, a
 * dividend in USD with its EUR fields, an instrument already sold, a ledger and a static position),
 * served by an in-memory Admin Firestore that honours `where` and `orderBy` — so the route runs its
 * REAL readers, whatever they are. CAPTURED_ANSWER below is the JSON the route answered while it
 * still made seven serial reads, the dividends four times — captured on 2026-10-05 from this very
 * file: the route that reads once must answer the same `success`, `stats` and `period`.
 *
 * Since the same day the answer also carries `dividends`, the owner's whole registry: the list the
 * Dividendi tab used to ask `/api/dividends` for in a second request (the collection read once per
 * route, twice per opening). It is pinned against that route's own answer on the same fixture.
 *
 * Seen RED on purpose (2026-10-05): one read per collection, on the old route («dividends: 4»);
 * the `Server-Timing` stages, with `mark('db')` removed («auth, compute, total»); the registry,
 * with the field dropped from the answer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

type Row = { id: string; data: Record<string, unknown> };

const { verifyIdTokenMock, accountAccessGetMock, collections, readsByCollection, failingCollections } = vi.hoisted(() => ({
  // Collections whose read rejects, to fail one stage of the route at a time.
  failingCollections: new Set<string>(),
  verifyIdTokenMock: vi.fn(),
  accountAccessGetMock: vi.fn(),
  collections: new Map<string, Array<{ id: string; data: Record<string, unknown> }>>(),
  readsByCollection: new Map<string, number>(),
}));

// A comparable value: Timestamps and Dates by their instant, everything else as it is.
function comparable(value: unknown): unknown {
  if (value && typeof value === 'object' && 'toMillis' in value) return (value as Timestamp).toMillis();
  if (value instanceof Date) return value.getTime();
  return value;
}

vi.mock('@/lib/firebase/admin', () => {
  function query(name: string, filters: Array<(row: Row) => boolean> = [], order?: { field: string; direction: 'asc' | 'desc' }) {
    return {
      where(field: string, op: string, value: unknown) {
        const test = (row: Row) => {
          const left = comparable(row.data[field]) as number | string;
          const right = comparable(value) as number | string;
          if (left === undefined) return false;
          if (op === '==') return left === right;
          if (op === '>=') return left >= right;
          if (op === '<=') return left <= right;
          throw new Error(`Unsupported operator ${op}`);
        };
        return query(name, [...filters, test], order);
      },
      orderBy(field: string, direction: 'asc' | 'desc' = 'asc') {
        return query(name, filters, { field, direction });
      },
      async get() {
        readsByCollection.set(name, (readsByCollection.get(name) ?? 0) + 1);
        if (failingCollections.has(name)) throw new Error(`${name} unavailable`);
        let rows = (collections.get(name) ?? []).filter((row) => filters.every((test) => test(row)));
        if (order) {
          // Firestore drops a document without the ordered field, and breaks ties by document id
          // in the direction of the order.
          rows = rows
            .filter((row) => row.data[order.field] !== undefined)
            .sort((a, b) => {
              const left = comparable(a.data[order.field]) as number;
              const right = comparable(b.data[order.field]) as number;
              const byField = left === right ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : left < right ? -1 : 1;
              return order.direction === 'desc' ? -byField : byField;
            });
        }
        const docs = rows.map((row) => ({ id: row.id, data: () => row.data }));
        return { docs, size: docs.length, empty: docs.length === 0 };
      },
    };
  }
  return {
    adminAuth: { verifyIdToken: verifyIdTokenMock },
    adminDb: {
      collection: vi.fn((name: string) => {
        if (name === 'account-access') return { doc: vi.fn(() => ({ get: accountAccessGetMock })) };
        return query(name);
      }),
    },
  };
});

import { GET as dividendStatsRoute } from '@/app/api/dividends/stats/route';
import { GET as dividendsRoute } from '@/app/api/dividends/route';
import CAPTURED_ANSWER from './dividendStatsRoute.answer.json';

const OWNER = 'owner-1';
const NOW = new Date('2026-06-15T10:00:00.000Z');
const ts = (iso: string) => Timestamp.fromDate(new Date(iso));

function dividend(id: string, fields: Record<string, unknown>): Row {
  return {
    id,
    data: {
      userId: OWNER,
      currency: 'EUR',
      isAutoGenerated: false,
      createdAt: ts('2025-01-01T00:00:00Z'),
      updatedAt: ts('2025-01-01T00:00:00Z'),
      ...fields,
    },
  };
}

function seedFixture() {
  collections.set('assets', [
    { id: 'a-orni', data: { userId: OWNER, ticker: 'ORNI.MI', name: 'Ornitorinco', type: 'stock', currency: 'EUR', quantity: 100, currentPrice: 15, averageCost: 12 } },
    { id: 'a-aapl', data: { userId: OWNER, ticker: 'AAPL', name: 'Apple', type: 'stock', currency: 'USD', quantity: 10, currentPrice: 200, currentPriceEur: 180, averageCost: 150, holdingStartDate: ts('2026-01-01T00:00:00Z') } },
    { id: 'a-btp', data: { userId: OWNER, ticker: 'IT0005547408', name: 'BTP 2031', type: 'bond', currency: 'EUR', quantity: 50, currentPrice: 101, averageCost: 99 } },
    { id: 'a-tap', data: { userId: OWNER, ticker: 'TAP.MI', name: 'Tapiro', type: 'stock', currency: 'EUR', quantity: 0, currentPrice: 2, averageCost: 20 } },
    { id: 'x-other', data: { userId: 'someone-else', ticker: 'VWCE.DE', name: 'Other', type: 'etf', currency: 'EUR', quantity: 1, currentPrice: 100, averageCost: 90 } },
  ]);
  collections.set('dividends', [
    dividend('d1', { assetId: 'a-orni', assetTicker: 'ORNI.MI', assetName: 'Ornitorinco', dividendType: 'ordinary', exDate: ts('2025-05-19T00:00:00Z'), paymentDate: ts('2025-05-21T00:00:00Z'), dividendPerShare: 0.25, quantity: 100, grossAmount: 25, taxAmount: 6.5, netAmount: 18.5, costPerShare: 12 }),
    dividend('d2', { assetId: 'a-orni', assetTicker: 'ORNI.MI', assetName: 'Ornitorinco', dividendType: 'interim', exDate: ts('2025-11-17T00:00:00Z'), paymentDate: ts('2025-11-19T00:00:00Z'), dividendPerShare: 0.26, quantity: 100, grossAmount: 26, taxAmount: 6.76, netAmount: 19.24 }),
    dividend('d3', { assetId: 'a-orni', assetTicker: 'ORNI.MI', assetName: 'Ornitorinco', dividendType: 'final', exDate: ts('2026-09-21T00:00:00Z'), paymentDate: ts('2026-09-23T00:00:00Z'), dividendPerShare: 0.26, quantity: 100, grossAmount: 26, taxAmount: 6.76, netAmount: 19.24 }),
    // Paid at UTC midnight of «today»: received for the period, never upcoming.
    dividend('d4', { assetId: 'a-aapl', assetTicker: 'AAPL', assetName: 'Apple', dividendType: 'ordinary', currency: 'USD', exDate: ts('2026-06-12T00:00:00Z'), paymentDate: ts('2026-06-15T00:00:00Z'), dividendPerShare: 0.26, quantity: 10, grossAmount: 2.6, taxAmount: 0.39, netAmount: 2.21, grossAmountEur: 2.4, taxAmountEur: 0.36, netAmountEur: 2.04, exchangeRate: 0.923, costPerShare: 150 }),
    dividend('d5', { assetId: 'a-btp', assetTicker: 'IT0005547408', assetName: 'BTP 2031', dividendType: 'coupon', exDate: ts('2026-02-27T00:00:00Z'), paymentDate: ts('2026-03-01T00:00:00Z'), dividendPerShare: 1.25, quantity: 50, grossAmount: 62.5, taxAmount: 7.8125, netAmount: 54.6875 }),
    dividend('d6', { assetId: 'a-btp', assetTicker: 'IT0005547408', assetName: 'BTP 2031', dividendType: 'coupon', exDate: ts('2026-08-28T00:00:00Z'), paymentDate: ts('2026-09-01T00:00:00Z'), dividendPerShare: 1.25, quantity: 50, grossAmount: 62.5, taxAmount: 7.8125, netAmount: 54.6875, isProvisional: true }),
    dividend('d7', { assetId: 'a-tap', assetTicker: 'TAP.MI', assetName: 'Tapiro', dividendType: 'ordinary', exDate: ts('2025-05-19T00:00:00Z'), paymentDate: ts('2025-05-21T00:00:00Z'), dividendPerShare: 0.4, quantity: 100, grossAmount: 40, taxAmount: 10.4, netAmount: 29.6 }),
    dividend('x1', { userId: 'someone-else', assetId: 'x-other', assetTicker: 'VWCE.DE', assetName: 'Other', dividendType: 'ordinary', exDate: ts('2026-01-01T00:00:00Z'), paymentDate: ts('2026-01-05T00:00:00Z'), dividendPerShare: 1, quantity: 1, grossAmount: 1, taxAmount: 0.26, netAmount: 0.74 }),
  ]);
  collections.set('monthly-snapshots', [
    { id: `${OWNER}-2025-12`, data: { userId: OWNER, year: 2025, month: 12, totalNetWorth: 10000, byAsset: [{ assetId: 'a-orni', quantity: 100, totalValue: 1400 }] } },
  ]);
  collections.set('assetTransactions', [
    { id: 't1', data: { userId: OWNER, assetId: 'a-orni', type: 'buy', date: ts('2024-01-10T00:00:00Z'), quantity: 100, pricePerUnit: 12, priceEur: 12, fees: 0, createdAt: ts('2024-01-10T00:00:00Z'), updatedAt: ts('2024-01-10T00:00:00Z') } },
    { id: 't2', data: { userId: OWNER, assetId: 'a-tap', type: 'buy', date: ts('2024-03-01T00:00:00Z'), quantity: 100, pricePerUnit: 20, priceEur: 20, fees: 0, createdAt: ts('2024-03-01T00:00:00Z'), updatedAt: ts('2024-03-01T00:00:00Z') } },
    { id: 't3', data: { userId: OWNER, assetId: 'a-tap', type: 'sell', date: ts('2025-09-01T00:00:00Z'), quantity: 100, pricePerUnit: 24, priceEur: 24, fees: 0, createdAt: ts('2025-09-01T00:00:00Z'), updatedAt: ts('2025-09-01T00:00:00Z') } },
  ]);
}

// The four shapes the route is called with: no bounds (the tab's own call), a closed range, one
// bound only (the other filled by the route), an asset filter.
const QUERIES = {
  all: `userId=${OWNER}`,
  year2025: `userId=${OWNER}&startDate=2025-01-01&endDate=2025-12-31`,
  fromOnly: `userId=${OWNER}&startDate=2026-01-01`,
  eniOnly: `userId=${OWNER}&assetId=a-orni`,
};

function request(query: string, authenticated = true, path = '/api/dividends/stats'): NextRequest {
  return new NextRequest(`http://localhost${path}?${query}`, {
    headers: authenticated ? { authorization: 'Bearer token' } : {},
  });
}

describe('GET /api/dividends/stats', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    collections.clear();
    readsByCollection.clear();
    failingCollections.clear();
    seedFixture();
    verifyIdTokenMock.mockResolvedValue({ uid: OWNER, registered: true });
    accountAccessGetMock.mockResolvedValue({ exists: false, data: () => undefined });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(Object.entries(QUERIES))('answers the figures the seven-read route answered (%s)', async (name, query) => {
    const response = await dividendStatsRoute(request(query));
    expect(response.status).toBe(200);
    const answer = await response.json();
    // The registry is pinned by the next case; everything else is the captured answer, whole.
    delete answer.dividends;
    expect(answer).toEqual(CAPTURED_ANSWER[name as keyof typeof QUERIES]);
  });

  // The tab's list rides the same answer, so opening the tab costs one request and one read of the
  // collection. It is the WHOLE registry whatever was asked: the bounds and the instrument only
  // ever narrowed `periodStats`.
  it.each(Object.values(QUERIES))('carries the whole registry, as /api/dividends answers it (%s)', async (query) => {
    const registry = await (await dividendsRoute(request(`userId=${OWNER}`, true, '/api/dividends'))).json();
    expect(registry.dividends.map((row: { id: string }) => row.id).sort()).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7']);

    const response = await dividendStatsRoute(request(query));
    expect((await response.json()).dividends).toEqual(registry.dividends);
  });

  // Seen RED on the seven-read route (2026-10-05): «dividends: 4» — the period's range, the whole
  // collection for all-time, the upcoming query and the whole collection again for the charts.
  it('reads each collection ONCE per request, the period bounds included', async () => {
    await dividendStatsRoute(request(QUERIES.year2025));
    expect(Object.fromEntries(readsByCollection)).toEqual({
      dividends: 1,
      assets: 1,
      'monthly-snapshots': 1,
      assetTransactions: 1,
    });
  });

  it('says where the time went: auth, ONE db stage, compute, total', async () => {
    const response = await dividendStatsRoute(request(QUERIES.all));
    const header = response.headers.get('server-timing') ?? '';
    expect(header.split(', ').map((entry) => entry.split(';')[0])).toEqual(['auth', 'db', 'compute', 'total']);
  });

  it('answers the owner 200 and refuses another account 403, reading nothing', async () => {
    expect((await dividendStatsRoute(request(`userId=${OWNER}`))).status).toBe(200);
    readsByCollection.clear();

    verifyIdTokenMock.mockResolvedValue({ uid: 'someone-else', registered: true });
    const refused = await dividendStatsRoute(request(`userId=${OWNER}`));
    expect(refused.status).toBe(403);
    expect(readsByCollection.size).toBe(0);
  });

  // List and measures were two requests until 2026-10-05, so a failed measure never took the list
  // with it: the tab drew its payments and said the measures were not read. One answer keeps
  // that. Seen RED with the registry branch of the route's `catch` removed (500, no list).
  it('still hands the registry out, with `stats: null`, when a measure input cannot be read', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    failingCollections.add('assetTransactions');

    const response = await dividendStatsRoute(request(QUERIES.all));
    expect(response.status).toBe(200);
    const answer = await response.json();
    expect(answer.stats).toBeNull();
    expect(answer.dividends.map((row: { id: string }) => row.id).sort()).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7']);
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it('answers 500 when the registry itself cannot be read', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    failingCollections.add('dividends');

    expect((await dividendStatsRoute(request(QUERIES.all))).status).toBe(500);
    logged.mockRestore();
  });

  // A bond's rateo is no dividend that grows (2026-12-01). Seen red by: the route's filter dropped.
  it('leaves a bond’s rateo out of the dividend-growth figure', async () => {
    const rows = collections.get('dividends')!;
    collections.set('dividends', [
      ...rows,
      dividend('r1', { assetId: 'a-btp', assetTicker: 'IT0005547408', assetName: 'BTP 2031', dividendType: 'accrued', exDate: ts('2025-06-02T12:00:00Z'), paymentDate: ts('2025-06-02T12:00:00Z'), dividendPerShare: 0.2, quantity: 50, grossAmount: 10, taxAmount: 0, netAmount: 10, isAutoGenerated: true, sourceTradeId: 't-r1' }),
      dividend('r2', { assetId: 'a-btp', assetTicker: 'IT0005547408', assetName: 'BTP 2031', dividendType: 'accrued', exDate: ts('2026-02-02T12:00:00Z'), paymentDate: ts('2026-02-02T12:00:00Z'), dividendPerShare: 0.3, quantity: 50, grossAmount: 15, taxAmount: 0, netAmount: 15, isAutoGenerated: true, sourceTradeId: 't-r2' }),
    ]);

    const answer = await (await dividendStatsRoute(request(QUERIES.all))).json();

    const growthIds = (answer.stats.dividendGrowthData?.byAsset ?? []).map((row: { assetId: string }) => row.assetId);
    expect(growthIds).toContain('a-orni');
    expect(growthIds).not.toContain('a-btp');
  });

  it('answers 401 without a token and 400 on a date it cannot read', async () => {
    expect((await dividendStatsRoute(request(`userId=${OWNER}`, false))).status).toBe(401);
    expect((await dividendStatsRoute(request(`userId=${OWNER}&startDate=not-a-date`))).status).toBe(400);
  });
});

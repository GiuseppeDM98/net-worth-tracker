/**
 * The BTP yield's collection (lib/server/btpYieldService.ts) and its read-only route: the portal's
 * CSV read by column name, an answer that is not the series never written, a shorter history
 * refused, one refresh a day; the route reads the stored document and never the ECB.
 * Invented yields.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { verifyIdTokenMock, docGetMock, docSetMock } = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  docGetMock: vi.fn(),
  docSetMock: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('firebase-admin/firestore', () => {
  class Timestamp {
    constructor(private readonly at: Date) {}
    toDate() {
      return this.at;
    }
  }
  return { Timestamp, FieldValue: { serverTimestamp: () => 'SERVER_TIMESTAMP' } };
});
vi.mock('@/lib/firebase/admin', () => ({
  adminAuth: { verifyIdToken: verifyIdTokenMock },
  adminDb: {
    collection: (collection: string) => ({
      doc: (id: string) => ({
        get: () => docGetMock(`${collection}/${id}`),
        set: (data: unknown) => docSetMock(`${collection}/${id}`, data),
      }),
    }),
  },
}));

import { Timestamp } from 'firebase-admin/firestore';
import { GET } from '@/app/api/benchmarks/btp-yield/route';
import { BTP_YIELD_SERIES_URL, parseBtpYieldCsv, refreshBtpYieldIfStale } from '@/lib/server/btpYieldService';

const HEADER = 'KEY,FREQ,REF_AREA,IR_TYPE,TR_TYPE,MATURITY_CAT,BS_COUNT_SECTOR,CURRENCY_TRANS,IR_BUS_COV,IR_FV_TYPE,TIME_PERIOD,OBS_VALUE';
const row = (period: string, value: string) => `IRS.M.IT.L.L40.CI.0000.EUR.N.Z,M,IT,L,L40,CI,0000,EUR,N,Z,${period},${value}`;
const CSV = [HEADER, row('2026-01', '3'), row('2026-02', '3.5'), row('2026-03', '4')].join('\r\n');
const MONTHS = [
  { year: 2026, month: 1, rate: 3 },
  { year: 2026, month: 2, rate: 3.5 },
  { year: 2026, month: 3, rate: 4 },
];

const NOW = Date.parse('2026-04-10T18:00:00Z');
const HOUR = 60 * 60 * 1000;
const stored = (months: unknown[], ageHours: number) => ({
  exists: true,
  data: () => ({ monthlyRates: months, cachedAt: new (Timestamp as unknown as new (at: Date) => Timestamp)(new Date(NOW - ageHours * HOUR)) }),
});
const fetchMock = vi.fn();
const answer = (body: string, status = 200) => ({ ok: status >= 200 && status < 300, status, text: async () => body });

beforeEach(() => {
  verifyIdTokenMock.mockReset().mockResolvedValue({ uid: 'user-1', registered: true });
  docGetMock.mockReset().mockResolvedValue({ exists: false });
  docSetMock.mockReset().mockResolvedValue(undefined);
  fetchMock.mockReset().mockResolvedValue(answer(CSV));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the portal CSV', () => {
  it('is read by column name, oldest month first', () => {
    expect(parseBtpYieldCsv(CSV)).toEqual(MONTHS);
    // The two columns moved to the front, the rows out of order: the names decide, not the positions.
    const moved = ['TIME_PERIOD,OBS_VALUE,KEY', '2026-02,3.5,x', '2026-01,3,x'].join('\n');
    expect(parseBtpYieldCsv(moved)).toEqual(MONTHS.slice(0, 2));
  });

  it('skips a row without a month or a number', () => {
    const holed = [HEADER, row('2026-01', '3'), row('2026-02', ''), row('2026', '9'), row('2026-03', 'NaN'), row('2026-04', '4')].join('\n');
    expect(parseBtpYieldCsv(holed)).toEqual([{ year: 2026, month: 1, rate: 3 }, { year: 2026, month: 4, rate: 4 }]);
  });

  it('throws on a page that is not the series, and on a series with no month', () => {
    expect(() => parseBtpYieldCsv('<html><body>Service unavailable</body></html>')).toThrow(/not the expected CSV/);
    expect(() => parseBtpYieldCsv(HEADER)).toThrow(/no month/);
  });
});

describe('the refresh', () => {
  it('writes the series when nothing is stored', async () => {
    await expect(refreshBtpYieldIfStale(NOW)).resolves.toBe('refreshed');
    expect(fetchMock.mock.calls[0][0]).toBe(BTP_YIELD_SERIES_URL);
    expect(docSetMock).toHaveBeenCalledWith('ecb-rate-cache/italy-10y', { monthlyRates: MONTHS, cachedAt: 'SERVER_TIMESTAMP' });
  });

  it('does not call the portal inside the day, and calls it after', async () => {
    docGetMock.mockResolvedValue(stored(MONTHS, 19));
    await expect(refreshBtpYieldIfStale(NOW)).resolves.toBe('fresh');
    expect(fetchMock).not.toHaveBeenCalled();

    docGetMock.mockResolvedValue(stored(MONTHS, 21));
    await expect(refreshBtpYieldIfStale(NOW)).resolves.toBe('refreshed');
    expect(docSetMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the stored series when the portal fails, answers a page, or answers a shorter history', async () => {
    docGetMock.mockResolvedValue(stored([...MONTHS, { year: 2026, month: 4, rate: 4 }], 30));

    fetchMock.mockResolvedValue(answer('Service unavailable', 503));
    await expect(refreshBtpYieldIfStale(NOW)).rejects.toThrow(/answered 503/);
    fetchMock.mockResolvedValue(answer('<html>maintenance</html>'));
    await expect(refreshBtpYieldIfStale(NOW)).rejects.toThrow(/not the expected CSV/);
    fetchMock.mockResolvedValue(answer(CSV));
    await expect(refreshBtpYieldIfStale(NOW)).rejects.toThrow(/3 months answered, 4 stored/);

    expect(docSetMock).not.toHaveBeenCalled();
  });

  it('refreshes an empty stored series at once, whatever its age', async () => {
    docGetMock.mockResolvedValue(stored([], 1));
    await expect(refreshBtpYieldIfStale(NOW)).resolves.toBe('refreshed');
  });
});

describe('GET /api/benchmarks/btp-yield', () => {
  const request = (token: string | null = 'valid-token') =>
    new NextRequest('http://localhost/api/benchmarks/btp-yield', { headers: token ? { authorization: `Bearer ${token}` } : {} });

  it('answers 401 without a token, reading nothing', async () => {
    const response = await GET(request(null));
    expect(response.status).toBe(401);
    expect(docGetMock).not.toHaveBeenCalled();
  });

  it('answers the stored series and never calls the portal', async () => {
    docGetMock.mockResolvedValue(stored(MONTHS, 30));
    const response = await GET(request());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ monthlyRates: MONTHS, cachedAt: new Date(NOW - 30 * HOUR).toISOString() });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(docSetMock).not.toHaveBeenCalled();
  });

  it('answers an empty series before the first run of the cron', async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ monthlyRates: [], cachedAt: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

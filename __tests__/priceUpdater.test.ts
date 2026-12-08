/**
 * Tests for lib/helpers/priceUpdater.ts — the daily price update, with the Admin SDK and Yahoo mocked.
 *
 * An empty ticker never reaches Yahoo (2026-11-20): an instrument the Consulente's click creates
 * without a symbol has `autoUpdatePrice: false`, but the guard holds for any source. Mutation that turns
 * it red: drop the `ticker.trim() !== ''` filter where the tickers are collected.
 *
 * The job never changes an instrument's currency (2026-12-07) — the owner's pick, or the one its
 * operations are recorded in: a quote in another currency is a wrong ticker (the same fund's line on
 * another exchange), so it writes no price, marks the instrument and names it. Mutation that turns it
 * red: write `currency` from the quote again. The price it does write carries the MARKET's time (`lastQuoteAt`), not the job's.
 * Invented, round figures.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

type Quote = { ticker: string; price: number | null; currency: string; quotedAt?: string };

const assetDocs: Array<Record<string, unknown>> = [];
const quotes = new Map<string, Quote>();
const updates: Array<{ id: string; payload: Record<string, unknown> }> = [];
const getMultipleQuotes = vi.fn(
  async (tickers: string[]) => new Map(tickers.map((t) => [t, quotes.get(t) ?? { ticker: t, price: 10, currency: 'EUR' }])),
);

vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: () => ({
      where: () => ({
        get: async () => ({
          empty: assetDocs.length === 0,
          docs: assetDocs.map((data) => ({ id: data.id as string, data: () => data })),
        }),
      }),
      doc: (id: string) => ({
        update: vi.fn(async (payload: Record<string, unknown>) => {
          updates.push({ id, payload });
        }),
      }),
    }),
  },
}));
vi.mock('@/lib/services/yahooFinanceService', () => ({
  getMultipleQuotes: (tickers: string[]) => getMultipleQuotes(tickers),
  getQuote: vi.fn(),
  shouldUpdatePrice: () => true,
}));
vi.mock('@/lib/services/borsaItalianaBondScraperService', () => ({ getBondPriceByIsin: vi.fn() }));
vi.mock('@/lib/services/currencyConversionService', () => ({ convertToEur: vi.fn(async (price: number) => price * 0.9) }));

import { updateUserAssetPrices } from '@/lib/helpers/priceUpdater';
import { getBondPriceByIsin } from '@/lib/services/borsaItalianaBondScraperService';
import { getQuote } from '@/lib/services/yahooFinanceService';

const etf = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  userId: 'u1',
  ticker: `${id.toUpperCase()}.MI`,
  type: 'etf',
  assetClass: 'equity',
  currency: 'EUR',
  quantity: 10,
  currentPrice: 20,
  ...overrides,
});
const payloadOf = (id: string) => updates.find((update) => update.id === id)?.payload;

beforeEach(() => {
  assetDocs.length = 0;
  quotes.clear();
  updates.length = 0;
  getMultipleQuotes.mockClear();
});

describe('updateUserAssetPrices — the tickers sent to Yahoo', () => {
  it('never sends an empty ticker', async () => {
    assetDocs.push(
      { id: 'a1', userId: 'u1', ticker: 'ETFA.MI', type: 'etf', assetClass: 'equity', quantity: 1, currentPrice: 1 },
      { id: 'a2', userId: 'u1', ticker: '', type: 'etf', assetClass: 'equity', quantity: 0, currentPrice: 0 },
      { id: 'a3', userId: 'u1', ticker: '  ', type: 'etf', assetClass: 'equity', quantity: 0, currentPrice: 0 },
    );
    await updateUserAssetPrices('u1');
    expect(getMultipleQuotes).toHaveBeenCalledTimes(1);
    expect(getMultipleQuotes.mock.calls[0][0]).toEqual(['ETFA.MI']);
  });
});

describe('updateUserAssetPrices — the currency of an instrument', () => {
  it('writes no price and no currency when a held instrument is quoted in another currency', async () => {
    assetDocs.push(etf('alfa'));
    quotes.set('ALFA.MI', { ticker: 'ALFA.MI', price: 27, currency: 'USD' });

    const result = await updateUserAssetPrices('u1');

    const payload = payloadOf('alfa');
    expect(payload).toBeDefined();
    expect(payload).not.toHaveProperty('currentPrice');
    expect(payload).not.toHaveProperty('currency');
    expect(payload).not.toHaveProperty('currentPriceEur');
    expect(payload).not.toHaveProperty('lastPriceUpdate');
    expect(payload?.quoteCurrencyMismatch).toBe('USD');
    expect(result.updated).toBe(0);
    expect(result.failed).toEqual(['ALFA.MI']);
    expect(result.currencyMismatch).toEqual([{ ticker: 'ALFA.MI', stored: 'EUR', quoted: 'USD' }]);
  });

  it('holds with nothing held too — sold out, or the currency the owner picked before buying', async () => {
    assetDocs.push(etf('beta', { quantity: 0 }));
    quotes.set('BETA.MI', { ticker: 'BETA.MI', price: 27, currency: 'USD' });

    const result = await updateUserAssetPrices('u1');

    expect(payloadOf('beta')).not.toHaveProperty('currency');
    expect(result.currencyMismatch).toEqual([{ ticker: 'BETA.MI', stored: 'EUR', quoted: 'USD' }]);
  });

  it('takes the quote’s currency on a document that has none', async () => {
    assetDocs.push(etf('gamma', { currency: undefined }));
    quotes.set('GAMMA.MI', { ticker: 'GAMMA.MI', price: 27, currency: 'USD' });

    const result = await updateUserAssetPrices('u1');

    expect(payloadOf('gamma')).toMatchObject({ currentPrice: 27, currency: 'USD', currentPriceEur: 24.3 });
    expect(result.updated).toBe(1);
    expect(result.currencyMismatch).toEqual([]);
  });

  it('reads pence as pounds before comparing: a GBP instrument quoted in GBp is no mismatch', async () => {
    assetDocs.push(etf('delta', { ticker: 'DELTA.L', currency: 'GBP' }));
    quotes.set('DELTA.L', { ticker: 'DELTA.L', price: 5000, currency: 'GBp' });

    const result = await updateUserAssetPrices('u1');

    expect(payloadOf('delta')).toMatchObject({ currentPrice: 50, currency: 'GBP' });
    expect(result.currencyMismatch).toEqual([]);
  });

  it('writes the price in the same currency, and lifts an earlier mark', async () => {
    assetDocs.push(etf('alfa', { quoteCurrencyMismatch: 'USD' }));
    quotes.set('ALFA.MI', { ticker: 'ALFA.MI', price: 21, currency: 'EUR', quotedAt: '2026-12-04T16:35:00.000Z' });

    const result = await updateUserAssetPrices('u1');

    const payload = payloadOf('alfa');
    expect(payload).toMatchObject({ currentPrice: 21, currency: 'EUR' });
    // A Firestore delete sentinel, not a value.
    expect(payload).toHaveProperty('quoteCurrencyMismatch');
    expect(typeof payload?.quoteCurrencyMismatch).toBe('object');
    expect(result.updated).toBe(1);
  });
});

/**
 * A bond's quote is a % of par: it has no currency to differ from the instrument's (review of
 * 2026-12-07). The form marked a bond in dollars priced on Borsa Italiana («quota in EUR») and this
 * branch, which writes its price every night, never removed the mark — a warning for ever.
 */
describe('updateUserAssetPrices — a bond priced on Borsa Italiana', () => {
  const bond = (overrides: Record<string, unknown> = {}) => ({
    id: 'bond', userId: 'u1', ticker: 'BOND-X', isin: 'XS0000000001', type: 'bond', assetClass: 'bonds', currency: 'USD',
    quantity: 1000, currentPrice: 0.98, quoteCurrencyMismatch: 'EUR', ...overrides,
  });

  it('removes a currency mark with the price it writes', async () => {
    vi.mocked(getBondPriceByIsin).mockResolvedValueOnce({ price: 101.5, priceType: 'last', currency: 'EUR' } as never);
    assetDocs.push(bond());

    await updateUserAssetPrices('u1');

    const payload = payloadOf('bond');
    expect(payload?.currentPrice).toBeCloseTo(1.015, 6);
    expect(payload).toHaveProperty('quoteCurrencyMismatch');
    expect(typeof payload?.quoteCurrencyMismatch).toBe('object');
    expect(payload).not.toHaveProperty('currency');
  });

  it('and with the price of the Yahoo fallback', async () => {
    vi.mocked(getBondPriceByIsin).mockResolvedValueOnce({ price: null } as never);
    vi.mocked(getQuote).mockResolvedValueOnce({ ticker: 'BOND-X', price: 99, currency: 'EUR', quotedAt: '2026-10-01T15:35:00.000Z' } as never);
    assetDocs.push(bond());

    await updateUserAssetPrices('u1');

    const payload = payloadOf('bond');
    expect(payload?.currentPrice).toBeCloseTo(0.99, 6);
    expect(typeof payload?.quoteCurrencyMismatch).toBe('object');
  });
});

describe('updateUserAssetPrices — the time of the quote', () => {
  it('stores the market’s time beside the price, not the job’s', async () => {
    assetDocs.push(etf('alfa'));
    quotes.set('ALFA.MI', { ticker: 'ALFA.MI', price: 21, currency: 'EUR', quotedAt: '2026-10-01T15:35:00.000Z' });

    await updateUserAssetPrices('u1');

    expect(payloadOf('alfa')?.lastQuoteAt).toEqual(new Date('2026-10-01T15:35:00.000Z'));
  });

  it('stores no time when the source gives none', async () => {
    assetDocs.push(etf('alfa', { lastQuoteAt: new Date('2026-10-01T15:35:00.000Z') }));
    quotes.set('ALFA.MI', { ticker: 'ALFA.MI', price: 21, currency: 'EUR' });

    await updateUserAssetPrices('u1');

    const payload = payloadOf('alfa');
    expect(payload?.lastQuoteAt).not.toBeInstanceOf(Date);
    expect(typeof payload?.lastQuoteAt).toBe('object');
  });
});

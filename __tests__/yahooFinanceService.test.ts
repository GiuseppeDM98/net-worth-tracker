/**
 * Tests for lib/services/yahooFinanceService.ts › getQuote, with `yahoo-finance2` mocked.
 *
 * A quote carries the time of its last trade (2026-11-20): a symbol that stopped updating must be
 * told from a live one before the Consulente's click creates an instrument with its price. Mutation
 * that turns it red: drop `quotedAt` from the result.
 */
import { describe, it, expect, vi } from 'vitest';

const quote = vi.fn();
vi.mock('yahoo-finance2', () => ({
  default: class {
    quote = (ticker: string) => quote(ticker);
  },
}));

import { getQuote } from '@/lib/services/yahooFinanceService';

describe('getQuote', () => {
  it('returns quotedAt from regularMarketTime', async () => {
    quote.mockResolvedValueOnce({ regularMarketPrice: 50, currency: 'EUR', regularMarketTime: new Date('2026-11-18T16:30:00Z') });
    expect(await getQuote('ETFA.MI')).toEqual({ ticker: 'ETFA.MI', price: 50, currency: 'EUR', quotedAt: '2026-11-18T16:30:00.000Z' });
  });

  // 2026-11-23: what the Consulente's click creates an instrument as. Mutation that turned it red: the fields dropped.
  it('returns the type and the name, the long one first, and neither when Yahoo gives none', async () => {
    quote.mockResolvedValueOnce({ regularMarketPrice: 20, currency: 'USD', quoteType: 'EQUITY', longName: 'Beta Incorporated', shortName: 'Beta' });
    expect(await getQuote('BETA')).toEqual({ ticker: 'BETA', price: 20, currency: 'USD', quoteType: 'EQUITY', name: 'Beta Incorporated' });
    quote.mockResolvedValueOnce({ regularMarketPrice: 20, currency: 'USD', quoteType: 'ETF', longName: ' ', shortName: 'Beta' });
    expect(await getQuote('BETA')).toMatchObject({ quoteType: 'ETF', name: 'Beta' });
    quote.mockResolvedValueOnce({ regularMarketPrice: 20, currency: 'USD' });
    expect(Object.keys(await getQuote('BETA'))).toEqual(['ticker', 'price', 'currency']);
  });

  it('leaves it out when Yahoo gives no time', async () => {
    quote.mockResolvedValueOnce({ regularMarketPrice: 50, currency: 'EUR' });
    expect(await getQuote('ETFA.MI')).not.toHaveProperty('quotedAt');
  });
});

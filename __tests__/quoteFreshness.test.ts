/**
 * Tests for lib/utils/quoteFreshness.ts — the one warning a quoted instrument's row carries on
 * Patrimonio (2026-12-07): a price standing still, or a quote in another currency than the
 * instrument's operations. Invented, round figures; every instant at noon.
 */
import { describe, expect, it } from 'vitest';

import { describePriceUpdateResult, describeQuoteWarning } from '@/lib/utils/patrimonioNarrative';
import { STALE_QUOTE_DAYS, quoteCurrencyDiffers, resolveQuoteStamp, resolveQuoteWarning } from '@/lib/utils/quoteFreshness';
import type { Asset } from '@/types/assets';

const NOW = new Date('2026-12-07T12:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

const etf = (overrides: Partial<Asset> = {}) =>
  ({ type: 'etf', assetClass: 'equity', currency: 'EUR', quantity: 10, currentPrice: 20, ...overrides }) as Asset;

describe('quoteCurrencyDiffers', () => {
  it('compares without case or spaces, and never on a missing side', () => {
    expect(quoteCurrencyDiffers('EUR', 'USD')).toBe(true);
    expect(quoteCurrencyDiffers('eur', ' EUR ')).toBe(false);
    expect(quoteCurrencyDiffers(undefined, 'USD')).toBe(false);
    expect(quoteCurrencyDiffers('EUR', '')).toBe(false);
  });
});

describe('resolveQuoteWarning', () => {
  it('says nothing of a fresh quote', () => {
    expect(resolveQuoteWarning(etf({ lastQuoteAt: daysAgo(1) }), NOW)).toBeNull();
    expect(resolveQuoteWarning(etf({ lastQuoteAt: daysAgo(STALE_QUOTE_DAYS) }), NOW)).toBeNull();
  });

  it('does not fire on a closed market: the Thursday before Easter, read on the Tuesday evening after', () => {
    // Borsa Italiana is closed on Good Friday and on Easter Monday (28 March 2027 is Easter): Thursday's
    // close is the last quote there is until Tuesday's, and the daily job writes that one in the evening —
    // five days and some hours later. Five days fired here on a market that had simply been closed.
    const thursdayClose = new Date('2027-03-25T16:35:00.000Z');
    const tuesdayEvening = new Date('2027-03-30T20:00:00.000Z');
    expect(resolveQuoteWarning(etf({ lastQuoteAt: thursdayClose }), tuesdayEvening)).toBeNull();
    // And one missed run of the job on top of it is still no news.
    expect(resolveQuoteWarning(etf({ lastQuoteAt: thursdayClose }), new Date('2027-03-31T20:00:00.000Z'))).toBeNull();
    expect(resolveQuoteWarning(etf({ lastQuoteAt: thursdayClose }), new Date('2027-04-02T20:00:00.000Z'))).toEqual({ kind: 'stale', since: thursdayClose });
  });

  it('names the day a price has been standing still since', () => {
    const since = daysAgo(67);
    expect(resolveQuoteWarning(etf({ lastQuoteAt: since }), NOW)).toEqual({ kind: 'stale', since });
  });

  it('reads the time in every shape it is stored or restored in', () => {
    const since = daysAgo(30);
    expect(resolveQuoteWarning(etf({ lastQuoteAt: since.toISOString() as unknown as Date }), NOW)).toEqual({ kind: 'stale', since });
    expect(resolveQuoteWarning(etf({ lastQuoteAt: { toDate: () => since } as unknown as Date }), NOW)).toEqual({ kind: 'stale', since });
    expect(resolveQuoteWarning(etf({ lastQuoteAt: 'non una data' as unknown as Date }), NOW)).toBeNull();
  });

  it('says nothing without a quote time: an instrument priced before the field existed', () => {
    expect(resolveQuoteWarning(etf(), NOW)).toBeNull();
  });

  it('exempts a value typed by hand and an instrument no longer held', () => {
    const old = daysAgo(200);
    expect(resolveQuoteWarning(etf({ lastQuoteAt: old, autoUpdatePrice: false }), NOW)).toBeNull();
    expect(resolveQuoteWarning(etf({ lastQuoteAt: old, type: 'realestate' }), NOW)).toBeNull();
    expect(resolveQuoteWarning(etf({ lastQuoteAt: old, type: 'pensionFund' }), NOW)).toBeNull();
    expect(resolveQuoteWarning(etf({ lastQuoteAt: old, subCategory: 'Private Equity' }), NOW)).toBeNull();
    expect(resolveQuoteWarning(etf({ lastQuoteAt: old, quantity: 0 }), NOW)).toBeNull();
  });

  it('puts the currency first: it is why the price stands still', () => {
    expect(resolveQuoteWarning(etf({ quoteCurrencyMismatch: 'USD', lastQuoteAt: daysAgo(40) }), NOW)).toEqual({
      kind: 'currency',
      stored: 'EUR',
      quoted: 'USD',
    });
  });

  it('drops a mark the instrument’s currency has caught up with', () => {
    expect(resolveQuoteWarning(etf({ currency: 'USD', quoteCurrencyMismatch: 'USD', lastQuoteAt: daysAgo(1) }), NOW)).toBeNull();
  });
});

describe('describeQuoteWarning — the row says it', () => {
  it('dates a price standing still, the year only when it is not the current one', () => {
    expect(describeQuoteWarning({ kind: 'stale', since: new Date('2026-10-01T10:00:00.000Z') }, NOW)).toBe('prezzo fermo dal 01/10');
    expect(describeQuoteWarning({ kind: 'stale', since: new Date('2025-11-03T11:00:00.000Z') }, NOW)).toBe('prezzo fermo dal 03/11/2025');
  });

  it('names the two currencies', () => {
    expect(describeQuoteWarning({ kind: 'currency', stored: 'EUR', quoted: 'USD' }, NOW)).toBe(
      'prezzo fermo: il ticker quota in USD, le operazioni sono in EUR',
    );
  });
});

/**
 * The instrument's form fetches a quote at «Salva» too (review of 2026-12-07): the warning of its row
 * reads two fields only the daily job wrote, so a ticker corrected in the form went on saying «quota in
 * USD» until the night's run.
 */
describe('resolveQuoteStamp — what a save in the form knows of the quote it fetched', () => {
  const readAt = new Date('2026-12-07T12:00:00.000Z');

  it('takes the quote with the market’s time', () => {
    expect(resolveQuoteStamp({ price: 50, quotedAt: '2026-12-04T16:35:00.000Z' })).toEqual({ kind: 'taken', quotedAt: new Date('2026-12-04T16:35:00.000Z') });
  });

  it('takes the read’s time where the source gives none and the caller says so, else no time at all', () => {
    expect(resolveQuoteStamp({ price: 101.5, readAt })).toEqual({ kind: 'taken', quotedAt: readAt });
    expect(resolveQuoteStamp({ price: 50 })).toEqual({ kind: 'taken', quotedAt: null });
    expect(resolveQuoteStamp({ price: 50, quotedAt: 'non una data' })).toEqual({ kind: 'taken', quotedAt: null });
  });

  it('marks a quote refused for its currency, whatever its price', () => {
    expect(resolveQuoteStamp({ price: 50, refusedCurrency: ' usd ', quotedAt: '2026-12-04T16:35:00.000Z' })).toEqual({ kind: 'refused', quoted: 'USD' });
  });

  it('knows nothing when no quote came: the two fields stay as they are', () => {
    expect(resolveQuoteStamp({ price: 0 })).toBeNull();
  });
});

describe('describePriceUpdateResult — the toast of «Aggiorna prezzi»', () => {
  it('names a ticker once, and never an empty one', () => {
    // Two lots of one ticker fail together; an instrument with no ticker has no name to print.
    expect(describePriceUpdateResult({ updated: 3, failed: ['ALFA.MI', 'ALFA.MI', '', '  '] })).toBe(
      'Aggiornati 3 prezzi. Senza prezzo nuovo: ALFA.MI e 2 strumenti senza ticker.'
    );
    expect(describePriceUpdateResult({ updated: 3, failed: [''] })).toBe('Aggiornati 3 prezzi. Senza prezzo nuovo: 1 strumento senza ticker.');
    expect(describePriceUpdateResult({ updated: 0, failed: ['A', 'A', 'B', 'C', 'D', 'E'] })).toBe('Nessun prezzo aggiornato. Senza prezzo nuovo: A, B, C, D e altri 1.');
  });

  it('counts the prices, in the singular too', () => {
    expect(describePriceUpdateResult({ updated: 12, failed: [] })).toBe('Aggiornati 12 prezzi.');
    expect(describePriceUpdateResult({ updated: 1, failed: [] })).toBe('Aggiornato 1 prezzo.');
  });

  it('names the tickers left without a price', () => {
    expect(describePriceUpdateResult({ updated: 12, failed: ['ALFA.MI', 'BETA.MI'] })).toBe('Aggiornati 12 prezzi. Senza prezzo nuovo: ALFA.MI, BETA.MI.');
  });

  it('says why, for a quote in another currency', () => {
    expect(
      describePriceUpdateResult({
        updated: 12,
        failed: ['ALFA.MI', 'BETA.MI'],
        currencyMismatch: [{ ticker: 'BETA.MI', stored: 'EUR', quoted: 'USD' }],
      }),
    ).toBe('Aggiornati 12 prezzi. Senza prezzo nuovo: ALFA.MI, BETA.MI (quota in USD, le operazioni sono in EUR).');
  });

  it('keeps a long list short', () => {
    expect(describePriceUpdateResult({ updated: 0, failed: ['A', 'B', 'C', 'D', 'E', 'F'] })).toBe('Nessun prezzo aggiornato. Senza prezzo nuovo: A, B, C, D e altri 2.');
  });
});

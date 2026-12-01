/**
 * The ```trade-proposal protocol's pure layer: the schema and the proposal read against the
 * instruments, the accounts, the ledger and the ticker's quote.
 *
 * Every figure and name is invented. The trade's date is the noon of its day in the process zone,
 * so it is that Italian day in Europe/Rome, the machine's zone and UTC alike.
 */
import { describe, expect, it } from 'vitest';
import {
  LEDGER_TYPE_CLASS,
  TRADE_PROBLEM,
  parseTradeProposal,
  resolveTradeProposal,
  tradeProposalSchema,
  type TickerQuote,
  type TradeProposal,
  type TradeProposalRefs,
} from '@/lib/utils/tradeProposal';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import { nativeTotal } from '@/lib/utils/tradeFx';
import type { Asset } from '@/types/assets';

const TODAY = '2026-11-20';

function instrument(id: string, name: string, overrides: Partial<Asset> = {}): Asset {
  return {
    id, userId: 'u1', name, ticker: name.toUpperCase(), type: 'stock', assetClass: 'equity',
    quantity: 10, currentPrice: 50, currency: 'EUR', ...overrides,
  } as Asset;
}

function cash(id: string, name: string, currency = 'EUR'): Asset {
  return { id, userId: 'u1', name, ticker: '', type: 'cash', assetClass: 'cash', quantity: 1000, currentPrice: 1, currency } as Asset;
}

const ALFA = instrument('a-alfa', 'Azione Alfa', { ticker: 'ALFA' });
const GAMMA = instrument('a-gamma', 'Azione Gamma', { ticker: 'GAMMA', currency: 'USD', quantity: 5 });
const BETA = instrument('a-beta', 'ETF Beta', { ticker: 'BETA.MI', displayTicker: 'BETA', type: 'etf', isin: 'IE00B4L5Y983' });
const BTP = instrument('a-btp', 'BTP Prova 2032', { ticker: 'IT0005000001', type: 'bond', assetClass: 'bonds', quantity: 5000 });

function refs(overrides: Partial<TradeProposalRefs> = {}): TradeProposalRefs {
  return {
    instruments: [ALFA, GAMMA, BETA, BTP],
    cashAssets: [cash('acc-main', 'Conto principale'), cash('acc-usd', 'Conto dollari', 'USD')],
    ledgerReady: true,
    ...overrides,
  };
}

function buy(overrides: Partial<TradeProposal> = {}): TradeProposal {
  return { kind: 'buy', assetId: 'a-alfa', dateIso: '2026-11-18', quantity: 10, pricePerUnit: 50, reason: 'Azione Alfa nel blocco', ...overrides };
}

const NEW_SHARE = { type: 'stock' as const, ticker: 'delta', name: 'Azione Delta', currency: 'EUR' };
const FOUND_EUR: TickerQuote = { status: 'found', price: 40, currency: 'EUR' };

describe('S1 — the schema and a buy on a held instrument', () => {
  it('resolves a buy to a trade at noon of its day, with the account and the fee as `fees`', () => {
    const resolved = resolveTradeProposal(buy({ fees: 2, accountId: 'acc-main' }), refs(), null, TODAY);
    expect(resolved.problems).toEqual([]);
    expect(resolved.route).toBe('card');
    expect(resolved.trade).toMatchObject({ assetId: 'a-alfa', type: 'buy', quantity: 10, pricePerUnit: 50, fees: 2, linkedCashAssetId: 'acc-main' });
    expect(resolved.trade!.date.getHours()).toBe(12);
    expect(getItalyDateIso(resolved.trade!.date)).toBe('2026-11-18');
    expect(resolved.nativeTotal).toBe(502);
  });

  it('parses `fees: 0` and writes no fee', () => {
    const parsed = tradeProposalSchema.parse(buy({ fees: 0 }));
    const resolved = resolveTradeProposal(parsed, refs(), null, TODAY);
    expect(resolved.trade).not.toHaveProperty('fees');
    expect(resolved.trade).not.toHaveProperty('feesNative');
  });

  it('refuses both and neither of assetId and newInstrument, and a sale of a new instrument', () => {
    expect(tradeProposalSchema.safeParse(buy({ newInstrument: NEW_SHARE })).success).toBe(false);
    expect(tradeProposalSchema.safeParse(buy({ assetId: undefined })).success).toBe(false);
    expect(tradeProposalSchema.safeParse(buy({ kind: 'sell', assetId: undefined, newInstrument: NEW_SHARE })).success).toBe(false);
  });

  it('drops a malformed ISIN and keeps the proposal; accepts any three-letter currency', () => {
    const raw = JSON.stringify(buy({ assetId: undefined, newInstrument: { ...NEW_SHARE, isin: 'NOT-AN-ISIN', currency: 'XYZ' } }));
    const parsed = parseTradeProposal(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.newInstrument!.isin).toBeUndefined();
    expect(parsed!.newInstrument!.currency).toBe('XYZ');
  });

  it('returns null on JSON that does not parse', () => {
    expect(parseTradeProposal('{ "kind": "buy", quantity: 1,5 }')).toBeNull();
  });
});

describe('S2 — a new instrument and its twin', () => {
  const p = buy({ assetId: undefined, newInstrument: NEW_SHARE });

  it('creates a new share empty, class equity, at the quote', () => {
    const resolved = resolveTradeProposal(p, refs(), FOUND_EUR, TODAY);
    expect(resolved.problems).toEqual([]);
    expect(resolved.create).toMatchObject({
      ticker: 'DELTA', name: 'Azione Delta', type: 'stock', assetClass: 'equity', currency: 'EUR',
      quantity: 0, currentPrice: 40, createdEmpty: true, isLiquid: true, autoUpdatePrice: true,
    });
    expect(resolved.trade!.assetId).toBe('');
    expect(LEDGER_TYPE_CLASS.etf).toBe('equity');
  });

  it('waits while the quote loads: pending, no create, no problem', () => {
    for (const quote of [null, { status: 'loading' } as TickerQuote]) {
      const resolved = resolveTradeProposal(p, refs(), quote, TODAY);
      expect(resolved.pending).toBe(true);
      expect(resolved.create).toBeNull();
      expect(resolved.problems).toEqual([]);
    }
  });

  it('refuses a ticker with no quote', () => {
    const resolved = resolveTradeProposal(p, refs(), { status: 'missing' }, TODAY);
    expect(resolved.problems).toEqual([TRADE_PROBLEM.tickerMissing]);
    expect(resolved.create).toBeNull();
  });

  it.each([
    ['the ticker', { ...NEW_SHARE, ticker: 'beta.mi' }],
    ['the display ticker', { ...NEW_SHARE, ticker: 'BETA' }],
    ['the ISIN', { ...NEW_SHARE, ticker: 'OTHER', isin: 'IE00B4L5Y983' }],
  ])('takes the held instrument named by %s', (_label, newInstrument) => {
    const resolved = resolveTradeProposal(buy({ assetId: undefined, newInstrument }), refs(), FOUND_EUR, TODAY);
    expect(resolved.asset?.id).toBe('a-beta');
    expect(resolved.create).toBeNull();
    expect(resolved.createdHere).toBe(false);
    expect(resolved.dropped).toContain(TRADE_PROBLEM.duplicate('ETF Beta'));
    expect(resolved.trade!.assetId).toBe('a-beta');
  });

  it('reads the twin this card created as its own: no duplicate note', () => {
    const resolved = resolveTradeProposal(buy({ assetId: undefined, newInstrument: { ...NEW_SHARE, ticker: 'BETA.MI' } }), refs(), FOUND_EUR, TODAY, {
      correctedPrice: null,
      createdAssetId: 'a-beta',
    });
    expect(resolved.createdHere).toBe(true);
    expect(resolved.dropped).toEqual([]);
  });
});

describe('S3 — a foreign instrument', () => {
  it('puts the fee in `feesNative` and the statement total on the trade, never `fees`', () => {
    const resolved = resolveTradeProposal(buy({ assetId: 'a-gamma', pricePerUnit: 180, fees: 3, settledTotalEur: 1700 }), refs(), null, TODAY);
    expect(resolved.currency).toBe('USD');
    expect(resolved.trade).toMatchObject({ feesNative: 3, settledTotalEur: 1700 });
    expect(resolved.trade).not.toHaveProperty('fees');
    expect(resolved.nativeTotal).toBe(nativeTotal({ type: 'buy', quantity: 10, pricePerUnit: 180, feesNative: 3 }));
  });

  it('drops a euro total on a euro instrument, with its note', () => {
    const resolved = resolveTradeProposal(buy({ settledTotalEur: 500 }), refs(), null, TODAY);
    expect(resolved.dropped).toEqual([TRADE_PROBLEM.totalOnEuro]);
    expect(resolved.trade).not.toHaveProperty('settledTotalEur');
    expect(resolved.problems).toEqual([]);
  });
});

describe('S4 — the problems', () => {
  it('refuses a sale beyond the holding', () => {
    const resolved = resolveTradeProposal(buy({ kind: 'sell', quantity: 11 }), refs(), null, TODAY);
    expect(resolved.problems).toEqual([TRADE_PROBLEM.oversell(10)]);
    expect(resolveTradeProposal(buy({ kind: 'sell', quantity: 10 }), refs(), null, TODAY).problems).toEqual([]);
  });

  it('refuses a future day, never today', () => {
    expect(resolveTradeProposal(buy({ dateIso: '2026-11-21' }), refs(), null, TODAY).problems).toEqual([TRADE_PROBLEM.futureDate]);
    expect(resolveTradeProposal(buy({ dateIso: TODAY }), refs(), null, TODAY).problems).toEqual([]);
  });

  it('refuses an unknown account and a foreign one', () => {
    expect(resolveTradeProposal(buy({ accountId: 'acc-gone' }), refs(), null, TODAY).problems).toEqual([TRADE_PROBLEM.unknownAccount]);
    expect(resolveTradeProposal(buy({ accountId: 'acc-usd' }), refs(), null, TODAY).problems).toEqual([TRADE_PROBLEM.foreignAccount]);
  });

  it('refuses with the ledger off, waits with its meta unread', () => {
    expect(resolveTradeProposal(buy(), refs({ ledgerReady: false }), null, TODAY).problems).toEqual([TRADE_PROBLEM.ledgerOff]);
    const waiting = resolveTradeProposal(buy(), refs({ ledgerReady: null }), null, TODAY);
    expect(waiting.pending).toBe(true);
    expect(waiting.problems).toEqual([]);
  });

  it('refuses a sale whose fee exceeds its gross', () => {
    const resolved = resolveTradeProposal(buy({ kind: 'sell', quantity: 1, pricePerUnit: 5, fees: 6 }), refs(), null, TODAY);
    expect(resolved.problems).toEqual([TRADE_PROBLEM.feeOverTotal]);
  });

  it('sends a bond to the form: no trade, no total, no oversell', () => {
    const resolved = resolveTradeProposal(buy({ kind: 'sell', assetId: 'a-btp', quantity: 9000, pricePerUnit: 99.5 }), refs(), null, TODAY);
    expect(resolved.route).toBe('form');
    expect(resolved.trade).toBeNull();
    expect(resolved.nativeTotal).toBeNull();
    expect(resolved.problems).toEqual([]);
  });

  it('refuses an instrument that is gone', () => {
    expect(resolveTradeProposal(buy({ assetId: 'a-gone' }), refs(), null, TODAY).problems).toEqual([TRADE_PROBLEM.unknownInstrument]);
  });
});

describe('S5 — the currency the price was said in', () => {
  it('stops a euro price on a USD instrument until a price is typed', () => {
    const said = resolveTradeProposal(buy({ assetId: 'a-gamma', pricePerUnit: 180, priceCurrency: 'EUR' }), refs(), null, TODAY);
    expect(said.needsPrice).toBe(true);
    expect(said.problems).toEqual([TRADE_PROBLEM.currencyMismatch('USD', 'EUR')]);

    const corrected = resolveTradeProposal(buy({ assetId: 'a-gamma', pricePerUnit: 180, priceCurrency: 'EUR' }), refs(), null, TODAY, {
      correctedPrice: 195,
      createdAssetId: null,
    });
    expect(corrected.problems).toEqual([]);
    expect(corrected.needsPrice).toBe(true);
    expect(corrected.trade!.pricePerUnit).toBe(195);
  });

  it('stops a new instrument guessed in euro that quotes in dollars', () => {
    const resolved = resolveTradeProposal(buy({ assetId: undefined, newInstrument: NEW_SHARE }), refs(), { status: 'found', price: 200, currency: 'USD' }, TODAY);
    expect(resolved.currency).toBe('USD');
    expect(resolved.problems).toEqual([TRADE_PROBLEM.currencyMismatch('USD', 'EUR')]);
  });

  it('reads a quote in pence as pounds', () => {
    const resolved = resolveTradeProposal(
      buy({ assetId: undefined, newInstrument: { ...NEW_SHARE, currency: 'GBP' }, pricePerUnit: 48.74 }),
      refs(),
      { status: 'found', price: 4874, currency: 'GBp' },
      TODAY,
    );
    expect(resolved.problems).toEqual([]);
    expect(resolved.create).toMatchObject({ currency: 'GBP', currentPrice: 48.74 });
  });

  it('divides a price said in pence by 100 on a pound instrument', () => {
    const omega = instrument('a-omega', 'Azione Omega', { currency: 'GBP' });
    const resolved = resolveTradeProposal(buy({ assetId: 'a-omega', pricePerUnit: 4874, priceCurrency: 'GBp' }), refs({ instruments: [omega] }), null, TODAY);
    expect(resolved.problems).toEqual([]);
    expect(resolved.needsPrice).toBe(false);
    expect(resolved.trade!.pricePerUnit).toBe(48.74);
  });

  it('refuses a new instrument quoted outside the listed currencies', () => {
    const resolved = resolveTradeProposal(buy({ assetId: undefined, newInstrument: { ...NEW_SHARE, currency: 'KRW' } }), refs(), { status: 'found', price: 70000, currency: 'KRW' }, TODAY);
    expect(resolved.problems).toEqual([TRADE_PROBLEM.unlistedCurrency('KRW')]);
    expect(resolved.create).toBeNull();
  });

  it('asks no price when the currency is refused, even said in another one (collaudo 2026-12-01)', () => {
    const resolved = resolveTradeProposal(
      buy({ assetId: undefined, newInstrument: { ...NEW_SHARE, currency: 'EUR' }, priceCurrency: 'EUR' }),
      refs(), { status: 'found', price: 300, currency: 'ZAR' }, TODAY,
    );
    expect(resolved.problems).toEqual([TRADE_PROBLEM.unlistedCurrency('ZAR')]);
    expect(resolved.needsPrice).toBe(false);
  });
});

/**
 * A bond's final premium is owed on the units bought at issue and never sold (lib/utils/bondPremium.ts,
 * 2026-11-23). «BTP Prova 2032»: rate 1 %, nominal 1, 1.000 units — invented round figures. Every block was
 * seen red on 2026-12-04 with the mutation its comment names.
 */
import { describe, expect, it } from 'vitest';
import {
  describePremiumOutcome,
  describePremiumReminder,
  describePremiumWarning,
  nextPremiumQuantity,
  outstandingPremiumOf,
  PREMIUM_CHECK_REMINDER,
  premiumDetailsOf,
  premiumEntitledQuantity,
  premiumLostBySale,
  premiumPerUnit,
  settlesBeforeMaturity,
  type PremiumFields,
} from '@/lib/utils/bondPremium';

// A Monday, at noon: the day is the same in every zone.
const MATURITY = new Date('2032-03-15T12:00:00Z');
const details = (over: Partial<PremiumFields> = {}): PremiumFields => ({ finalPremiumRate: 1, maturityDate: MATURITY, ...over });
const bond = (over: Partial<PremiumFields> = {}) => ({ type: 'bond', bondDetails: details(over) });
const fenicottero = (over: Partial<PremiumFields> = {}) => ({ type: 'etf', bondDetails: details(over) });
/** it-IT puts U+00A0 before «€». */
const plain = (text: string | null) => text?.replace(/ /g, ' ') ?? null;
const TODAY = '2026-12-04';

// Seen red without the `Math.min`, and without the type test.
describe('premiumEntitledQuantity and premiumDetailsOf', () => {
  it('counts nothing without a rate and everything held without a count', () => {
    expect(premiumEntitledQuantity(1000, details({ finalPremiumRate: undefined }))).toBe(0);
    expect(premiumEntitledQuantity(1000, undefined)).toBe(0);
    expect(premiumEntitledQuantity(1000, details())).toBe(1000);
  });

  it('caps the stored count by what is held', () => {
    expect(premiumEntitledQuantity(1000, details({ finalPremiumQuantity: 600 }))).toBe(600);
    expect(premiumEntitledQuantity(400, details({ finalPremiumQuantity: 600 }))).toBe(400);
  });

  it('reads the details of a bond only: they survive a change of type', () => {
    expect(premiumDetailsOf(bond())).toEqual(details());
    expect(premiumDetailsOf(fenicottero())).toBeNull();
    expect(premiumDetailsOf({ type: 'bond' })).toBeNull();
  });
});

// Seen red with the nominal defaulting to 1.000.
describe('premiumPerUnit', () => {
  it('is the rate on one unit, whose nominal is 1 when none is stored', () => {
    expect(premiumPerUnit(details())).toBe(0.01);
    expect(premiumPerUnit(details({ nominalValue: 1000 }))).toBe(10);
  });
});

// Seen red without the `isNewTrade` guard.
describe('nextPremiumQuantity with no stored count', () => {
  const next = (quantityBefore: number, quantityAfter: number, isNewTrade = true) =>
    nextPremiumQuantity({ details: details(), quantityBefore, quantityAfter, isNewTrade, tradeDayIso: TODAY });

  it('stores what was held before a created trade, capped by what is held after it', () => {
    expect(next(1000, 1500)).toBe(1000);
    expect(next(1000, 600)).toBe(600);
  });

  it('stores nothing when the position opens, nor on an edit', () => {
    expect(next(0, 1000)).toBeUndefined();
    expect(next(1000, 1500, false)).toBeUndefined();
  });
});

// Seen red returning `after` when it is larger than the stored count.
describe('nextPremiumQuantity with 600 stored', () => {
  const next = (quantityAfter: number) =>
    nextPremiumQuantity({
      details: details({ finalPremiumQuantity: 600 }),
      quantityBefore: 1000,
      quantityAfter,
      isNewTrade: true,
      tradeDayIso: TODAY,
    });

  it('lowers it to what is left and never raises it', () => {
    expect(next(400)).toBe(400);
    expect(next(900)).toBeUndefined();
    expect(next(600)).toBeUndefined();
  });

  it('ignores floating noise', () => {
    expect(next(599.9999999999)).toBeUndefined();
  });
});

// Seen red comparing the trade's day instead of its value date.
describe('the redemption leaves the count alone', () => {
  const soldOut = (tradeDayIso: string) =>
    nextPremiumQuantity({
      details: details({ finalPremiumQuantity: 600 }),
      quantityBefore: 1000,
      quantityAfter: 0,
      isNewTrade: true,
      tradeDayIso,
    });

  it('counts a trade by its value date', () => {
    expect(soldOut('2032-03-15')).toBeUndefined();
    // Thursday: its value date is Monday the 15th, the maturity.
    expect(soldOut('2032-03-11')).toBeUndefined();
    expect(soldOut('2032-03-10')).toBe(0);
  });

  it('treats a bond without a maturity as never redeemed', () => {
    expect(settlesBeforeMaturity({ ...details(), maturityDate: undefined } as unknown as PremiumFields, '2040-01-02')).toBe(true);
  });
});

// Seen red with the two figures swapped, and without the `op` test.
describe('the toasts', () => {
  it('names the units left and the units lost', () => {
    expect(describePremiumOutcome({ entitled: 600, lost: 400 })).toBe(
      "Premio finale: ora spetta su 600 unità (400 in meno). Se non è così, correggi «Unità con diritto al premio» nella scheda dell'obbligazione."
    );
    expect(describePremiumOutcome(undefined)).toBeNull();
  });

  it('reminds after an edit or a delete of a purchase on a bond that stores its count', () => {
    const stored = bond({ finalPremiumQuantity: 600 });
    expect(describePremiumReminder({ op: 'update', wasOrIsTrade: true, asset: stored })).toBe(PREMIUM_CHECK_REMINDER);
    expect(describePremiumReminder({ op: 'delete', wasOrIsTrade: true, asset: stored })).toBe(PREMIUM_CHECK_REMINDER);
  });

  it('stays silent on a create, an adjustment, a bond with no stored count and an ETF', () => {
    const stored = bond({ finalPremiumQuantity: 600 });
    expect(describePremiumReminder({ op: 'create', wasOrIsTrade: true, asset: stored })).toBeNull();
    expect(describePremiumReminder({ op: 'update', wasOrIsTrade: false, asset: stored })).toBeNull();
    expect(describePremiumReminder({ op: 'delete', wasOrIsTrade: true, asset: bond() })).toBeNull();
    expect(describePremiumReminder({ op: 'delete', wasOrIsTrade: true, asset: fenicottero({ finalPremiumQuantity: 600 }) })).toBeNull();
  });
});

// Seen red with the maturity day still counted (`<` for `<=`), and without the entitled count.
describe('outstandingPremiumOf', () => {
  const held = (over: Partial<PremiumFields> = {}) => ({ ...bond({ finalPremiumQuantity: 600, ...over }), quantity: 1000 });

  it('is the entitled units until the day before maturity, nothing from that day on', () => {
    expect(outstandingPremiumOf(held(), '2032-03-14')?.units).toBe(600);
    expect(outstandingPremiumOf(held(), '2032-03-15')).toBeNull();
    expect(outstandingPremiumOf(held(), '2032-03-16')).toBeNull();
  });

  it('is nothing with no unit entitled and on another type', () => {
    expect(outstandingPremiumOf(held({ finalPremiumQuantity: 0 }), TODAY)).toBeNull();
    expect(outstandingPremiumOf({ ...held(), type: 'etf' }, TODAY)).toBeNull();
  });
});

// Seen red counting a proportional share of the units sold.
describe('describePremiumWarning', () => {
  const warn = (
    type: 'buy' | 'sell' | 'adjustment',
    quantity: number | undefined,
    asset: { type: string; bondDetails?: PremiumFields } = bond({ finalPremiumQuantity: 600 }),
    over: { heldQuantity?: number; tradeDayIso?: string } = {}
  ) => plain(describePremiumWarning({ type, quantity, heldQuantity: 1000, asset, currency: 'EUR', tradeDayIso: TODAY, ...over }));

  it('says what a sale gives up, the entitled units sold last', () => {
    expect(warn('sell', 500)).toBe(
      'Vendendo perdi il premio finale su 100 unità: 1,00 € lordi a scadenza. Puoi salvare comunque.'
    );
    expect(warn('sell', 300)).toBeNull();
    expect(premiumLostBySale({ sellQuantity: 1000, heldQuantity: 1000, details: details({ finalPremiumQuantity: 600 }) })).toEqual({
      units: 600,
      gross: 6,
    });
  });

  it('says a purchase earns none', () => {
    expect(warn('buy', 500)).toBe('Le unità comprate ora non danno diritto al premio finale: spetta alle 600 già possedute.');
    expect(warn('buy', 500, bond({ finalPremiumQuantity: 0 }))).toBe('Le unità comprate ora non danno diritto al premio finale.');
  });

  it('says nothing where there is nothing to say', () => {
    expect(warn('buy', 500, bond(), { heldQuantity: 0 })).toBeNull();
    expect(warn('adjustment', 500)).toBeNull();
    expect(warn('sell', undefined)).toBeNull();
    expect(warn('sell', 500, bond({ finalPremiumRate: undefined }))).toBeNull();
    expect(warn('sell', 500, fenicottero())).toBeNull();
    expect(warn('sell', 500, undefined, { tradeDayIso: '2032-03-15' })).toBeNull();
  });
});

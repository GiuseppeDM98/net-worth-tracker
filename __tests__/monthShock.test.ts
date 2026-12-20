/**
 * The jolts of one closed month (lib/utils/monthShock.ts), on the stories of
 * `fixtures/monthShockStories.ts`: what happened in the month is told there, the Driver's real meter
 * measures it, and the expected figures below are worked out by hand. Pure: no `vi.mock`; green in
 * `Europe/Rome`, in the machine's zone and in `TZ=UTC`. Invented, round figures.
 *
 * Each case was seen red by the session that wrote it (2026-12-19); the mutation is named beside it.
 */

import { describe, expect, it } from 'vitest';
import type { Asset } from '@/types/assets';
import type { Expense } from '@/types/expenses';
import { detectMonthShocks, type MonthShock, type MonthShockInput } from '@/lib/utils/monthShock';
import {
  STORY_NAMES, account, buildStory, earn, fund, household, instalment, instrument, loan, measured, monthsBefore, ordinaryMonth, property, purchaseSpec, snapshotOf, spend, story, tradeOf, transferBetween, withHolding,
} from './fixtures/monthShockStories';

const DECEMBER = '2026-12';
const shocksOf = (input: MonthShockInput) => detectMonthShocks(input).shocks;
const kindsOf = (input: MonthShockInput) => shocksOf(input).map((shock) => shock.kind);
type ShockOf<K, S = MonthShock> = S extends MonthShock ? (K extends S['kind'] ? S : never) : never;
const only = <K extends MonthShock['kind']>(input: MonthShockInput, kind: K) => {
  const shocks = shocksOf(input);
  expect(shocks.map((shock) => shock.kind)).toEqual([kind]);
  return shocks[0] as ShockOf<K>;
};
const history = (spending: number, income: number) => monthsBefore(12).flatMap((month) => ordinaryMonth(month, spending, income));
const spending = (amount: number) => [spend(`${DECEMBER}-10`, 'Spesa', amount), earn(`${DECEMBER}-27`, 'Stipendio', 3000)];

describe('the household', () => {
  it('is worth 300.000 € at the end of November, and an ordinary December tells nothing', () => {
    const input = story('ordinary');
    expect(input.previous.totalNetWorth).toBe(300000);
    expect(detectMonthShocks(input)).toMatchObject({ skipped: null, shocks: [], netWorth: { start: 300000, delta: 1600 } });
  });
});

describe('the market', () => {
  // SHOCK_MARKET_MIN_SHARE 0.05: `market-near` fires.
  it('fires at 7% of the market-priced instruments, with the two that weighed the most', () => {
    const shock = only(story('market-fall'), 'market');
    expect(shock).toMatchObject({ amount: -9600, base: 120000, movers: [{ label: 'ETF Mondo', amount: -5760 }, { label: 'ETF Europa', amount: -3840 }] });
    expect(shock.share).toBeCloseTo(-0.08, 10);
    expect(kindsOf(story('market-near'))).toEqual([]);
  });

  // The threshold compared without `roundToCents`: 0.07 × 20.000 is 1400.0000000000002 and the edge stays silent.
  it('fires at exactly 7%, and not a euro below', () => {
    const edge = [account('conto', 'Conto', 80000), instrument('etf-mondo', 'ETF Mondo', 200, 100)];
    expect(only(buildStory({ holdings: edge, prices: { 'etf-mondo': 1.07 } }), 'market').amount).toBe(1400);
    expect(kindsOf(buildStory({ holdings: edge, prices: { 'etf-mondo': 1.06995 } }))).toEqual([]);
  });

  // The euro floor dropped: −400 € reads as a jolt of −8%.
  it('stays silent under 1.000 €, and under 1% of the net worth', () => {
    expect(kindsOf(story('small-account'))).toEqual([]);
    const large = [account('conto', 'Conto', 280000), instrument('etf-mondo', 'ETF Mondo', 200, 100)];
    // −2.000 € is −10% of the ETF and 0,67% of 300.000 €.
    expect(kindsOf(buildStory({ holdings: large, prices: { 'etf-mondo': 0.9 } }))).toEqual([]);
    expect(only(buildStory({ holdings: large, prices: { 'etf-mondo': 0.85 } }), 'market').amount).toBe(-3000);
  });

  // `requiresManualPricing` dropped: −50.000 € enter the market.
  it('leaves out an instrument priced by hand, and a month that is not measured', () => {
    expect(kindsOf(story('market-hand-priced'))).toEqual([]);
    expect(detectMonthShocks(story('market-unmeasured'))).toMatchObject({ skipped: null, shocks: [] });
  });

  // The base read on November alone: 10.000 €, and a fall of 4% of 1.000 units reads −40%.
  it('measures the share on the new money for the days it was invested, and never counts money moved between instruments twice', () => {
    expect(kindsOf(story('first-purchase'))).toEqual([]);
    const holdings = [account('conto', 'Conto', 290000), instrument('etf-mondo', 'ETF Mondo', 100, 100)];
    const bought = [tradeOf('buy', `${DECEMBER}-03`, 'etf-mondo', 900, 100)];
    // 1.000 units from 100 to 90: −10.000 € on 10.000 held + 90.000 bought on the 3rd, invested 29 days of 31.
    expect(only(buildStory({ holdings, trades: bought, prices: { 'etf-mondo': 0.9 } }), 'market')).toMatchObject({ amount: -10000, base: 94193.55 });
    // The same on the 30th: two days of 31 would leave a base of 15.806 € and a fall of 63%. Never under the money itself.
    const late = [tradeOf('buy', `${DECEMBER}-30`, 'etf-mondo', 900, 100)];
    expect(only(buildStory({ holdings, trades: late, prices: { 'etf-mondo': 0.9 } }), 'market')).toMatchObject({ amount: -10000, base: 90000 });
    // 48.000 € moved from one ETF to the other before both fell: the base is still the 120.000 € held.
    const moved = [tradeOf('sell', `${DECEMBER}-03`, 'etf-europa', 480, 100), tradeOf('buy', `${DECEMBER}-03`, 'etf-mondo', 480, 100)];
    expect(only(buildStory({ trades: moved, prices: { 'etf-mondo': 0.92 } }), 'market')).toMatchObject({ amount: -9600, base: 120000 });
    // The same switch with the purchase a day before the sale: one day of 48.000 €, not a month of them.
    const overlapped = [tradeOf('buy', `${DECEMBER}-03`, 'etf-mondo', 480, 100), tradeOf('sell', `${DECEMBER}-04`, 'etf-europa', 480, 100)];
    expect(only(buildStory({ trades: overlapped, prices: { 'etf-mondo': 0.92 } }), 'market')).toMatchObject({ amount: -9600, base: 121548.39 });
    // Bought at 100 and sold at 95 within the month: −5% on what was invested, not −34% on what was left.
    const resold = [...bought, tradeOf('sell', `${DECEMBER}-20`, 'etf-mondo', 900, 95)];
    expect(kindsOf(buildStory({ holdings, trades: resold, prices: { 'etf-mondo': 0.95 } }))).toEqual([]);
  });

  // The new money counted whole whatever its day: −5,6%, and a fall of 8% stays silent.
  it('tells a fall that money of the last days never saw', () => {
    // 120.000 € fall by 8%; 50.000 € come in on the 30th, at the prices of then.
    const trades = [tradeOf('buy', `${DECEMBER}-30`, 'etf-mondo', 50000 / 92, 92)];
    const shock = only(buildStory({ trades, prices: { 'etf-mondo': 0.92, 'etf-europa': 0.92 } }), 'market');
    expect(shock).toMatchObject({ amount: -9600, base: 123225.81 });
    expect(shock.share).toBeCloseTo(-0.0779, 4);
  });

  // The splits not named in the meter: the market takes 36.000 € away and the units give them back unexplained.
  it('reads a split as no market at all, and a fall after it as the fall', () => {
    expect(detectMonthShocks(story('split'))).toMatchObject({ shocks: [], parts: { market: 0, unexplained: 0 } });
    const pastTrades = [tradeOf('buy', '2026-01-15', 'etf-mondo', 720, 50)];
    const trades = [tradeOf('adjustment', `${DECEMBER}-10`, 'etf-mondo', 1440, 25)];
    // 2 for 1, then −15%: 1.440 units at 42,50 € are 61.200 €.
    expect(only(buildStory({ pastTrades, trades, typed: { 'etf-mondo': 720 }, prices: { 'etf-mondo': 0.425 } }), 'market')).toMatchObject({ amount: -10800, movers: [{ label: 'ETF Mondo', amount: -10800 }] });
    // 4 for 3.
    const small = buildStory({ pastTrades, trades: [tradeOf('adjustment', `${DECEMBER}-10`, 'etf-mondo', 960, 37.5)], typed: { 'etf-mondo': 240 }, prices: { 'etf-mondo': 0.75 } });
    expect(detectMonthShocks(small)).toMatchObject({ shocks: [], parts: { market: 0, unexplained: 0 } });
    // Dated in November and typed after its photo: December's units change, not its market.
    const late = [...pastTrades, tradeOf('adjustment', '2026-11-30', 'etf-mondo', 1440, 25)];
    expect(detectMonthShocks(buildStory({ pastTrades: late, typed: { 'etf-mondo': 720 }, prices: { 'etf-mondo': 0.5 } }))).toMatchObject({ shocks: [], parts: { market: 0, unexplained: 0 } });
    // The money of a purchase after the split is no gain.
    const bought = [...trades, tradeOf('buy', `${DECEMBER}-12`, 'etf-mondo', 200, 50)];
    expect(detectMonthShocks(buildStory({ pastTrades, trades: bought, typed: { 'etf-mondo': 720 }, prices: { 'etf-mondo': 0.5 } }))).toMatchObject({ shocks: [], parts: { market: 0, unexplained: 0 } });
  });

  // Every asset read for a split: 129.999 € nobody explains, because a house was written the other way round.
  it('never reads a split on a property', () => {
    const { previous, current, assets, expenses } = buildStory();
    const asOne = { ...previous, byAsset: previous.byAsset.map((row) => (row.assetId === 'casa' ? { ...row, quantity: 1, price: row.totalValue } : row)) };
    expect(detectMonthShocks(measured(asOne, current, [...assets], [...expenses]))).toMatchObject({ shocks: [], parts: { market: 0, unexplained: 0 } });
  });

  // The money of the trades left in: 330 units bought into a fall of 35% read as a split.
  it('reads a crash bought into, and a small correction of the units, as the market they are', () => {
    const trades = [tradeOf('buy', `${DECEMBER}-03`, 'etf-mondo', 330, 70)];
    expect(detectMonthShocks(buildStory({ trades, prices: { 'etf-mondo': 0.65 } }))).toMatchObject({ shocks: [{ kind: 'market', amount: -26850 }], parts: { unexplained: 0 } });
    // Ten units found in a count are no market.
    const corrected = buildStory({ trades: [tradeOf('adjustment', `${DECEMBER}-10`, 'etf-mondo', 730, 50)], typed: { 'etf-mondo': 10 }, prices: { 'etf-mondo': 0.9, 'etf-europa': 0.9 } });
    expect(only(corrected, 'market').amount).toBe(-12000);
    // The bought units taken for the adjustment's: 330 of them and ten found in a count are no split of 3 for 2.
    const both = buildStory({ trades: [...trades, tradeOf('adjustment', `${DECEMBER}-10`, 'etf-mondo', 1060, 50)], typed: { 'etf-mondo': 10 }, prices: { 'etf-mondo': 0.65 } });
    expect(only(both, 'market').amount).toBe(-26850);
    // Units cut by hand from 100 to 40 while the price rose by half: a gain, never a fall of 40%.
    const holdings = [account('conto', 'Conto', 200000), instrument('btc', 'Bitcoin', 100, 400)];
    const cut = buildStory({ holdings, trades: [tradeOf('adjustment', `${DECEMBER}-10`, 'btc', 40, 400)], typed: { btc: -60 }, prices: { btc: 1.5 } });
    expect(shocksOf(cut).find((shock) => shock.kind === 'market')).toMatchObject({ amount: 20000 });
    // Units of a purchase of November typed in December are no split: no adjustment says so.
    const carried = buildStory({ holdings, typed: { btc: 45 }, prices: { btc: 0.65 } });
    expect(shocksOf(carried).find((shock) => shock.kind === 'market')).toMatchObject({ amount: -14000 });
  });

  // The trades' `createdAt` ignored: 4.000 € taken from 100 units that lost 400.
  it('is not read when a trade of the month typed after the photo weighs on it', () => {
    const holdings = [account('conto', 'Conto', 290000), instrument('etf-mondo', 'ETF Mondo', 100, 100)];
    const { previous, current, assets, expenses } = buildStory({ holdings, prices: { 'etf-mondo': 0.8 } });
    const late = tradeOf('buy', `${DECEMBER}-03`, 'etf-mondo', 900, 100, { createdAt: new Date('2027-01-02T10:00:00Z') });
    const photo = { ...current, createdAt: new Date('2026-12-31T18:00:00Z') };
    expect(kindsOf(measured(previous, photo, [...assets], [...expenses], undefined, [late]))).toEqual([]);
    // Nor when it was corrected after it: the photo holds the units of before.
    const corrected = { ...late, createdAt: new Date('2026-12-03T10:00:00Z'), updatedAt: new Date('2027-01-02T10:00:00Z') };
    expect(kindsOf(measured(previous, photo, [...assets], [...expenses], undefined, [corrected]))).toEqual([]);
  });

  // Any late trade silencing the month: the fall of 8% stays untold. The share of those left out ignored: B's rise lost, −9.600 told.
  it('leaves out the one instrument with a late trade when it weighs little, or is priced by hand', () => {
    const typedLate = { createdAt: new Date('2027-01-02T10:00:00Z') };
    const read = (holdings: ReturnType<typeof household>, id: string, units: number, prices: Record<string, number> = {}) => {
      const { previous, current, assets, expenses } = buildStory({ holdings, prices: { 'etf-mondo': 0.92, 'etf-europa': 0.92, ...prices } });
      const trade = tradeOf('buy', `${DECEMBER}-30`, id, units, 100, typedLate);
      return measured(previous, { ...current, createdAt: new Date('2026-12-31T18:00:00Z') }, [...assets], [...expenses], undefined, [trade]);
    };
    const byHand = [...household(), instrument('quota', 'Quota Alfa', 1000, 100, { type: 'stock', autoUpdatePrice: false })];
    expect(only(read(byHand, 'quota', 1), 'market')).toMatchObject({ amount: -9600, base: 120000 });
    const small = [...household(), instrument('etf-piccolo', 'ETF Piccolo', 50, 100)];
    expect(only(read(small, 'etf-piccolo', 1), 'market')).toMatchObject({ amount: -9600, base: 120000 });
    const large = [...household(), instrument('etf-grande', 'ETF Grande', 500, 100)];
    expect(kindsOf(read(large, 'etf-grande', 1, { 'etf-grande': 1.18 }))).toEqual([]);
    // Small in the photo, large by the purchase the photo does not hold.
    expect(kindsOf(read(small, 'etf-piccolo', 300))).toEqual([]);
  });

  it('names two instruments at most', () => {
    const three = [account('conto', 'Conto', 210000), ...['Uno', 'Due', 'Tre'].map((name) => instrument(name, name, 300, 100))];
    expect(only(buildStory({ holdings: three, prices: { Uno: 0.9, Due: 0.9, Tre: 0.9 } }), 'market').movers.map((mover) => mover.label)).toEqual(['Uno', 'Due']);
  });

  // The sign test of the movers dropped: the ETF that rose is named in a fall.
  it('names only the instruments that moved its way, and by a quarter of it at least', () => {
    // −18.000 + 6.000 = −12.000; the ETF that rose is half of it, and is not named in a fall.
    expect(only(buildStory({ prices: { 'etf-mondo': 0.75, 'etf-europa': 1.125 } }), 'market').movers).toEqual([{ label: 'ETF Mondo', amount: -18000 }]);
    // −14.400 − 480: the second is under a quarter.
    expect(only(buildStory({ prices: { 'etf-mondo': 0.8, 'etf-europa': 0.99 } }), 'market').movers).toHaveLength(1);
  });
});

describe('the spending and the income', () => {
  it('fires on a month far above the typical one, with its largest categories', () => {
    expect(only(story('deed'), 'spending')).toEqual({
      kind: 'spending', total: 12500, typical: 2500, amount: 10000,
      rows: [{ label: 'Notaio', amount: 4000 }, { label: 'Agenzia', amount: 3500 }, { label: 'Banca', amount: 2500 }],
    });
  });

  it('names three categories at most', () => {
    const rows = ['Uno', 'Due', 'Tre', 'Quattro'].map((name) => spend(`${DECEMBER}-10`, name, 3000));
    expect(only(buildStory({ rows }), 'spending').rows).toHaveLength(3);
  });

  // «At least double» dropped: 16.000 € on 10.000 € fires.
  it('wants both 5.000 € more and at least the double', () => {
    expect(kindsOf(buildStory({ history: history(4000, 3000), rows: spending(7000) }))).toEqual([]);
    expect(kindsOf(buildStory({ history: history(10000, 3000), rows: spending(16000) }))).toEqual([]);
    expect(kindsOf(buildStory({ rows: spending(7000) }))).toEqual([]);
    expect(only(buildStory({ history: history(5000, 3000), rows: spending(10000) }), 'spending').amount).toBe(5000);
  });

  // The 1% of the net worth dropped from the floor: 6.000 € fires on 1.000.000 €.
  it('raises the floor to 1% of a large net worth', () => {
    const large = [account('conto', 'Conto', 1000000)];
    expect(kindsOf(buildStory({ holdings: large, rows: spending(8500) }))).toEqual([]);
    expect(kindsOf(buildStory({ holdings: large, rows: spending(12500) }))).toEqual(['spending']);
  });

  // `debt` counted as spending: the payoff of 20.000 € fires.
  it('never counts an instalment or a payoff', () => {
    const paid = detectMonthShocks(story('cash-payoff'));
    expect(paid).toMatchObject({ shocks: [], parts: { savings: -19500, debtPrincipal: 20000, unexplained: 0 } });
    expect(detectMonthShocks(story('instalment'))).toMatchObject({ shocks: [], parts: { savings: -100, debtPrincipal: 400, unexplained: 0 } });
  });

  // The history started at the first month with any row: the typical spending reads 0, on nine empty months.
  it('reads the typical month from the first that holds a row of its own side, three at least', () => {
    expect(kindsOf(story('short-history'))).toEqual([]);
    const lastThree = monthsBefore(3);
    const rows = spending(12500);
    expect(only(buildStory({ history: lastThree.flatMap((month) => ordinaryMonth(month)), rows }), 'spending').typical).toBe(2500);
    const incomeAlone = monthsBefore(12).slice(0, 9).map((month) => earn(`${month}-27`, 'Stipendio', 1000));
    const both = buildStory({
      history: [...incomeAlone, ...lastThree.flatMap((month) => ordinaryMonth(month))],
      rows: [spend(`${DECEMBER}-10`, 'Spesa', 12500), earn(`${DECEMBER}-27`, 'Stipendio', 9000)],
    });
    // Spending over the three months that have it; income over all twelve: nine at 1.000, three at 3.000.
    expect(shocksOf(both)).toMatchObject([{ kind: 'spending', typical: 2500 }, { kind: 'income', typical: 1000, amount: 8000 }]);
  });

  // The floor year dropped from the history: twelve months again.
  it('reads no month before the first year of the cashflow', () => {
    const rows = [spend(`${DECEMBER}-10`, 'Spesa', 12500)];
    const from2026 = detectMonthShocks(buildStory({ history: [spend('2025-12-10', 'Spesa', 90000), ...ordinaryMonth('2026-10'), ...ordinaryMonth('2026-11')], rows, cashflowHistoryStartYear: 2026 }));
    expect(from2026.shocks).toEqual([]);
    const all = buildStory({ history: [spend('2025-12-10', 'Spesa', 90000), ...ordinaryMonth('2026-10'), ...ordinaryMonth('2026-11')], rows });
    expect(kindsOf(all)).toEqual(['spending']);
  });

  // A transfer counted as income: the 95.000 € of the sale enter it.
  it('tells an income out of the ordinary, and never a transfer', () => {
    expect(only(story('inheritance'), 'income')).toEqual({ kind: 'income', total: 17000, typical: 3000, amount: 14000, rows: [{ label: 'Eredità', amount: 14000 }] });
    const withTransfer = buildStory({
      holdings: [...household(), account('deposito', 'Deposito', 95000)],
      rows: [...ordinaryMonth(DECEMBER), earn(`${DECEMBER}-20`, 'Eredità', 14000), transferBetween(`${DECEMBER}-21`, 'deposito', 'conto', 95000)],
    });
    expect(only(withTransfer, 'income').total).toBe(17000);
  });

  // Grouped by name: one «Casa» of 8.000 €.
  it('keeps two categories called alike apart', () => {
    const rows = [
      spend(`${DECEMBER}-10`, 'Casa', 5000, { type: 'fixed', categoryId: 'cat-casa-1' }),
      spend(`${DECEMBER}-11`, 'Casa', 3000, { categoryId: 'cat-casa-2' }),
    ];
    expect(only(buildStory({ rows }), 'spending').rows).toEqual([{ label: 'Casa (Spese Necessarie)', amount: 5000 }, { label: 'Casa (Spese Non Necessarie)', amount: 3000 }]);
  });
});

describe('a property', () => {
  it('sold tells its price and the registered value, deposits received included', () => {
    const expected = { event: 'sold', name: 'Casa', amount: 15000, registered: 130000, salePrice: 145000 };
    expect(only(story('sale'), 'property')).toMatchObject(expected);
    // `leftEarlier` dropped: registered 120.000, price 135.000.
    expect(only(story('sale-after-deposit'), 'property')).toMatchObject(expected);
    // The instalment's principal counted twice: 145.400 €.
    expect(only(story('sale-with-instalment'), 'property')).toMatchObject(expected);
    expect(only(story('sale-below'), 'property')).toMatchObject({ amount: -15000, registered: 130000, salePrice: 115000 });
  });

  // Every euro that left summed: registered 140.000. What came back netted whole: registered 50.000.
  it('sold in the month works were paid into it, has them in both figures', () => {
    const works = [transferBetween(`${DECEMBER}-05`, 'conto', 'casa', 20000), transferBetween(`${DECEMBER}-16`, 'casa', 'conto', 115000)];
    const sold = only(buildStory({ rows: [...ordinaryMonth(DECEMBER), ...works], typed: { casa: -35000, mutuo: -50000 } }), 'property');
    expect(sold).toMatchObject({ amount: 15000, registered: 150000, salePrice: 165000 });
    // A deposit of October given back in the month is no works.
    const back = [transferBetween(`${DECEMBER}-05`, 'conto', 'casa', 10000), transferBetween(`${DECEMBER}-16`, 'casa', 'conto', 95000)];
    const history10 = [...history(2500, 3000), transferBetween('2026-10-15', 'casa', 'conto', 10000)];
    const holdings = withHolding(household(), 'casa', { quantity: 120000 });
    expect(only(buildStory({ holdings, history: history10, rows: [...ordinaryMonth(DECEMBER), ...back], typed: { casa: -35000, mutuo: -50000 } }), 'property')).toMatchObject({ registered: 130000, salePrice: 145000 });
  });

  it('sold after a deposit given back, or after being paid in instalments, keeps its registered value', () => {
    const sale = { rows: [...ordinaryMonth(DECEMBER), transferBetween(`${DECEMBER}-16`, 'casa', 'conto', 95000)], typed: { casa: 15000 - 50000, mutuo: -50000 } };
    const past = history(2500, 3000);
    const givenBack = [transferBetween('2026-09-10', 'conto', 'casa', 10000), transferBetween('2026-08-10', 'casa', 'conto', 10000)];
    expect(only(buildStory({ ...sale, history: [...past, ...givenBack] }), 'property')).toMatchObject({ registered: 130000, salePrice: 145000 });
    expect(only(buildStory({ ...sale, history: [...past, transferBetween('2026-05-10', 'conto', 'casa', 80000)] }), 'property')).toMatchObject({ registered: 130000, salePrice: 145000 });
  });

  // Whatever came in netted against the deposits: 4.000 € of works read as a deposit given back, 141.000 € of price.
  it('sold after a deposit and works, tells the works in both figures; a deposit given back is told by its amount', () => {
    const past = history(2500, 3000);
    const deposit = transferBetween('2026-10-15', 'casa', 'conto', 10000);
    const sale = (house: number, earlier: Expense[], month: Expense[], cashed: number, typedOnHouse: number) =>
      only(buildStory({ holdings: withHolding(household(), 'casa', { quantity: house }), history: [...past, ...earlier], rows: [...ordinaryMonth(DECEMBER), ...month, transferBetween(`${DECEMBER}-16`, 'casa', 'conto', cashed)], typed: { casa: typedOnHouse, mutuo: -50000 } }), 'property');
    // 130.000 − 10.000 + 4.000 of works in November; sold at 149.000: 10.000 already in, 50.000 to the mortgage.
    expect(sale(124000, [deposit, transferBetween('2026-11-15', 'conto', 'casa', 4000)], [], 89000, -35000)).toMatchObject({ amount: 15000, registered: 134000, salePrice: 149000 });
    // The works in the month of the sale.
    expect(sale(120000, [deposit], [transferBetween(`${DECEMBER}-05`, 'conto', 'casa', 5000)], 90000, -35000)).toMatchObject({ amount: 15000, registered: 135000, salePrice: 150000 });
    // Two of three deposits given back at once.
    const three = [transferBetween('2026-07-15', 'casa', 'conto', 3000), deposit, transferBetween('2026-10-20', 'casa', 'conto', 5000), transferBetween('2026-11-15', 'conto', 'casa', 13000)];
    expect(sale(125000, three, [], 90000, -35000)).toMatchObject({ registered: 130000, salePrice: 145000 });
    // One of two deposits given back, and a deposit given back twice over: 10.000 € of it stay on the house.
    const two = [transferBetween('2026-08-15', 'casa', 'conto', 3000), deposit, transferBetween('2026-11-15', 'conto', 'casa', 3000)];
    expect(sale(120000, two, [], 85000, -35000)).toMatchObject({ registered: 130000, salePrice: 145000 });
    expect(sale(120000, [deposit], [transferBetween(`${DECEMBER}-05`, 'conto', 'casa', 20000)], 105000, -35000)).toMatchObject({ registered: 140000, salePrice: 155000 });
  });

  // The rest of the month ignored: «vendita di Casa a 60.000 €», «a 95.000 €», «a 195.000 €», prices nobody paid.
  it('sold with a price the transfers do not tell alone, is told at the price the accounts give, or not at all', () => {
    const month = (amount: number, typed: Record<string, number>, holdings = household()) => buildStory({ holdings, rows: [...ordinaryMonth(DECEMBER), transferBetween(`${DECEMBER}-05`, 'casa', 'conto', amount)], typed });
    // The deposit recorded, the rest of a sale at 145.000 € typed by hand.
    expect(only(month(10000, { casa: -120000, mutuo: -50000, conto: 85000 }), 'unexplained').amount).toBe(15000);
    // A mortgage with no house named on it: at 145.000 €, and at 250.000, where the gain hides the missing debt.
    const unlinked = household().map((holding) => (holding.asset.id === 'mutuo' ? { ...holding, asset: { ...holding.asset, financedAssetId: undefined } } : holding));
    expect(only(month(95000, { casa: -35000, mutuo: -50000 }, unlinked), 'property')).toMatchObject({ amount: 15000, salePrice: 145000 });
    expect(only(month(200000, { casa: 70000, mutuo: -50000 }, unlinked), 'property')).toMatchObject({ amount: 120000, salePrice: 250000 });
    // Two of them, closed together.
    const two = [...unlinked, { ...loan('ponte', 'Ponte', 20000, ''), asset: { ...loan('ponte', 'Ponte', 20000, '').asset, financedAssetId: undefined } }];
    expect(only(month(75000, { casa: -55000, mutuo: -50000, ponte: -20000 }, two), 'property')).toMatchObject({ amount: 15000, salePrice: 145000 });
    // A car loan typed to zero beside a house whose mortgage is linked is no part of the price either.
    const car = [...household(), two[two.length - 1]];
    expect(shocksOf(month(95000, { casa: -35000, mutuo: -50000, ponte: -20000 }, car)).map((shock) => [shock.kind, shock.amount])).toEqual([['unexplained', 20000], ['property', 15000]]);
    // That loan paid from the account with no row is no part of the price.
    expect(only(month(145000, { casa: 15000, mutuo: -50000, conto: -50000 }, unlinked), 'property')).toMatchObject({ amount: 15000, salePrice: 145000 });
    // A deposit larger than what was typed by hand: 50.000 and 45.000.
    expect(only(month(50000, { casa: -80000, mutuo: -50000, conto: 45000 }), 'unexplained').amount).toBe(15000);
  });

  // Every gap of the month set against the sale: the sale lost, and the gap told short of it or not at all.
  it('sold in a month with a gap of its own, keeps its price and leaves the gap as it is', () => {
    const tell = (cashed: number, typed: Record<string, number>, more: ReturnType<typeof household> = []) =>
      shocksOf(buildStory({ holdings: [...household(), ...more], rows: [...ordinaryMonth(DECEMBER), transferBetween(`${DECEMBER}-16`, 'casa', 'conto', cashed)], typed: { casa: cashed - 130000, mutuo: -50000, ...typed } })).map((shock) => [shock.kind, shock.amount]);
    expect(tell(95000, { garage: -100000 }, [property('garage', 'Garage', 100000)])).toEqual([['unexplained', -100000], ['property', 15000]]);
    expect(tell(65000, { terreno: 80000 }, [property('terreno', 'Terreno', 0)])).toEqual([['unexplained', 80000], ['property', -15000]]);
    expect(tell(95000, { 'etf-mondo': -80 })).toEqual([['property', 15000]]);
    expect(tell(65000, { fondo: 9000 }, [fund('fondo', 'Fondo', 50000)])).toEqual([['property', -15000]]);
    expect(tell(95000, { conto: -20000 })).toEqual([['unexplained', -20000], ['property', 15000]]);
    expect(tell(84000, { conto: -16000 })).toEqual([['unexplained', -16000]]);
    expect(tell(65000, { conto: 16000 })).toEqual([['unexplained', 16000], ['property', -15000]]);
    expect(tell(65000, { conto: 70000 })).toEqual([['unexplained', 70000], ['property', -15000]]);
    // 48.000 € gone from the account are not the mortgage of 50.000 paid beside the price.
    expect(tell(95000, { conto: -48000 })).toEqual([['unexplained', -48000], ['property', 15000]]);
    // The mortgage of another house, typed to zero by hand.
    expect(tell(45000, { 'mutuo-garage': -70000 }, [property('garage', 'Garage', 100000), loan('mutuo-garage', 'Mutuo garage', 70000, 'garage')])).toEqual([['unexplained', 70000], ['property', -35000]]);
    // Another house bought in the month with a loan 20.000 € larger than what was left to pay, the excess on the account.
    const bought = { holdings: [property('nuova', 'Casa nuova', 30000), loan('mutuo-nuovo', 'Mutuo nuovo', 0, 'nuova')], typed: { nuova: 120000, 'mutuo-nuovo': 140000, conto: 20000 } };
    expect(tell(45000, bought.typed, bought.holdings)).toEqual([['property', -35000]]);
    // Shares bought on no account, and sold with a tax nobody withheld: neither is money of the house.
    const withTrades = (trades: ReturnType<typeof tradeOf>[], typed: Record<string, number>, spec: Partial<Parameters<typeof buildStory>[0]> = {}) =>
      shocksOf(buildStory({ rows: [...ordinaryMonth(DECEMBER), transferBetween(`${DECEMBER}-16`, 'casa', 'conto', 40000)], trades, typed: { casa: -90000, mutuo: -50000, ...typed }, ...spec })).map((shock) => [shock.kind, shock.amount]);
    expect(withTrades([tradeOf('buy', `${DECEMBER}-10`, 'etf-mondo', 300, 100)], { conto: 30000 })).toEqual([['property', -40000], ['unexplained', 30000]]);
    const taxed = { holdings: withHolding(household(), 'etf-mondo', { asset: { ...household()[1].asset, taxRate: 26 } }), pastTrades: [tradeOf('buy', '2026-01-15', 'etf-mondo', 720, 1)] };
    // 720 units sold at 120 €, bought at 1: 22.277 € of tax against the 40.000 the house misses.
    expect(withTrades([tradeOf('sell', `${DECEMBER}-10`, 'etf-mondo', 720, 120)], {}, { ...taxed, prices: { 'etf-mondo': 1.2 } }).filter(([kind]) => kind === 'property')).toEqual([['property', -40000]]);
    // A garage whose sale is a deposit and a balance typed by hand, in either order.
    const garage = property('garage', 'Garage', 100000);
    const rows = [...ordinaryMonth(DECEMBER), transferBetween(`${DECEMBER}-16`, 'casa', 'conto', 65000), transferBetween(`${DECEMBER}-18`, 'garage', 'conto', 10000)];
    const typed = { casa: -65000, mutuo: -50000, garage: -90000, conto: 80000 };
    for (const holdings of [[...household(), garage], [garage, ...household()]]) {
      expect(shocksOf(buildStory({ holdings, rows, typed })).map((shock) => [shock.kind, 'name' in shock ? shock.name : null, shock.amount])).toEqual([['property', 'Casa', -15000]]);
    }
  });

  // The transfers left out of `registered`: «15.000 € sopra quello registrato (130.000 €)» on a house now at 165.000 €.
  it('given a new value in a month of transfers, stands on what they left', () => {
    const works = { rows: [...ordinaryMonth(DECEMBER), transferBetween(`${DECEMBER}-05`, 'conto', 'casa', 20000)], typed: { casa: 15000 } };
    expect(only(buildStory(works), 'property')).toMatchObject({ event: 'revalued', amount: 15000, registered: 150000 });
    const deposit = { rows: [...ordinaryMonth(DECEMBER), transferBetween(`${DECEMBER}-05`, 'casa', 'conto', 10000)], typed: { casa: 15000 } };
    expect(only(buildStory(deposit), 'property')).toMatchObject({ event: 'revalued', amount: 15000, registered: 120000 });
  });

  it('given a new value tells it without a price, by 5.000 € and 5% at least', () => {
    const expected = { event: 'revalued', amount: 15000, registered: 130000, salePrice: null };
    expect(only(story('revaluation'), 'property')).toMatchObject(expected);
    expect(kindsOf(buildStory({ typed: { casa: 4000 } }))).toEqual([]);
    // 5% of the larger value: 6.800 € on 136.800 €.
    expect(kindsOf(buildStory({ typed: { casa: 6800 } }))).toEqual([]);
    // 3.000 € on a garage of 40.000 € are 7%, and under 5.000 €.
    expect(kindsOf(buildStory({ holdings: [...household(), property('garage', 'Garage', 40000)], typed: { garage: 3000 } }))).toEqual([]);
    expect(only(buildStory({ typed: { casa: -20000 } }), 'property').amount).toBe(-20000);
  });

  // `propertiesMarket` dropped: the market takes the 15.000 € too, and the unexplained part reads −15.000 €.
  it('revalued through its price is a property’s move, not the market’s', () => {
    const result = detectMonthShocks(story('revaluation-by-price'));
    expect(result.shocks).toMatchObject([{ kind: 'property', event: 'revalued', amount: 15000, registered: 130000 }]);
    expect(result.parts).toMatchObject({ properties: 15000, unexplained: 0 });
    expect(result.parts.market).toBeCloseTo(0, 6);
  });

  // The equity measured on a property not sold: the home reads as revalued by 20.000 €.
  it('is not revalued by a debt corrected by hand: that stays unexplained', () => {
    expect(only(story('debt-corrected'), 'unexplained')).toMatchObject({ amount: 20000, where: 'accounts' });
    // Any growth of the loan taken for its price: 5 € of debt silence the 15.000 € of the house.
    expect(only(buildStory({ typed: { casa: 15000, mutuo: 5 } }), 'property').amount).toBe(15000);
  });

  it('typed to zero with no transfer out is no sale: its value is unexplained', () => {
    // The sentence looks at the accounts and the properties, not at the instruments.
    expect(only(story('zeroed-home'), 'unexplained')).toMatchObject({ amount: -130000, where: 'accounts' });
    // Nor is it one after a deposit of months before: a price of 60.000 € nobody paid.
    const afterDeposit = buildStory({ history: [...history(2500, 3000), transferBetween('2026-10-15', 'casa', 'conto', 10000)], typed: { casa: -130000, mutuo: -50000, conto: 95000 } });
    expect(only(afterDeposit, 'unexplained').amount).toBe(15000);
  });

  // The loan that grew no longer looked for: the new home fires at +100.000 €, the works at +50.000 €.
  it('bought this month, with its mortgage or without a row in the previous snapshot, is not revalued', () => {
    expect(detectMonthShocks(story('purchase'))).toMatchObject({ shocks: [], parts: { properties: 0, unexplained: 0 } });
    expect(detectMonthShocks(story('mortgage-grown'))).toMatchObject({ shocks: [], parts: { properties: 0, unexplained: 0 } });
    // A loan born for less than half of the rise: still the month the house was paid, not revalued.
    const born = buildStory({ holdings: [...household(), property('terreno', 'Terreno', 10000), loan('prestito', 'Prestito', 0, 'terreno')], typed: { terreno: 100000, prestito: 40000 } });
    expect(only(born, 'unexplained').amount).toBe(60000);
    const typedIn = buildStory({ holdings: [...household(), property('terreno', 'Terreno', 0)], typed: { terreno: 14000 } });
    expect(detectMonthShocks(typedIn)).toMatchObject({ shocks: [], parts: { properties: 0, unexplained: 14000 } });
  });

  // Raw rows read in place of the applied ones: the home reads +10.000 € of revaluation.
  it('is not moved by a transfer still waiting for its date', () => {
    expect(detectMonthShocks(story('pending-transfer'))).toMatchObject({ shocks: [], parts: { properties: 0, unexplained: 0 } });
  });

  // The late rows not looked for: «95.000 € sopra» in December, a sale at 80.000 € below in January.
  it('is told by the photo that first holds its deed, never in the month the deed is dated', () => {
    const typedOn = (iso: string) => ({ createdAt: new Date(iso) });
    const december = buildStory({ rows: ordinaryMonth(DECEMBER) });
    const deed = transferBetween(`${DECEMBER}-30`, 'casa', 'conto', 95000, typedOn('2027-01-02T10:00:00Z'));
    const photo = { ...december.current, createdAt: new Date('2026-12-31T18:00:00Z') };
    expect(kindsOf(measured(december.previous, photo, [...december.assets], [...december.expenses, deed]))).toEqual([]);
    // The same transfer, typed in time at 1.000 € and corrected after the photo: by how much is not known.
    const corrected = { ...transferBetween(`${DECEMBER}-30`, 'casa', 'conto', 95000), updatedAt: new Date('2027-01-02T10:00:00Z') };
    expect(kindsOf(measured(december.previous, photo, [...december.assets], [...december.expenses, corrected]))).toEqual([]);
    // The same deed, dated in November: December's photo is the first to hold it.
    const late = transferBetween('2026-11-29', 'casa', 'conto', 95000, typedOn('2026-12-02T10:00:00Z'));
    const sold = buildStory({ history: [...history(2500, 3000), late], typed: { casa: -130000, mutuo: -50000, conto: 95000 } });
    const november = { ...sold.previous, createdAt: new Date('2026-11-30T18:00:00Z') };
    const read = (rows: Expense[]) => measured(november, { ...sold.current, createdAt: new Date('2026-12-31T18:00:00Z') }, [...sold.assets], rows);
    expect(only(read([...sold.expenses]), 'property')).toMatchObject({ event: 'sold', salePrice: 145000, registered: 130000 });
    // A transfer typed after both photos is in neither: it is no deposit.
    const inNeither = transferBetween('2026-10-15', 'casa', 'conto', 10000, typedOn('2027-01-02T10:00:00Z'));
    expect(only(read([...sold.expenses, inNeither]), 'property')).toMatchObject({ salePrice: 145000, registered: 130000 });
  });

  // The measures returned when blocked: each of the four tells the home.
  it('is not read in a month it cannot be read in, nor is the unexplained part', () => {
    for (const name of ['pending-effect', 'deleted-loan', 'deleted-property'] as const) expect(kindsOf(story(name)), name).toEqual([]);
    // A mortgage born this month and deleted since: without its row recognised, the new home reads +100.000 €.
    const { assets, ...bought } = story('purchase');
    expect(kindsOf({ ...bought, assets: assets.filter((asset) => asset.id !== 'mutuo-nuovo') })).toEqual([]);
    const legacyDebt = (assets: Asset[]) => assets.map((asset) => (asset.id === 'casa' ? { ...asset, outstandingDebt: 1000 } : asset));
    expect(kindsOf(buildStory({ typed: { casa: 15000 }, assets: legacyDebt }))).toEqual([]);
    expect(kindsOf(buildStory({ typed: { conto: 16000 }, assets: legacyDebt }))).toEqual([]);
  });

  // `<=` on the effect's day turned around: an effect of January silences December.
  it('is read while an effect waits for a day after the month', () => {
    const later = (assets: Asset[]) => assets.map((asset) => (asset.id === 'casa' ? { ...asset, scheduledEffects: [{ dateIso: '2027-01-10', deltas: [{ assetId: 'casa', signedDelta: 5000 }] }] } : asset));
    expect(kindsOf(buildStory({ typed: { casa: 15000 }, assets: later }))).toEqual(['property']);
  });
});

describe('the unexplained part', () => {
  it('fires at 5% of the net worth and says where to look', () => {
    expect(only(story('typed-balance'), 'unexplained')).toMatchObject({ amount: 16000, where: 'accounts' });
    expect(kindsOf(buildStory({ typed: { conto: 14000 } }))).toEqual([]);
    expect(only(buildStory({ typed: { conto: 15000 } }), 'unexplained').amount).toBe(15000);
    // 200 shares more, with no trade in the ledger.
    expect(only(buildStory({ typed: { 'etf-mondo': 200 } }), 'unexplained')).toMatchObject({ amount: 20000, where: 'holdings' });
    // The accounts and the properties are one place: a home typed to zero outweighs 1.000 € of shares.
    expect(only(buildStory({ typed: { casa: -130000, 'etf-mondo': 10 } }), 'unexplained')).toMatchObject({ amount: -129000, where: 'accounts' });
    const withFund = [...household(), fund('fondo', 'Fondo', 50000)];
    expect(only(buildStory({ holdings: withFund, typed: { fondo: 20000 } }), 'unexplained')).toMatchObject({ amount: 20000, where: 'pension' });
  });

  // The savings left on the Driver's: the notary's 20.000 € typed on the 2nd read as 20.000 € nobody explains.
  it('leaves out a row its photo does not hold, and keeps the rest to the euro, whatever its sign', () => {
    const photo = { createdAt: new Date('2026-12-31T18:00:00Z') };
    const withLate = (typed: number, extra: Partial<Expense> = {}) => {
      const { previous, current, assets, expenses } = buildStory({ typed: { conto: typed } });
      const late = spend(`${DECEMBER}-30`, 'Notaio', 20000, { createdAt: new Date('2027-01-02T10:00:00Z'), ...extra });
      return measured(previous, { ...current, ...photo }, [...assets], [...expenses, late]);
    };
    expect(detectMonthShocks(withLate(0))).toMatchObject({ shocks: [{ kind: 'spending' }], parts: { savings: 500, unexplained: 0 } });
    const missing = detectMonthShocks(withLate(-40000)).shocks;
    expect(missing.map((shock) => [shock.kind, shock.amount])).toEqual([['unexplained', -40000], ['spending', 20000]]);
    expect(shocksOf(withLate(40000))[0]).toMatchObject({ kind: 'unexplained', amount: 40000 });
    // A row with no account moved none: what it recorded and no balance shows stays to be explained.
    expect(shocksOf(withLate(0, { linkedCashAssetId: undefined })).map((shock) => shock.kind)).toEqual(['spending', 'unexplained']);
  });

  // The carried rows not added: the 20.000 € of November read as missing in December.
  it('counts a row of last month in the photo that first holds it, and never an imported one with no account', () => {
    const november = { createdAt: new Date('2026-11-30T18:00:00Z') };
    const december = { createdAt: new Date('2026-12-31T18:00:00Z') };
    const typedInDecember = { createdAt: new Date('2026-12-02T10:00:00Z') };
    const read = (typed: number, rows: Expense[]) => {
      const { previous, current, assets, expenses } = buildStory({ typed: { conto: typed } });
      return measured({ ...previous, ...november }, { ...current, ...december }, [...assets], [...expenses, ...rows]);
    };
    expect(detectMonthShocks(read(-20000, [spend('2026-11-29', 'Notaio', 20000, typedInDecember)]))).toMatchObject({ shocks: [], parts: { savings: -19500, unexplained: 0 } });
    // An instalment: its principal follows the photo, in the month it is dated and in the one after.
    const lateInstalment = { ...instalment(`${DECEMBER}-30`, 600, 400), createdAt: new Date('2027-01-02T10:00:00Z') };
    expect(detectMonthShocks(read(0, [lateInstalment])).parts).toMatchObject({ savings: 500, debtPrincipal: 0, unexplained: 0 });
    const repaid = buildStory({ typed: { conto: -600, mutuo: -400 } });
    const carried = { ...instalment('2026-11-29', 600, 400), ...typedInDecember };
    const inDecember = measured({ ...repaid.previous, ...november }, { ...repaid.current, ...december }, [...repaid.assets], [...repaid.expenses, carried]);
    expect(detectMonthShocks(inDecember).parts).toMatchObject({ savings: -100, debtPrincipal: 400, unexplained: 0 });
    const imported = monthsBefore(12).map((month) => spend(`${month}-20`, 'Spesa', 2500, { ...typedInDecember, linkedCashAssetId: undefined }));
    expect(only(read(40000, imported), 'unexplained').amount).toBe(40000);
  });

  // `updatedAt` ignored: 20.000 € nobody explains, beside the row that does.
  it('is not told when a row changed after the photo may explain it', () => {
    const { previous, current, assets, expenses } = buildStory();
    const changed = spend(`${DECEMBER}-30`, 'Notaio', 20000, { updatedAt: new Date('2027-01-02T10:00:00Z') });
    expect(kindsOf(measured(previous, { ...current, createdAt: new Date('2026-12-31T18:00:00Z') }, [...assets], [...expenses, changed]))).toEqual(['spending']);
  });

  // The trades of the past left out of the test: 200 units of a purchase of November, typed in December.
  it('is not told when a trade of an earlier month was typed after its photo', () => {
    const { previous, current, assets, expenses } = buildStory({ typed: { 'etf-mondo': 200 } });
    const trade = tradeOf('buy', '2026-11-29', 'etf-mondo', 200, 100, { createdAt: new Date('2026-12-02T10:00:00Z') });
    const photos = [{ ...previous, createdAt: new Date('2026-11-30T18:00:00Z') }, { ...current, createdAt: new Date('2026-12-31T18:00:00Z') }] as const;
    expect(kindsOf(measured(...photos, [...assets], [...expenses], undefined, [trade]))).toEqual([]);
    // Corrected in December: the account moved by the difference on that day.
    const corrected = { ...trade, createdAt: new Date('2026-11-29T10:00:00Z'), updatedAt: new Date('2026-12-05T10:00:00Z') };
    expect(kindsOf(measured(...photos, [...assets], [...expenses], undefined, [corrected]))).toEqual([]);
    // Corrected after both photos, it is the same trade in the two of them.
    const correctedLater = { ...trade, createdAt: new Date('2026-11-29T10:00:00Z'), updatedAt: new Date('2027-06-01T10:00:00Z') };
    expect(kindsOf(measured(...photos, [...assets], [...expenses], undefined, [correctedLater]))).toEqual(['unexplained']);
    // Typed after both photos, neither holds it: it explains nothing.
    const inNeither = { ...trade, createdAt: new Date('2027-01-05T10:00:00Z'), updatedAt: new Date('2027-01-05T10:00:00Z') };
    expect(kindsOf(measured(...photos, [...assets], [...expenses], undefined, [inNeither]))).toEqual(['unexplained']);
  });

  // `tracked` dropped: the month tells 16.000 € nobody recorded because nobody was recording.
  it('is not told before the first year of the cashflow', () => {
    expect(kindsOf({ ...story('typed-balance'), cashflowHistoryStartYear: 2027 })).toEqual([]);
  });

  // The Driver's `other` read alone: a sale reads −35.000 €.
  it('is empty on a sale, a payoff and a purchase', () => {
    expect(story('sale').drivers.other).toBe(-35000);
    for (const name of ['sale', 'sale-after-deposit', 'cash-payoff', 'instalment', 'purchase'] as const) {
      expect(detectMonthShocks(story(name)).parts.unexplained, name).toBe(0);
    }
  });
});

describe('a house bought in the month', () => {
  const CASA_NUOVA = [{ assetId: 'casa-nuova', name: 'Casa nuova' }];
  const purchasesOf = (input: MonthShockInput) => detectMonthShocks(input).purchases;

  it('is told beside the jolts, and is none of its own', () => {
    expect(detectMonthShocks(story('purchase-with-costs'))).toMatchObject({ shocks: [{ kind: 'spending', amount: 10000 }], purchases: CASA_NUOVA });
    expect(detectMonthShocks(story('purchase'))).toMatchObject({ shocks: [], purchases: CASA_NUOVA });
  });

  it('is told with no deposit before it, and when the transfer was paid in the year before', () => {
    const spec = purchaseSpec();
    expect(purchasesOf(buildStory({ ...spec, holdings: withHolding(spec.holdings!, 'casa-nuova', { quantity: 0 }), history: history(2500, 3000) }))).toEqual(CASA_NUOVA);
    expect(purchasesOf(buildStory({ ...spec, rows: ordinaryMonth(DECEMBER), typed: { ...spec.typed, 'casa-nuova': 140000, conto: -30000 } }))).toEqual(CASA_NUOVA);
  });

  // The loan's birth dropped: the deposit of a house still to buy reads as its purchase.
  it('needs the loan: a deposit alone is none', () => {
    const deposit = buildStory({ holdings: [...household(), property('casa-nuova', 'Casa nuova', 0)], rows: [...ordinaryMonth(DECEMBER), transferBetween(`${DECEMBER}-16`, 'conto', 'casa-nuova', 10000)] });
    expect(purchasesOf(deposit)).toEqual([]);
  });

  // SHOCK_PURCHASE_MIN_RISE dropped: works paid with a loan read as a purchase of the home.
  it('needs the value doubled: a loan for works on a house already owned is none', () => {
    const works = buildStory({
      holdings: [...household(), loan('mutuo-lavori', 'Mutuo lavori', 0, 'casa')],
      rows: [...ordinaryMonth(DECEMBER), transferBetween(`${DECEMBER}-16`, 'conto', 'casa', 10000)],
      typed: { casa: 50000, 'mutuo-lavori': 50000 },
    });
    expect(purchasesOf(works)).toEqual([]);
  });

  // The transfer dropped: a house of ten years ago, typed in today, is bought this month.
  it('needs a transfer onto it: a house typed in by hand with its mortgage is none', () => {
    const typedIn = buildStory({ holdings: [...household(), property('casa-nuova', 'Casa nuova', 0), loan('mutuo-nuovo', 'Mutuo nuovo', 0, 'casa-nuova')], typed: { 'casa-nuova': 150000, 'mutuo-nuovo': 110000 } });
    expect(purchasesOf(typedIn)).toEqual([]);
  });

  // The `marketByAsset` guard dropped: against a photo that lists no asset every mortgaged house is new.
  it('is never read against a photo that lists no asset, on a sale, nor in a month that is not read', () => {
    const { previous, current, assets, expenses } = story('purchase');
    expect(purchasesOf(measured({ ...previous, byAsset: [] }, current, [...assets], [...expenses]))).toEqual([]);
    expect(purchasesOf(story('sale'))).toEqual([]);
    expect(purchasesOf({ ...story('purchase'), previous: snapshotOf(2026, 10, previous.byAsset) })).toEqual([]);
  });
});

describe('the identity', () => {
  // `debtPrincipal` subtracted twice: `cash-payoff` misses 20.000 €.
  it.each(STORY_NAMES)('%s: the seven parts add up to the month’s change', (name) => {
    const { parts, netWorth } = detectMonthShocks(story(name));
    const total = parts.savings + parts.market - parts.taxes + parts.pension + parts.debtPrincipal + parts.properties + parts.unexplained;
    expect(total).toBeCloseTo(netWorth.delta, 2);
  });

  it('holds the tax withheld and the pension’s contributions too', () => {
    expect(detectMonthShocks(story('taxed-sale')).parts).toMatchObject({ taxes: 1560, unexplained: 0 });
    expect(detectMonthShocks(story('pension-paid-in')).parts).toMatchObject({ pension: 1500, market: 500, unexplained: 0 });
  });

  // `debtPrincipal` read from the rows on a residual market: the payoff shows in two parts, +20.000 and −20.000.
  it('names no principal in a month that is not measured: it is inside the residual market', () => {
    const input = story('cash-payoff');
    const unmeasured = { ...input, previous: { ...input.previous, byAsset: [] }, marketByAsset: null, drivers: { ...input.drivers, market: 20000, debtRepaid: 0, other: 0, isMarketMeasured: false } };
    expect(detectMonthShocks(unmeasured).parts).toMatchObject({ debtPrincipal: 0, properties: 0, unexplained: 0 });
  });
});

describe('a month that is not read', () => {
  // `isDummy` ignored: the fall of the dummy month is told.
  it('without a positive base, on a dummy snapshot, or on two months apart', () => {
    const fall = story('market-fall');
    const { previous, current } = fall;
    expect(detectMonthShocks({ ...fall, previous: { ...previous, totalNetWorth: 0 } })).toMatchObject({ skipped: 'no-base', shocks: [] });
    expect(detectMonthShocks({ ...fall, previous: { ...previous, isDummy: true } })).toMatchObject({ skipped: 'dummy', shocks: [] });
    expect(detectMonthShocks({ ...fall, current: { ...current, isDummy: true } })).toMatchObject({ skipped: 'dummy', shocks: [] });
    expect(detectMonthShocks({ ...fall, previous: snapshotOf(2026, 10, previous.byAsset) })).toMatchObject({ skipped: 'gap', shocks: [] });
  });
});

describe('the jolts of one month together', () => {
  // Sorted ascending: the market comes first.
  it('are ordered by size', () => {
    expect(shocksOf(story('two-jolts')).map((shock) => [shock.kind, shock.amount])).toEqual([['spending', 10000], ['market', -9600]]);
  });

  it('are three at most, the largest', () => {
    const four = buildStory({
      holdings: [...household(), property('garage', 'Garage', 40000), loan('prestito', 'Prestito', 20000, 'garage')],
      rows: [...spending(12500), earn(`${DECEMBER}-20`, 'Eredità', 14000)],
      prices: { 'etf-mondo': 0.92, 'etf-europa': 0.92 },
      typed: { garage: 11000 },
    });
    expect(shocksOf(four).map((shock) => [shock.kind, shock.amount])).toEqual([['income', 14000], ['property', 11000], ['spending', 10000]]);
  });
});

/**
 * The public DEMO account, as documents (2026-12-07) — pure: no Firebase, no network, no clock but
 * the `now` it is given. `scripts/seedDemoAccount.mts` writes what this builds; `__tests__/demoAccountSeed.test.ts`
 * holds it against the app's own rules (the targets' validation, Allocazione's engine, the ledger's replay,
 * the snapshot's totals).
 *
 * WHAT IS REAL AND WHAT IS NOT. The instruments are real and listed (ISIN, ticker and, for the three
 * BTPs, coupon and dates read on Borsa Italiana's public pages on 2026-12-07): the daily price job
 * keeps quoting them. Every AMOUNT is invented and round — 170.000 € invested and 30.000 € on two
 * accounts, a salary, a rent — and belongs to nobody: nothing of a real account is here.
 *
 * THE PLAN is one allocation in three levels, written as the app measures it: EXPOSURE. A fund that
 * invests 90% in equities and 60% in bond futures counts 90 in Azioni and 60 in Obbligazioni, so the
 * classes sum to 104 with it at 8% of the money (`DEMO_MONEY_PLAN` is the same plan as money, classes
 * summing 100; the test proves the one is the other through `readTargetsAsExposure`). The reserve is a
 * fixed 30.000 €.
 *
 * THE PORTFOLIO is slightly OFF the plan on purpose (`drift`): crypto above, single bonds below, so
 * Bilanciamento, Versa and the optimizer have something to propose.
 *
 * THE HISTORY is thirteen months back from `now`: an opening position (a baseline, as the ledger's
 * migration writes it), a second purchase five months ago paid from the deposit account, twelve past
 * month-end snapshots and the running month's, and a cashflow whose savings are what moved the
 * current account. Deterministic: the same `now` and prices give the same documents.
 *
 * THE CALENDAR is the ITALIAN one, as the app's: the running month, the snapshots' ids and «today»
 * are read from `getItalyDateIso(now)`, so a seed run at half past midnight of the 1st in Rome
 * (still the day before in UTC) opens the new month, with its salary.
 *
 * THE COUPONS. Each BTP has the coupons of the months it was held — cashed, each with its income row —
 * and the next one to come, written as `createDividend` writes an automatic coupon (same fields, same
 * deterministic id). The daily job only ADVANCES a chain that exists: with no row here the bonds
 * would never pay.
 */
import { buildDerivedAssetFields, replayTransactions } from '../lib/utils/assetTransactionUtils';
import { buildCouponNote, resolveCoupon } from '../lib/utils/couponUtils';
import { getItalyDateIso } from '../lib/utils/dateHelpers';
import type { AssetAllocationTarget } from '../types/assets';
import type { AssetTransaction } from '../types/assetTransactions';

// ── The plan ─────────────────────────────────────────────────────────────────────────────────────

/** What is invested and what stays on the accounts, in euro: the demo's 200.000. */
export const DEMO_INVESTED_EUR = 170_000;
export const DEMO_RESERVE_EUR = 30_000;

const NTSG_SLEEVE = 'Efficiente 90/60';
/** Where the fund's bond futures land in Obbligazioni: a sub-category of their own. */
const NTSG_BOND_SLEEVE = 'Treasury USA (90/60)';

const flat = { enabled: false, categories: [] as string[] };
const sleeves = (...categories: string[]) => ({ enabled: true, categories });

/** The plan as MONEY: classes summing 100, the 90/60 fund at what it costs. Never written — the test converts it. */
export const DEMO_MONEY_PLAN: AssetAllocationTarget = {
  equity: {
    targetPercentage: 40,
    subCategoryConfig: sleeves('All World', 'Azioni Singole', 'Fattoriali', NTSG_SLEEVE, 'Small Cap Value'),
    subTargets: {
      'All World': { targetPercentage: 40, instrument: 'IE000VAHT5T0' },
      'Azioni Singole': { targetPercentage: 5, instrument: 'IT0005013013' },
      Fattoriali: {
        targetPercentage: 20,
        specificAssetsEnabled: true,
        specificAssets: [
          { name: 'Value', targetPercentage: 34, instrument: 'IE00BP3QZB59' },
          { name: 'Momentum', targetPercentage: 33, instrument: 'IE00BP3QZ825' },
          { name: 'Quality', targetPercentage: 33, instrument: 'IE00BP3QZ601' },
        ],
      },
      [NTSG_SLEEVE]: { targetPercentage: 20, instrument: 'IE00077IIPQ8' },
      'Small Cap Value': { targetPercentage: 15, instrument: 'IE0003R87OG3' },
    },
  },
  bonds: {
    targetPercentage: 20,
    subCategoryConfig: sleeves('Bond Singoli', 'ETF breve termine', 'Inflation Linked'),
    subTargets: {
      'Bond Singoli': {
        targetPercentage: 70,
        specificAssetsEnabled: true,
        specificAssets: [
          { name: 'BTP 2029', targetPercentage: 34, instrument: 'IT0005566408' },
          { name: 'BTP 2030', targetPercentage: 33, instrument: 'IT0005561888' },
          { name: 'BTP 2033', targetPercentage: 33, instrument: 'IT0005544082' },
        ],
      },
      'ETF breve termine': { targetPercentage: 15, instrument: 'IE00B3VTMJ91' },
      'Inflation Linked': { targetPercentage: 15, instrument: 'IE00B0M62X26' },
    },
  },
  commodity: {
    targetPercentage: 10,
    subCategoryConfig: sleeves('Agricoli', 'Energia', 'Industriali', 'Metalli Preziosi'),
    subTargets: {
      Agricoli: { targetPercentage: 10, instrument: 'GB00B15KYH63' },
      Energia: { targetPercentage: 10, instrument: 'GB00B15KYB02' },
      Industriali: { targetPercentage: 15, instrument: 'GB00B15KYG56' },
      'Metalli Preziosi': { targetPercentage: 65, instrument: 'JE00B1VS3W29' },
    },
  },
  crypto: {
    targetPercentage: 10,
    subCategoryConfig: sleeves('Bitcoin', 'Ethereum'),
    subTargets: {
      Bitcoin: { targetPercentage: 80, instrument: 'GB00BJYDH287' },
      Ethereum: { targetPercentage: 20, instrument: 'GB00BLD4ZM24' },
    },
  },
  trendFollowing: { targetPercentage: 15, instrument: 'LU2951555403', subCategoryConfig: flat },
  carry: { targetPercentage: 5, instrument: 'IE000IIHLZL0', subCategoryConfig: flat },
  cash: { targetPercentage: 0, useFixedAmount: true, fixedAmount: DEMO_RESERVE_EUR, subCategoryConfig: flat },
};

/**
 * The plan as EXPOSURE — what the seed writes. The fund's 8% of the money is 7,2 of equities and 4,8
 * of bonds: Azioni 40 − 8 + 7,2 = 39,2 · Obbligazioni 20 + 4,8 = 24,8 · the classes sum 104.
 * `__tests__/demoAccountSeed.test.ts` proves it equal to `readTargetsAsExposure(DEMO_MONEY_PLAN, assets)`.
 */
export const DEMO_TARGETS: AssetAllocationTarget = {
  ...DEMO_MONEY_PLAN,
  equity: {
    ...DEMO_MONEY_PLAN.equity,
    targetPercentage: 39.2,
    subTargets: {
      'All World': { targetPercentage: 40.81, instrument: 'IE000VAHT5T0' },
      'Azioni Singole': { targetPercentage: 5.1, instrument: 'IT0005013013' },
      Fattoriali: { ...(DEMO_MONEY_PLAN.equity.subTargets!.Fattoriali as object), targetPercentage: 20.41 },
      [NTSG_SLEEVE]: { targetPercentage: 18.37, instrument: 'IE00077IIPQ8' },
      'Small Cap Value': { targetPercentage: 15.31, instrument: 'IE0003R87OG3' },
    },
  },
  bonds: {
    ...DEMO_MONEY_PLAN.bonds,
    targetPercentage: 24.8,
    subCategoryConfig: sleeves('Bond Singoli', 'ETF breve termine', 'Inflation Linked', NTSG_BOND_SLEEVE),
    subTargets: {
      'Bond Singoli': { ...(DEMO_MONEY_PLAN.bonds.subTargets!['Bond Singoli'] as object), targetPercentage: 56.45 },
      'ETF breve termine': { targetPercentage: 12.1, instrument: 'IE00B3VTMJ91' },
      'Inflation Linked': { targetPercentage: 12.1, instrument: 'IE00B0M62X26' },
      [NTSG_BOND_SLEEVE]: 19.35,
    },
  },
};

// ── The instruments ──────────────────────────────────────────────────────────────────────────────

export interface DemoInstrument {
  key: string;
  ticker: string;
  isin: string;
  /** The name until the seed reads the quote's own. */
  label: string;
  type: 'etf' | 'stock' | 'bond' | 'commodity' | 'crypto';
  assetClass: string;
  subCategory?: string;
  /** Its share of the invested money ON THE PLAN, in %: the column sums 100. */
  planPct: number;
  /** How far from the plan the demo holds it (1 = on the plan). */
  drift: number;
  /** The public quote of 2026-12-07, rounded — a bond's in % of par. The seed replaces it with the day's. */
  refPrice: number;
  /** The price thirteen months before, as a share of today's: invented. */
  openFactor: number;
  composition?: Array<{ assetClass: string; percentage: number; subCategory?: string }>;
  leverageRatio?: number;
  /**
   * `issueDate` is the coupon ANCHOR, as `BondDetails` means it («first coupon = issueDate + 1 period»):
   * a coupon day of the bond, not the day of its auction — or every coupon would fall on a wrong day.
   */
  bond?: { couponRate: number; issueDate: string; maturityDate: string };
}

const etf = (key: string, ticker: string, isin: string, label: string, assetClass: string, subCategory: string | undefined, planPct: number, refPrice: number, openFactor: number, drift = 1): DemoInstrument =>
  ({ key, ticker, isin, label, type: 'etf', assetClass, ...(subCategory ? { subCategory } : {}), planPct, drift, refPrice, openFactor });

const btp = (key: string, isin: string, label: string, planPct: number, refPrice: number, couponRate: number, issueDate: string, maturityDate: string): DemoInstrument =>
  ({ key, ticker: key.toUpperCase(), isin, label, type: 'bond', assetClass: 'bonds', subCategory: 'Bond Singoli', planPct, drift: 0.8, refPrice, openFactor: 0.985, bond: { couponRate, issueDate, maturityDate } });

export const DEMO_INSTRUMENTS: DemoInstrument[] = [
  etf('vall', 'VALL-ETFP.MI', 'IE000VAHT5T0', 'ETF azionario globale', 'equity', 'All World', 16, 4.32, 0.9, 1.06),
  { ...etf('zest', 'ZEST.MI', 'IT0005013013', 'Zest', 'equity', 'Azioni Singole', 2, 0.11, 1.12), type: 'stock' },
  etf('iwvl', 'IWVL.MI', 'IE00BP3QZB59', 'Value', 'equity', 'Fattoriali', 2.72, 69.2, 0.88),
  etf('iwmo', 'IWMO.MI', 'IE00BP3QZ825', 'Momentum', 'equity', 'Fattoriali', 2.64, 93.2, 0.86),
  etf('iwqu', 'IWQU.MI', 'IE00BP3QZ601', 'Quality', 'equity', 'Fattoriali', 2.64, 80.1, 0.92),
  {
    ...etf('ntsg', 'NTSG-ETFP.MI', 'IE00077IIPQ8', 'ETF 90/60 azioni e obbligazioni', 'equity', NTSG_SLEEVE, 8, 29.2, 0.89),
    // 90 of equities and 60 of bond futures per 100 € invested, as the form stores it: shares summing
    // 100 with ONE leverage (lib/utils/compositionExposure.ts).
    composition: [
      { assetClass: 'equity', percentage: 60, subCategory: NTSG_SLEEVE },
      { assetClass: 'bonds', percentage: 40, subCategory: NTSG_BOND_SLEEVE },
    ],
    leverageRatio: 1.5,
  },
  etf('avws', 'AVWS.DE', 'IE0003R87OG3', 'Small Cap Value', 'equity', 'Small Cap Value', 6, 25.45, 0.91),
  btp('btp-fb29', 'IT0005566408', 'BTP 4,10% 01/02/2029', 4.76, 101.9, 4.1, '2023-08-01', '2029-02-01'),
  btp('btp-nv30', 'IT0005561888', 'BTP 4,00% 15/11/2030', 4.62, 101.6, 4, '2023-05-15', '2030-11-15'),
  btp('btp-nv33', 'IT0005544082', 'BTP 4,35% 01/11/2033', 4.62, 102.7, 4.35, '2023-05-01', '2033-11-01'),
  etf('csbge3', 'CSBGE3.MI', 'IE00B3VTMJ91', 'ETF titoli di Stato 1-3 anni', 'bonds', 'ETF breve termine', 3, 117.1, 0.975),
  etf('ibci', 'IBCI.MI', 'IE00B0M62X26', 'ETF inflation linked', 'bonds', 'Inflation Linked', 3, 233.6, 0.97),
  { ...etf('aiga', 'AIGA.MI', 'GB00B15KYH63', 'ETC agricoli', 'commodity', 'Agricoli', 1, 5.86, 1.04), type: 'commodity' },
  { ...etf('aige', 'AIGE.MI', 'GB00B15KYB02', 'ETC energia', 'commodity', 'Energia', 1, 5.04, 1.08), type: 'commodity' },
  { ...etf('aigi', 'AIGI.MI', 'GB00B15KYG56', 'ETC metalli industriali', 'commodity', 'Industriali', 1.5, 16.09, 0.93), type: 'commodity' },
  { ...etf('phpm', 'PHPM.MI', 'JE00B1VS3W29', 'ETC metalli preziosi', 'commodity', 'Metalli Preziosi', 6.5, 200.7, 0.8), type: 'commodity' },
  { ...etf('wbtc', 'WBTC-ETFP.MI', 'GB00BJYDH287', 'ETP Bitcoin', 'crypto', 'Bitcoin', 8, 10.39, 0.7, 1.35), type: 'crypto' },
  { ...etf('ethe', 'ETHE.MI', 'GB00BLD4ZM24', 'ETP Ethereum', 'crypto', 'Ethereum', 2, 41.13, 0.78, 1.2), type: 'crypto' },
  etf('dbmfe', 'DBMFE.PA', 'LU2951555403', 'ETF managed futures', 'trendFollowing', undefined, 15, 133.2, 0.96, 0.93),
  etf('comn', 'COMN.MI', 'IE000IIHLZL0', 'ETF commodity carry', 'carry', undefined, 5, 9.1, 0.95),
];

/** The two accounts today: their sum is the reserve. */
const ACCOUNTS = [
  { key: 'conto-corrente', name: 'Conto corrente', subCategory: 'Conto Corrente', balance: 20_000 },
  { key: 'conto-deposito', name: 'Conto deposito', subCategory: 'Conto Deposito', balance: 10_000 },
] as const;
const DEPOSIT_ACCOUNT_ID = 'demo-conto-deposito';

// ── The calendar ─────────────────────────────────────────────────────────────────────────────────

/** Months of history before the running one. */
export const DEMO_HISTORY_MONTHS = 12;
/** The opening position: the 15th, thirteen months back. */
const OPENING_OFFSET = -13;
/** The second purchase: the 10th, five months back. */
const SECOND_BUY_OFFSET = -5;
/** The share of each instrument bought then (bonds are bought once). */
const SECOND_BUY_SHARE = 0.15;

interface Month {
  year: number;
  /** 0-based. */
  month: number;
}
/** The month `offset` months from the ITALIAN month of `now`. */
const monthAt = (now: Date, offset: number): Month => {
  const [year, month] = getItalyDateIso(now).split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1 + offset, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
};
/** 11:00 UTC: the same Italian calendar day in every timezone the seed may run in. */
const dayOf = (m: Month, day: number) => new Date(Date.UTC(m.year, m.month, day, 11));
/** The Italian day of a date built by `dayOf`, as `YYYY-MM-DD`. */
const isoOf = (m: Month, day: number) => `${monthKey(m)}-${String(day).padStart(2, '0')}`;
/** A row of today written before 12:00 Italian: its moment is `now`, never a time still to come. */
const notAfter = (date: Date, now: Date) => (date.getTime() > now.getTime() ? now : date);
const lastDayOf = (m: Month) => new Date(Date.UTC(m.year, m.month + 1, 0)).getUTCDate();
const monthKey = (m: Month) => `${m.year}-${String(m.month + 1).padStart(2, '0')}`;

const round = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals;
const cents = (value: number) => round(value, 2);

// ── Prices ───────────────────────────────────────────────────────────────────────────────────────

export interface DemoQuote {
  /** Per unit; a bond's in % of par, as Borsa Italiana quotes it. */
  price: number;
  name?: string;
  quotedAt?: Date;
}

/** Euro per unit: a bond's unit is 1 € of nominal, so its quote is divided by 100. */
const unitPrice = (instrument: DemoInstrument, quote: number) => (instrument.bond ? round(quote / 100, 5) : round(quote, 4));

/**
 * The invented price of `offset` months ago as a share of today's: from `openFactor` thirteen months
 * back to 1 today, with a wobble that differs by instrument and month and is zero at both ends.
 */
function pastFactor(instrument: DemoInstrument, index: number, offset: number): number {
  const t = (offset - OPENING_OFFSET) / -OPENING_OFFSET;
  const k = -offset;
  const wobble = (((k * k * 5 + index * 7 + k * 3) % 11) - 5) / 5;
  const amplitude = Math.abs(1 - instrument.openFactor) * 0.35 + 0.01;
  return instrument.openFactor + (1 - instrument.openFactor) * t + amplitude * wobble * 4 * t * (1 - t);
}

// ── The door ──

/**
 * The life of a Firebase ID token, and five minutes over it: a token minted before the claim carries no
 * claim until it dies, and `firestore.rules` read the token.
 */
export const DEMO_DOOR_MS = 65 * 60 * 1000;

/** `closed`: every live token carries the claim. `closing`: until then one may not. `open`: the claim is to set. */
export type DemoDoor = { state: 'closed' } | { state: 'closing'; until: Date } | { state: 'open' };

/**
 * Whether a production write may replace the demo's data. The seed revokes the refresh tokens and THEN
 * sets the claim, so `tokensValidAfterTime` (Firebase Auth's, a UTC string) is never later than the
 * claim by more than the margin: a run that died between the two left no claim, and reads `open` again.
 */
export function readDemoDoor(input: { production: boolean; hasClaim: boolean; tokensValidAfterTime?: string | null; now: Date }): DemoDoor {
  if (!input.production) return { state: 'closed' };
  if (!input.hasClaim) return { state: 'open' };
  const revokedAt = input.tokensValidAfterTime ? new Date(input.tokensValidAfterTime) : null;
  if (!revokedAt || Number.isNaN(revokedAt.getTime())) return { state: 'open' };
  const until = new Date(revokedAt.getTime() + DEMO_DOOR_MS);
  return until.getTime() <= input.now.getTime() ? { state: 'closed' } : { state: 'closing', until };
}

// ── The build ────────────────────────────────────────────────────────────────────────────────────

type Doc = Record<string, unknown>;

export interface DemoAccount {
  user: Doc;
  settings: Doc;
  assets: Array<{ id: string; data: Doc }>;
  trades: Array<{ id: string; data: Doc }>;
  ledgerMeta: Doc;
  categories: Array<{ id: string; data: Doc }>;
  expenses: Array<{ id: string; data: Doc }>;
  /** The bonds' coupons: the cashed ones (each with its income row in `expenses`) and the next to come. */
  dividends: Array<{ id: string; data: Doc }>;
  snapshots: Array<{ id: string; data: Doc }>;
}

export interface DemoAccountInput {
  uid: string;
  email: string;
  now: Date;
  /** The day's quotes by instrument key; without one, the instrument's `refPrice` and `label`. */
  quotes?: Record<string, DemoQuote>;
}

/**
 * The two spending types mean NECESSITY, not cadence (doc/guide/cashflow.md § Expense Sign Convention):
 * `fixed` is «Spese Necessarie» (rent, utilities, groceries, transport), `variable` «Spese Non
 * Necessarie» (subscriptions, eating out, leisure).
 */
const CATEGORIES = [
  { key: 'stipendio', name: 'Stipendio', type: 'income' },
  { key: 'cedole', name: 'Cedole e dividendi', type: 'income' },
  { key: 'affitto', name: 'Affitto', type: 'fixed' },
  { key: 'bollette', name: 'Bollette', type: 'fixed' },
  { key: 'spesa', name: 'Spesa alimentare', type: 'fixed' },
  { key: 'trasporti', name: 'Trasporti', type: 'fixed' },
  { key: 'abbonamenti', name: 'Abbonamenti', type: 'variable' },
  { key: 'ristoranti', name: 'Ristoranti', type: 'variable' },
  { key: 'svago', name: 'Svago e viaggi', type: 'variable' },
] as const;
const COUPON_CATEGORY_ID = 'demo-cat-cedole';
/** The tax on a government bond's coupon, and the app's own name of the frequency. */
const BTP_TAX_RATE = 12.5;
const BTP_FREQUENCY = 'semiannual' as const;
type CategoryKey = (typeof CATEGORIES)[number]['key'];

/** One month of invented cashflow, by its distance from the running month: [category, day, signed amount, slug]. */
function monthRows(k: number): Array<[Exclude<CategoryKey, 'cedole'>, number, number, string]> {
  const wave = (seed: number, steps: number) => (k * k * seed + k * 3) % steps;
  return [
    // On the 1st: whatever day the seed runs, the running month already has its income — a visitor
    // never opens on «nessuna entrata finora».
    ['stipendio', 1, 3200, 'stipendio'],
    ['affitto', 3, -900, 'affitto'],
    ['bollette', 12, -(130 + wave(7, 5) * 10), 'bollette'],
    ['abbonamenti', 15, -40, 'abbonamenti'],
    ['spesa', 4, -(95 + wave(3, 4) * 10), 'spesa-1'],
    ['spesa', 11, -(100 + wave(5, 3) * 10), 'spesa-2'],
    ['spesa', 18, -(90 + wave(11, 4) * 10), 'spesa-3'],
    ['spesa', 25, -(105 + wave(13, 3) * 10), 'spesa-4'],
    ['ristoranti', 9, -(45 + wave(17, 4) * 10), 'ristoranti-1'],
    ['ristoranti', 22, -(55 + wave(19, 4) * 10), 'ristoranti-2'],
    ['trasporti', 6, -90, 'trasporti'],
    ['svago', 20, -(120 + wave(23, 6) * 40), 'svago'],
  ];
}

export function buildDemoAccount(input: DemoAccountInput): DemoAccount {
  const { uid, email, now } = input;
  const owned = () => ({ userId: uid });
  const openingDate = dayOf(monthAt(now, OPENING_OFFSET), 15);
  const secondBuyDate = dayOf(monthAt(now, SECOND_BUY_OFFSET), 10);

  // ── Instruments: what the plan and the drift say each is worth today, as whole units ──
  const driftSum = DEMO_INSTRUMENTS.reduce((sum, instrument) => sum + instrument.planPct * instrument.drift, 0);
  const positions = DEMO_INSTRUMENTS.map((instrument, index) => {
    const quote = input.quotes?.[instrument.key];
    const price = unitPrice(instrument, quote?.price ?? instrument.refPrice);
    const valueEur = (DEMO_INVESTED_EUR * instrument.planPct * instrument.drift) / driftSum;
    // A government bond is bought in lots of 1.000 € of nominal; everything else in whole units.
    const quantity = instrument.bond ? Math.max(1000, Math.round(valueEur / price / 1000) * 1000) : Math.max(1, Math.round(valueEur / price));
    const secondQuantity = instrument.bond ? 0 : Math.round(quantity * SECOND_BUY_SHARE);
    const decimals = instrument.bond ? 5 : 4;
    return {
      instrument,
      index,
      id: `demo-${instrument.key}`,
      name: quote?.name?.trim() || instrument.label,
      price,
      quotedAt: quote?.quotedAt,
      quantity,
      openingQuantity: quantity - secondQuantity,
      secondQuantity,
      openingPrice: round(price * instrument.openFactor, decimals),
      secondPrice: round(price * pastFactor(instrument, index, SECOND_BUY_OFFSET), decimals),
      priceAt: (offset: number) => (offset === 0 ? price : round(price * pastFactor(instrument, index, offset), decimals)),
    };
  });

  // ── The ledger: an opening position, then one purchase from the deposit account ──
  const trades: DemoAccount['trades'] = [];
  const tradesOf = new Map<string, AssetTransaction[]>();
  for (const position of positions) {
    const rows: Array<{ id: string; data: Doc }> = [
      {
        id: `baseline-${position.id}`,
        data: {
          ...owned(), assetId: position.id, type: 'buy', isBaseline: true, date: openingDate, quantity: position.openingQuantity,
          pricePerUnit: position.openingPrice, priceEur: position.openingPrice, note: 'Posizione iniziale', createdAt: openingDate, updatedAt: openingDate,
        },
      },
    ];
    if (position.secondQuantity > 0) {
      rows.push({
        id: `demo-buy-${position.instrument.key}`,
        data: {
          ...owned(), assetId: position.id, type: 'buy', date: secondBuyDate, quantity: position.secondQuantity,
          pricePerUnit: position.secondPrice, priceEur: position.secondPrice, linkedCashAssetId: DEPOSIT_ACCOUNT_ID, createdAt: secondBuyDate, updatedAt: secondBuyDate,
        },
      });
    }
    trades.push(...rows);
    tradesOf.set(position.id, rows.map((row) => ({ id: row.id, ...row.data }) as unknown as AssetTransaction));
  }
  const secondBuysEur = cents(positions.reduce((sum, position) => sum + position.secondQuantity * position.secondPrice, 0));

  // ── Assets: the quantity and the two averages are the ledger's own projection ──
  const assets: DemoAccount['assets'] = positions.map((position) => {
    const { instrument } = position;
    const derived = buildDerivedAssetFields(replayTransactions(tradesOf.get(position.id)!));
    return {
      id: position.id,
      data: {
        ...owned(),
        ticker: instrument.ticker,
        name: position.name,
        type: instrument.type,
        assetClass: instrument.assetClass,
        ...(instrument.subCategory ? { subCategory: instrument.subCategory } : {}),
        currency: 'EUR',
        isin: instrument.isin,
        quantity: derived.quantity,
        averageCost: derived.averageCost,
        averageCostEur: derived.averageCostEur,
        fiscalAverageCostEur: derived.fiscalAverageCostEur,
        currentPrice: position.price,
        ...(instrument.composition ? { composition: instrument.composition, leverageRatio: instrument.leverageRatio } : {}),
        ...(instrument.bond
          ? {
              taxRate: BTP_TAX_RATE,
              bondDetails: {
                couponRate: instrument.bond.couponRate,
                couponFrequency: BTP_FREQUENCY,
                issueDate: new Date(`${instrument.bond.issueDate}T11:00:00.000Z`),
                maturityDate: new Date(`${instrument.bond.maturityDate}T11:00:00.000Z`),
              },
            }
          : {}),
        holdingStartDate: openingDate,
        lastPriceUpdate: now,
        ...(position.quotedAt ? { lastQuoteAt: position.quotedAt } : {}),
        createdAt: openingDate,
        updatedAt: now,
      },
    };
  });
  for (const account of ACCOUNTS) {
    assets.push({
      id: `demo-${account.key}`,
      data: {
        ...owned(), ticker: '', name: account.name, type: 'cash', assetClass: 'cash', subCategory: account.subCategory, currency: 'EUR',
        quantity: account.balance, currentPrice: 1, lastPriceUpdate: now, createdAt: openingDate, updatedAt: now,
      },
    });
  }

  // ── Cashflow: thirteen months, the running one up to today ──
  const categories: DemoAccount['categories'] = CATEGORIES.map((category) => ({
    id: `demo-cat-${category.key}`,
    data: { ...owned(), name: category.name, type: category.type, subCategories: [], createdAt: openingDate, updatedAt: openingDate },
  }));
  const categoryOf = new Map(CATEGORIES.map((category) => [category.key, category]));
  const expenses: DemoAccount['expenses'] = [];
  /** Net cashflow by month offset: what the current account gained that month. */
  const netOf = new Map<number, number>();
  const todayIso = getItalyDateIso(now);
  const thisMonth = monthAt(now, 0);
  for (let offset = -DEMO_HISTORY_MONTHS; offset <= 0; offset++) {
    const month = monthAt(now, offset);
    for (const [key, day, amount, slug] of monthRows(-offset)) {
      const dayInMonth = Math.min(day, lastDayOf(month));
      // By the Italian DAY, not by the moment: the salary of the 1st is in from the first minute of the 1st.
      if (isoOf(month, dayInMonth) > todayIso) continue;
      const date = notAfter(dayOf(month, dayInMonth), now);
      const category = categoryOf.get(key)!;
      expenses.push({
        id: `demo-exp-${monthKey(month)}-${slug}`,
        data: { ...owned(), type: category.type, categoryId: `demo-cat-${key}`, categoryName: category.name, amount, currency: 'EUR', date, createdAt: date, updatedAt: date },
      });
      netOf.set(offset, (netOf.get(offset) ?? 0) + amount);
    }
  }

  // ── Coupons: every coupon day after the opening, up to the first one still to come ──
  const dividends: DemoAccount['dividends'] = [];
  const openingIso = getItalyDateIso(openingDate);
  const couponCategory = categoryOf.get('cedole')!;
  for (const position of positions) {
    const { bond } = position.instrument;
    if (!bond) continue;
    const asset = assets.find((row) => row.id === position.id)!.data as { averageCost: number; bondDetails: Parameters<typeof resolveCoupon>[1] };
    const [anchorYear, anchorMonth, anchorDay] = bond.issueDate.split('-').map(Number);
    for (let period = 1; ; period++) {
      const date = new Date(Date.UTC(anchorYear, anchorMonth - 1 + period * 6, anchorDay, 11));
      const iso = getItalyDateIso(date);
      if (iso > bond.maturityDate) break;
      // Bought on the opening day: the coupon of that day went to the seller.
      if (iso <= openingIso) continue;
      const cashed = iso <= todayIso;
      // Per euro of nominal (the demo's bonds are counted in euro of nominal: nominalValue 1).
      const resolved = resolveCoupon(date, asset.bondDetails, 1);
      const grossAmount = cents(resolved.perShare * position.quantity);
      const taxAmount = cents((grossAmount * BTP_TAX_RATE) / 100);
      const netAmount = cents(grossAmount - taxAmount);
      const paidAt = notAfter(date, now);
      const expenseId = `demo-exp-${iso}-cedola-${position.instrument.key}`;
      dividends.push({
        // `buildDeterministicDividendId` of lib/services/dividendService.ts: the job that advances the chain looks for it.
        id: `${position.id}_${iso}_coupon`,
        data: {
          ...owned(), assetId: position.id, assetTicker: position.instrument.ticker, assetName: position.name, assetIsin: position.instrument.isin,
          exDate: date, paymentDate: date, dividendPerShare: resolved.perShare, quantity: position.quantity, grossAmount, taxAmount, netAmount,
          currency: 'EUR', dividendType: 'coupon', notes: buildCouponNote(resolved, BTP_FREQUENCY), isAutoGenerated: true, isProvisional: false,
          costPerShare: asset.averageCost, ...(cashed ? { expenseId } : {}), createdAt: openingDate, updatedAt: cashed ? paidAt : openingDate,
        },
      });
      if (!cashed) break;
      // Its income, as `createExpenseFromDividend` writes it on the payment day.
      expenses.push({
        id: expenseId,
        data: {
          ...owned(), type: couponCategory.type, categoryId: COUPON_CATEGORY_ID, categoryName: couponCategory.name, amount: netAmount, currency: 'EUR', date,
          notes: `Dividendo ${position.instrument.ticker} - ${position.name} | ${buildCouponNote(resolved, BTP_FREQUENCY)}`, createdAt: paidAt, updatedAt: paidAt,
        },
      });
      const offset = (date.getUTCFullYear() - thisMonth.year) * 12 + (date.getUTCMonth() - thisMonth.month);
      netOf.set(offset, (netOf.get(offset) ?? 0) + netAmount);
    }
  }

  // ── Snapshots: twelve past month-ends and the running month ──
  const accountBalanceAt = (key: (typeof ACCOUNTS)[number]['key'], offset: number): number => {
    const today = ACCOUNTS.find((account) => account.key === key)!.balance;
    if (key === 'conto-deposito') return offset < SECOND_BUY_OFFSET ? cents(today + secondBuysEur) : today;
    let balance = today;
    for (let later = offset + 1; later <= 0; later++) balance -= netOf.get(later) ?? 0;
    return cents(balance);
  };
  const snapshots: DemoAccount['snapshots'] = [];
  for (let offset = -DEMO_HISTORY_MONTHS; offset <= 0; offset++) {
    const month = monthAt(now, offset);
    const byAssetClass: Record<string, number> = {};
    const add = (assetClass: string, value: number) => {
      byAssetClass[assetClass] = cents((byAssetClass[assetClass] ?? 0) + value);
    };
    const byAsset: Array<Doc & { totalValue: number }> = [];
    for (const position of positions) {
      const quantity = position.openingQuantity + (offset >= SECOND_BUY_OFFSET ? position.secondQuantity : 0);
      const price = position.priceAt(offset);
      const totalValue = cents(quantity * price);
      byAsset.push({ assetId: position.id, ticker: position.instrument.ticker, name: position.name, quantity, price, totalValue });
      // The split by class is of the MONEY, as the snapshot job does it: a composite by its shares, no leverage.
      const legs = position.instrument.composition ?? [{ assetClass: position.instrument.assetClass, percentage: 100 }];
      for (const leg of legs) add(leg.assetClass, (totalValue * leg.percentage) / 100);
    }
    for (const account of ACCOUNTS) {
      const balance = accountBalanceAt(account.key, offset);
      byAsset.push({ assetId: `demo-${account.key}`, ticker: '', name: account.name, quantity: balance, price: 1, totalValue: balance });
      add('cash', balance);
    }
    const total = cents(byAsset.reduce((sum, row) => sum + row.totalValue, 0));
    snapshots.push({
      id: `${uid}-${month.year}-${month.month + 1}`,
      data: {
        ...owned(),
        year: month.year,
        month: month.month + 1,
        totalNetWorth: total,
        liquidNetWorth: total,
        illiquidNetWorth: 0,
        fireNetWorth: total,
        byAssetClass,
        byAsset,
        pension: { totalValue: 0, byAssetClass: {} },
        assetAllocation: Object.fromEntries(Object.entries(byAssetClass).map(([assetClass, value]) => [assetClass, total > 0 ? (value / total) * 100 : 0])),
        createdAt: offset === 0 ? now : dayOf(month, lastDayOf(month)),
      },
    });
  }

  return {
    user: { email, displayName: 'Demo', createdAt: openingDate },
    settings: {
      ...owned(),
      targets: DEMO_TARGETS,
      laborIncomeCategoryIds: ['demo-cat-stipendio'],
      // Where the daily job books a coupon when it is paid — and where the cashed ones already are.
      dividendIncomeCategoryId: COUPON_CATEGORY_ID,
      // The formula stays off: the two classes are the plan's, not an age's.
      autoCalculateEquityBonds: false,
      userAge: 35,
      withdrawalRate: 4,
      plannedAnnualExpenses: 24_000,
    },
    assets,
    trades,
    ledgerMeta: { ...owned(), migratedAt: openingDate, baselineDate: openingDate, migratedAssetCount: positions.length, createdAt: openingDate, updatedAt: openingDate },
    categories,
    expenses,
    dividends,
    snapshots,
  };
}

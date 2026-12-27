import type { PensionFundDetails } from './pension';
import type { RealEstateCostDefault } from './realEstateOperation';
import type { RiskFreeMode } from '@/lib/utils/riskFreeRate';

/** One asset moved by a scheduled effect (lib/utils/scheduledAssetEffects.ts). */
export interface ScheduledAssetDelta {
  assetId: string;
  /** Added to the asset's `quantity`: a loan's debt rises with a positive one. */
  signedDelta: number;
}

/** Deltas that land together on a day: what a Compravendita dated ahead leaves on its property. */
export interface ScheduledAssetEffect {
  /** The Italian day it lands on, `YYYY-MM-DD`. */
  dateIso: string;
  deltas: ScheduledAssetDelta[];
  /** Assets that must still exist for the effect to land, beyond the ones it moves. */
  requires?: string[];
}

// AssetType: Granular classification used in UI (stock, ETF, bond, crypto, etc.)
// AssetClass: Broad financial categories for allocation analysis (equity, bonds, etc.)
//
// Mapping examples:
// - stock -> equity
// - etf -> equity (usually) OR bonds (for bond ETFs) - determined by assetClass field
// - bond -> bonds
// - crypto -> crypto
// - cash -> cash
// - realestate -> realestate
// - pensionFund -> equity (fallback only; the real mix lives in `composition`) - see TYPE_TO_CLASS
// - loan -> the class of what it finances: realestate when `financedAssetId` names a property,
//           cash otherwise (a personal loan is negative liquidity, like a credit card) - see TYPE_TO_CLASS
//
// WARNING: adding a type here requires updating TYPE_TO_CLASS in components/assets/AssetDialog.tsx
// (exhaustive `Record<AssetType, AssetClass>` — tsc catches this one), MANUALLY_VALUED_TYPES in
// lib/utils/assetPricing.ts when its value is typed by hand, and deciding whether the type
// belongs in LEDGER_ASSET_TYPES (types/assetTransactions.ts — tsc does NOT catch that one).
export type AssetType = 'stock' | 'etf' | 'bond' | 'crypto' | 'commodity' | 'cash' | 'realestate' | 'pensionFund' | 'loan';

/**
 * A `loan` is a LIABILITY stored as an asset (owner, 2026-10-10): a mortgage or a personal loan
 * whose `quantity` is the outstanding principal (positive, as the bank states it) at
 * `currentPrice` 1, and whose value is MINUS that principal (`calculateAssetValue`). It sits in
 * the assets collection so every total — net worth, the class sums, the snapshots, Storico, FIRE —
 * subtracts it with no second reader: a property stays at its gross value and its mortgage is a
 * row of its own beside it, so the «Immobili» class still sums to the equity it summed to when the
 * debt was a field of the property. A `debt` cashflow row linked to it (`Expense.debtAssetId`)
 * lowers the principal on its own date (lib/utils/mortgageRepayment.ts).
 */
export const LOAN_ASSET_TYPE: AssetType = 'loan';

/** Whether an asset is a loan — the ONE predicate, so no reader spells the type name itself. */
export function isLoanAsset(asset: Pick<Asset, 'type'>): boolean {
  return asset.type === LOAN_ASSET_TYPE;
}

/**
 * A cash ACCOUNT is `type === 'cash' && assetClass === 'cash'` — the cash-picker rule
 * (doc/guide/patrimonio.md § Asset Pricing, FX and Assets): a money-market ETF carries `assetClass: 'cash'`
 * but is an instrument, and belongs in the table. Lives here beside `isLoanAsset` (2026-11) so a pure
 * module can read it without importing the client SDK through `patrimonioSummary.ts`, which re-exports it.
 */
export function isCashAccount(asset: Pick<Asset, 'type' | 'assetClass'>): boolean {
  return asset.type === 'cash' && asset.assetClass === 'cash';
}
// trendFollowing (managed futures) and carry are exposure-only classes reached via a leveraged/
// composite `etf`'s `composition` legs — no
// AssetType maps to them directly in TYPE_TO_CLASS.
export type AssetClass = 'equity' | 'bonds' | 'crypto' | 'realestate' | 'cash' | 'commodity'
                        | 'trendFollowing' | 'carry';

// Coupon payment frequency for bonds.
// Determines how many times per year the coupon is paid. `maturity` is ONE coupon, paid with the
// redemption (the BTP Valore «Insieme» of October 2026): the annual rate capitalises over the
// bond's whole life and is cashed once — see `calculateCouponPerShare` in lib/utils/couponUtils.ts.
export type CouponFrequency = 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'maturity';

// One tier of a step-up coupon schedule.
// yearFrom/yearTo are 1-based years from issueDate (inclusive).
// Example: BTP Valore → [{ yearFrom:1, yearTo:2, rate:2.50 }, { yearFrom:3, yearTo:4, rate:2.80 }, ...]
export interface CouponRateTier {
  yearFrom: number; // Inclusive, 1-based (year 1 = first full year after issue)
  yearTo: number;   // Inclusive
  rate: number;     // Annual coupon rate % for this period
}

// One announced inflation component for an inflation-linked bond (BTP Italia Sì style).
// The user enters the FOI inflation rate for a specific coupon period when it is published
// (shortly before that coupon is paid). It is matched to a coupon by the year+month of couponDate.
// periodRate is the inflation rate FOR THAT PERIOD (e.g. the semester) — it is already per-period
// and is NOT divided by the coupon frequency (see resolveCoupon in couponUtils.ts).
export interface AnnouncedInflationRate {
  couponDate: Date;   // Payment date of the coupon this rate applies to
  periodRate: number; // FOI inflation % for that period (negative values are floored to 0 — deflation guarantee)
}

/**
 * How an inflation-linked bond's coupon follows the index — ONE field, two mechanisms that must
 * never be confused (issue #341):
 *  - `italia`: BTP Italia. The per-period FOI inflation is ADDED to the fixed rate and paid out with
 *    every coupon; the capital is never revalued and redeems at par.
 *  - `euro`: BTP€i. The coupon is the real rate MULTIPLIED by the Eurostat HICP indexation
 *    coefficient at the payment date; the revaluation accrues silently in that coefficient and is
 *    cashed only at maturity (nominal × coefficient, never below par).
 * `undefined` = a plain or step-up bond.
 */
export type BondInflationIndexation = 'italia' | 'euro';

/**
 * One indexation coefficient (BTP€i) known at a date: the MEF publishes it daily per bond, the
 * user copies it from the MEF table or from the broker's contract note. A coupon reads the entry
 * of its payment day (or its month); the valuation reads the latest entry at or before today.
 */
export interface IndexationCoefficientEntry {
  date: Date;          // The day the coefficient refers to
  coefficient: number; // HICP ex-tobacco coefficient (e.g. 1.23456), > 0
}

// Bond-specific details stored alongside the asset.
// Used to auto-generate the next coupon as a dividend entry.
//
// Teacher Note - Coupon Calculation:
// Plain/step-up bond: gross per payment = (couponRate / 100 / periodsPerYear) * nominalValue * quantity
//   Example: 4% annual, quarterly, nominalValue=1000, quantity=5 → (4/100/4) * 1000 * 5 = €50 per quarter
//   A zero-coupon bond (BOT, CTZ, a zero-coupon BTP) has couponRate 0 and generates NO coupon: 0 is
//   a legitimate rate, not a missing one (issue #340).
// Inflation-linked bond, `italia` (BTP Italia): the announced per-period inflation is ADDED to the
//   already-per-period fixed rate, and is NOT divided by frequency:
//   ((couponRate / 100 / periodsPerYear) + max(0, periodRate) / 100) * nominalValue * quantity
//   Example: fixed 1.5% annual + FOI 1.3% semester, nominalValue=1000 → (0.75% + 1.3%) * 1000 = €20.50 per unit
// Inflation-linked bond, `euro` (BTP€i): the per-period real rate is MULTIPLIED by the coefficient:
//   (couponRate / 100 / periodsPerYear) * coefficient(paymentDate) * nominalValue * quantity
//   Example: real 0.4% annual, semiannual, coefficient 1.25, nominalValue=1000 → 0.2% × 1.25 × 1000 = €2.50 per unit
//
// For step-up bonds: couponRateSchedule overrides couponRate when present (couponRate is the fallback).
//
// The nominal per unit defaults to 1 € (`lib/utils/bondPricing.ts`): the quantity is then the
// nominal in euro, as on a broker statement, and a Borsa Italiana quote (% of par) becomes
// quote / 100 € per unit. A nominal of 1000 means the quantity counts 1.000 € lots.
//
// WARNING: adding a field here also requires updating buildBondDetailsFromForm
// (lib/utils/bondDetailsForm.ts), the reset effect (BOTH the edit branch and the new-record branch)
// and the edit round-trip in components/assets/AssetDialog.tsx.
export interface BondDetails {
  couponRate: number;          // Annual coupon rate % (0 = zero coupon). `italia`: the guaranteed minimum; `euro`: the real rate.
  couponFrequency: CouponFrequency;
  issueDate: Date; // Reference date for coupon schedule (first coupon = issueDate + 1 period)
  maturityDate: Date; // Bond redemption date (no coupons generated after this)
  nominalValue?: number;       // Face value per unit in currency (e.g. 1000 for a €1000 lot). Default: 1 (quantity = nominal in EUR)
  minimumLot?: number;         // Smallest tradable nominal, in currency (1000 for a government bond). Default: 1000 (lib/utils/bondLot.ts)
  lotStep?: number;            // Every order is a multiple of this nominal. Default: minimumLot (lib/utils/bondLot.ts)
  couponRateSchedule?: CouponRateTier[]; // Step-up tiers; overrides couponRate when present
  finalPremiumRate?: number;   // Bonus % of nominalValue paid at maturity (e.g. 0.8 for BTP Valore, 0.6 for BTP Italia Sì loyalty premium)
  finalPremiumQuantity?: number; // Units the final premium is owed on (bought at issue, never sold); absent = everything held (lib/utils/bondPremium.ts)
  inflationIndexation?: BondInflationIndexation; // Which inflation mechanism, if any — read through `resolveInflationIndexation`
  isInflationLinked?: boolean; // LEGACY (docs before 2026-09-11): true meant `inflationIndexation: 'italia'`. Read-only fallback, never written any more.
  announcedInflationRates?: AnnouncedInflationRate[]; // `italia`: user-announced per-period FOI rates, keyed by coupon date
  indexationCoefficients?: IndexationCoefficientEntry[]; // `euro`: the coefficients known so far, keyed by date
}

/**
 * How the Allocazione page treats an asset. One field, three mutually exclusive states — NOT a
 * pair of overlapping booleans, which is what an earlier cut had and what made the two ideas below
 * impossible to tell apart in the UI.
 *
 * The two questions are orthogonal, and only three of the four combinations are meaningful:
 *   "Is this part of my invested portfolio?"  ×  "Can I trade it?"
 *
 *  - `tradable`  (default) — yes / yes. ETFs, stocks, bonds, cash.
 *  - `frozen`    — yes / no. It IS invested wealth and belongs in your asset-class percentages, but
 *                  you cannot move it: a pension fund locked until retirement, a private-equity
 *                  commitment. Counted in the DENOMINATOR (so your true equity/bond exposure is
 *                  right and the plans compensate for it with the assets you CAN move), but never
 *                  offered as a destination or a source in Ribilancia / Versa / Preleva.
 *  - `excluded`  — no / no. Not an investment at all: the home you live in. Out of the Allocazione
 *                  page entirely, denominator included — keeping it in would peg the realestate
 *                  class permanently off-target against an impossible-to-execute trade.
 *
 * Orthogonal to `isLiquid` (liquid vs illiquid net-worth split) and `isPrimaryResidence` (FIRE net
 * worth). Everywhere outside Allocazione — Panoramica, Storico, snapshots, FIRE, Patrimonio — all
 * three roles count identically toward net worth.
 */
export type AllocationRole = 'tradable' | 'frozen' | 'excluded';

export interface AssetComposition {
  assetClass: AssetClass;
  percentage: number;
  subCategory?: string; // Specific sub-category for this component of the composite asset
}

/**
 * One row of «Intestatari» on an asset: a household member and their part, in UNITS (quote, or
 * euro where the value lives in `quantity` at price 1) or in PERCENT of the asset — the form's
 * % | quote switch, the owner's choice of 2026-10-17 (a joint account stays 50/50 while its
 * balance moves; a unit count stays put while the price moves). See `Asset.ownerShares`.
 */
export type AssetOwnerShare =
  | { memberId: string; units: number } // > 0
  | { memberId: string; percent: number }; // 0-100

// An instrument the Consulente proposes and the owner does not hold yet (`planConsulenteHandoff`, 2026-11-12):
// the operating plan's legend carries it, and «Applica» creates the asset from it (`newInstrumentFormData`, 2026-11-20).
export interface AssetPrefill {
  name: string;
  ticker: string;
  isin?: string;
  type: AssetType;
  assetClass: AssetClass;
  subCategory: string;
  /** The ticker is the user's: the only symbol to quote, kept also without a fresh quote. */
  pinnedTicker?: true;
  /** The name is a placeholder — the code: the quote's name replaces it at the click. */
  nameFromQuote?: true;
  /** A fund that spans several classes or uses leverage (2026-12-03): what the asset form would hold. */
  composition?: AssetComposition[];
  leverageRatio?: number;
}

// Core asset model representing a single financial holding.
// Supports stocks, ETFs, bonds, crypto, real estate, cash, commodities.
// Includes automatic price updates via Yahoo Finance (unless autoUpdatePrice=false).
export interface Asset {
  id: string;
  userId: string;
  ticker: string;
  // User-facing alias for `ticker`, shown everywhere instead of the raw (often Yahoo-formatted,
  // noisy) ticker. `ticker` itself is never renamed — price retrieval depends on its exact format.
  // Resolve via `getAssetDisplayTicker` (lib/utils/assetDisplay.ts); never inline `?? ticker`.
  displayTicker?: string | null;
  name: string;
  type: AssetType;
  assetClass: AssetClass;
  subCategory?: string;
  currency: string;
  // DERIVED for LEDGER_ASSET_TYPES (stock/etf/bond/crypto/commodity, see types/assetTransactions.ts):
  // `quantity` and `averageCost` are recomputed by replaying `assetTransactions` — via
  // buildDerivedAssetFields in lib/utils/assetTransactionUtils.ts — and rewritten to this doc by the
  // trade Admin API after every ledger mutation. Do NOT write them directly for ledger types; the
  // ledger is the source of truth. cash/realestate keep direct editing and have no ledger.
  quantity: number;
  /** Created at quantity 0 for a plan (2026-11-12): with no ledger row it reads «mai comprato»; absent on every other asset. Written only by AssetDialog's empty create. */
  createdEmpty?: true;
  averageCost?: number; // Native-currency PMC (weighted avg of trade prices, fees excluded). Derived for ledger types — see note on `quantity`.
  // EUR-equivalent PMC (costBasisEur / quantity at the trade-date FX rate), no fee (2026-11-12), same
  // derivation and lifecycle as `averageCost`. G/P math MUST compare this against the EUR value
  // (calculateAssetValue), never `averageCost` against it — that mixes a native-currency PMC with a
  // EUR value. Absent for cash/realestate (no ledger) and, until their next ledger mutation, for
  // assets that predate this field.
  averageCostEur?: number;
  // Purchase fees included; the tax estimates' basis (lib/utils/costBasisEur.ts → fiscalCostPerUnitEur).
  // Same derivation as `averageCostEur`; absent until the asset's next ledger write or the one-shot re-projection.
  fiscalAverageCostEur?: number;
  taxRate?: number; // Tax rate percentage for unrealized gains (e.g., 26 for 26%)
  totalExpenseRatio?: number; // Total Expense Ratio (TER) as a percentage (e.g., 0.20 for 0.20%)
  stampDutyExempt?: boolean; // If true, asset is excluded from stamp duty (imposta di bollo) calculation (e.g. pension funds, real estate)
  includeInHistoryTables?: boolean; // If true, asset appears in Anno Corrente and Storico price/value tables regardless of cost basis tracking
  currentPrice: number;
  currentPriceEur?: number; // currentPrice converted to EUR via Frankfurter FX; populated during price updates for non-EUR assets
  isLiquid?: boolean; // Default: true - indicates whether the asset is liquid or illiquid
  autoUpdatePrice?: boolean; // Default: true - indicates whether price should be automatically updated via Yahoo Finance
  composition?: AssetComposition[]; // For composite assets (e.g., pension funds with mixed allocation: 60% equity, 40% bonds)
  // LEGACY (until 2026-10-10): the mortgage as a field of the property, netted off its value by
  // `calculateAssetValue`. Since then a debt is a `loan` asset of its own (see LOAN_ASSET_TYPE) and
  // `migratePropertyDebtsToLoans` (lib/services/loanMigration.ts) moves every property's debt into
  // one on the owner's first visit to Patrimonio. Read-only: the form never writes it any more,
  // the netting stays for a document the migration has not reached (the demo account).
  outstandingDebt?: number;
  // On a `loan`: its TAN in percent (3.2 = 3,2%), which splits each linked instalment into interest
  // and the principal that lowers `quantity` (lib/utils/mortgageRepayment.ts). Absent = a 0% loan.
  debtInterestRate?: number;
  // On a `loan`: the property it finances (a `realestate` asset of the same owner). Decides the
  // loan's class (realestate, else cash), its FIRE exclusion (it follows an excluded primary
  // residence — `filterFireEligibleAssets`) and Patrimonio's «Mutuo» tile eyebrow. Absent = a
  // personal loan.
  financedAssetId?: string;
  // On a `loan` opened by a Compravendita dated ahead (2026-12-04): the Italian day its debt lands
  // (`scheduledEffects` on the property). Until then `quantity` is 0 and the row reads «Dal …», not
  // «Estinto»; the server clears it when the effect lands.
  startsOnIso?: string;
  // On a property: the effects of a Compravendita dated ahead that are no row, waiting for their day
  // (lib/utils/scheduledAssetEffects.ts). Never set by the form; read through `readScheduledEffects`.
  scheduledEffects?: ScheduledAssetEffect[];
  isPrimaryResidence?: boolean; // Indicates if this real estate is the primary residence (excluded from FIRE calculations based on user setting)
  allocationRole?: AllocationRole; // How the Allocazione page treats this asset. See AllocationRole. Absent → legacy excludeFromAllocation, else 'tradable'.
  // «Intestatario» (owner, 2026-10-17): the household member this asset belongs to — the id of a
  // FamilyMember of the settings, the same people Previdenza and Divisione name. ABSENT MEANS «IN
  // COMUNE», like `Expense.personalMemberId`: every asset ever written is already shared, so there
  // is no migration and a household marks only the exception. Two assets never read it: a pension
  // fund's owner IS `pensionFundDetails.familyMemberId` (one field, not two), and a loan that
  // finances a property follows that property's owner — `resolveAssetOwnerSlices`
  // (lib/utils/assetOwnership.ts) is the ONE resolution. Not denormalized to a name: the members
  // live in the settings every page already loads, so renaming a person costs no bulk update; an
  // id whose member was deleted reads «Senza intestatario», never folded into anyone's figures.
  // Since the quotas (same day, `ownerShares` below) this field names WHO TAKES THE REST — every
  // unit `ownerShares` does not name, the ones a trade adds included (the form's «Nessuna quota
  // in comune»); absent, the rest is in comune. A document with this field and no `ownerShares`
  // is the whole asset to one member, exactly what it meant before: no migration.
  ownerMemberId?: string;
  // The quotas by person (owner, 2026-10-17; lib/utils/assetSlice.ts): the rows typed in the
  // form, each a member and a number of UNITS — quote of an instrument, euro of an account, a
  // property or a loan (whose value lives in `quantity` at price 1) — or a PERCENT of the asset
  // (the form's switch, % by default where the value is money, quote on a quoted instrument).
  // Units do not move with the price, and a quantity that falls below their sum is declared
  // («quote da riassegnare»), never rescaled in silence; a percent follows the asset whole.
  // Absent or empty: the whole asset goes to `ownerMemberId`, else in comune.
  ownerShares?: AssetOwnerShare[];
  /** @deprecated Superseded by `allocationRole`. Read-only legacy fallback: true → 'excluded'. Never write it. */
  excludeFromAllocation?: boolean;
  // For a leveraged/composite ETF: 2 = 2x, 3 = 3x, 1 or absent = no leverage. Shown in AssetDialog
  // for type 'etf' only (D4: no dedicated AssetType — the math depends solely on this field plus
  // `composition`, never on `type`). Multiplies notionalValue in `expandAssetExposure`
  // (lib/utils/assetExposureUtils.ts); `quantity`/`averageCost`/`pricePerUnit` stay per-quota and
  // independent of it.
  leverageRatio?: number;
  isin?: string; // ISIN code for dividend scraping (optional)
  // The cash account this instrument's dividends and coupons credit (lib/utils/dividendAccount.ts).
  // Absent → the default in Impostazioni › Dividendi; neither → the income row moves no account.
  dividendCashAssetId?: string;
  bondDetails?: BondDetails; // Optional bond-specific details for coupon scheduling
  pensionFundDetails?: PensionFundDetails; // Optional fondo pensione details (type 'pensionFund'); see types/pension.ts
  // Start of the CURRENT continuous holding, stamped on (re)purchase — createAsset on ISIN reuse,
  // or updateAsset when quantity goes 0 → >0. Lets YOC / Current-Yield ignore dividends from a
  // previous, discontinuous holding of the same instrument. Absent for assets held since before
  // this field existed; the snapshot-derived fallback (deriveHoldingStartDates) then applies.
  holdingStartDate?: Date;
  lastPriceUpdate: Date;
  /**
   * The MARKET's time of the stored price (2026-12-07), written by the price job beside it —
   * `lastPriceUpdate` is the job's own. Absent on a price whose source gives no time and on every
   * instrument priced before the field existed. Read through `lib/utils/quoteFreshness.ts`.
   */
  lastQuoteAt?: Date;
  /**
   * The currency of a quote the price job refused (2026-12-07): another one than the operations are
   * recorded in, so no price was written. Removed by the next price it writes.
   */
  quoteCurrencyMismatch?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AssetFormData {
  ticker: string;
  displayTicker?: string | null;
  name: string;
  type: AssetType;
  assetClass: AssetClass;
  subCategory?: string;
  currency: string;
  quantity: number;
  /** Only AssetDialog's empty create (Accumulo → «+ Nuovo asset») sets it — see `Asset.createdEmpty`. */
  createdEmpty?: true;
  averageCost?: number;
  taxRate?: number; // Tax rate percentage for unrealized gains (e.g., 26 for 26%)
  totalExpenseRatio?: number; // Total Expense Ratio (TER) as a percentage (e.g., 0.20 for 0.20%)
  stampDutyExempt?: boolean; // If true, asset is excluded from stamp duty (imposta di bollo) calculation
  includeInHistoryTables?: boolean; // If true, asset appears in Anno Corrente and Storico price/value tables regardless of cost basis tracking
  currentPrice: number;
  currentPriceEur?: number; // currentPrice converted to EUR via FX; set at creation for non-EUR assets
  isLiquid?: boolean;
  autoUpdatePrice?: boolean;
  composition?: AssetComposition[];
  outstandingDebt?: number; // LEGACY, never set by the form: sent `undefined` so a save clears a migrated field (see Asset)
  debtInterestRate?: number; // TAN % of a loan (see Asset)
  financedAssetId?: string; // The property a loan finances (see Asset)
  startsOnIso?: string; // The day a loan opened ahead takes its debt (see Asset)
  isPrimaryResidence?: boolean;
  allocationRole?: AllocationRole; // How the Allocazione page treats this asset. See AllocationRole.
  ownerMemberId?: string; // «Intestatario»: the member who takes the rest; absent = in comune (see Asset)
  ownerShares?: AssetOwnerShare[]; // The quotas by person, in units or percent (see Asset); absent = none typed
  leverageRatio?: number; // For a leveraged/composite ETF: 2 = 2x, 3 = 3x, 1 or absent = no leverage.
  isin?: string; // ISIN code for dividend scraping (optional)
  // The cash account this instrument's dividends and coupons credit (lib/utils/dividendAccount.ts).
  // Absent → the default in Impostazioni › Dividendi; neither → the income row moves no account.
  dividendCashAssetId?: string;
  bondDetails?: BondDetails; // Optional bond-specific details for coupon scheduling
  pensionFundDetails?: PensionFundDetails; // Optional fondo pensione details (type 'pensionFund'); see types/pension.ts
}

interface SubCategoryConfig {
  enabled: boolean;
  categories: string[];
}

export interface SpecificAssetAllocation {
  name: string; // Ticker or asset name (e.g., "AAPL", "MSFT")
  targetPercentage: number; // Percentage relative to the subcategory
  instrument?: string; // The user's «Ticker o ISIN» for this leaf, upper-cased (lib/utils/instrumentCodes.ts)
}

export interface SubCategoryTarget {
  targetPercentage: number;
  specificAssetsEnabled?: boolean;
  specificAssets?: SpecificAssetAllocation[];
  instrument?: string; // The user's «Ticker o ISIN» for this leaf (no specific assets), upper-cased (lib/utils/instrumentCodes.ts)
}

// Asset allocation target structure for portfolio rebalancing.
//
// Structure: assetClass -> targetPercentage / subTargets
// - Top level: asset class (equity, bonds, etc.) with target %
// - Second level: sub-categories (e.g., "US Stocks", "Emerging Markets") with target % relative to asset class
// - Third level: specific assets (e.g., "AAPL", "MSFT") with target % relative to sub-category
//
// Example:
// {
//   "equity": {
//     targetPercentage: 60,
//     subTargets: {
//       "US Stocks": { targetPercentage: 70 },  // 70% of equity = 42% of total portfolio
//       "Emerging Markets": { targetPercentage: 30 }  // 30% of equity = 18% of total
//     }
//   }
// }
export interface AssetAllocationTarget {
  [assetClass: string]: {
    targetPercentage: number;
    useFixedAmount?: boolean;
    fixedAmount?: number;
    subCategoryConfig?: SubCategoryConfig;
    instrument?: string; // The user's «Ticker o ISIN» for this leaf (no sub-categories), upper-cased (lib/utils/instrumentCodes.ts)
    subTargets?: {
      [subCategory: string]: number | SubCategoryTarget; // Support both old (number) and new (SubCategoryTarget) format for backward compatibility. Migrate to SubCategoryTarget when possible.
    };
  };
}

export interface CoastFirePensionInput {
  id: string;
  label: string;
  grossMonthlyAmount: number; // Monthly gross pension, nominal future amount from the source estimate
  monthsPerYear: number; // Annual payment count (e.g. 13 in Italy)
  startDate?: string; // Retirement start date in YYYY-MM-DD format
  startAge?: number; // Legacy fallback kept for backward compatibility with previously saved rows
}

export interface CoastFireTaxBracket {
  id: string;
  upTo: number | null; // Null = no upper bound (top bracket)
  rate: number; // Percentage rate (e.g. 23 for 23%)
}

/**
 * A household member the account's pension funds can be attributed to. The IRPEF
 * pension-deduction ceiling is per TAXPAYER, not per account/household, so an
 * account tracking more than one person's fondo pensione (e.g. both spouses) needs a per-person RAL
 * and eligibility, not one shared value. `Asset.pensionFundDetails.familyMemberId` links a fund to
 * one of these; a fund with no link, or a stale one (member deleted), is treated as unassigned by
 * the Previdenza view rather than silently mixed into anyone else's calculation.
 */
export interface FamilyMember {
  id: string;
  name: string;
  grossAnnualIncome?: number; // RAL — base for the marginal-rate IRPEF benefit estimate
  isFirstEmploymentPost2007?: boolean; // Eligibility for the extra-deducibilità plafond recovery
  firstEmploymentYear?: number; // First calendar year of participation — anchors the plafond 5/20-year windows
}

// Weight optimizer (lib/utils/weightOptimizer.ts) — four fixed priority levels an objective can
// carry, from "never trade it away" to "nice to have". Also used by `IdealAllocationSettings`'s
// per-objective priorities (class, leverage, factor, group cap).
export type ObjectivePriority = 'essential' | 'high' | 'medium' | 'low';

// The owner's model-portfolio criteria (Allocazione › Accumulo › "Criteri del modello"), read by the
// weight optimizer to propose market weights. Classes and sub-category targets are NOT duplicated
// here — they are read from the existing `targets` (AssetAllocationTarget); this settings block only
// carries priorities and the per-instrument/per-group caps.
export interface IdealAllocationSettings {
  enabled: boolean;
  classPriority: ObjectivePriority;
  leveragePriority: ObjectivePriority | 'off';
  factorObjectives: Array<{ assetClass: AssetClass; priority: ObjectivePriority }>;
  instrumentLimits: Array<{ assetId: string; minPct?: number; maxPct?: number }>;
  groupLimits: Array<{
    id: string;
    label: string;
    assetIds: string[];
    maxPct: number;
    priority: ObjectivePriority;
  }>;
}

export interface AssetAllocationSettings {
  idealAllocation?: IdealAllocationSettings; // the model portfolio's criteria (weight optimizer)
  userAge?: number;
  // The fixed risk-free rate: what «Un mio valore» measures against, the rate the Auto-calcolo formula
  // reads in either mode, and the fallback when the BTP series cannot be read (lib/utils/riskFreeRate.ts).
  riskFreeRate?: number;
  // Which risk-free Rendimenti measures against; absent = 'btp10y', the ten-year BTP of each period.
  riskFreeMode?: RiskFreeMode;
  withdrawalRate?: number; // Safe withdrawal rate for FIRE calculations (e.g., 4.0 for 4%)
  plannedAnnualExpenses?: number; // Planned annual expenses for FIRE projections
  coastFireRetirementAge?: number; // Target age at which Coast FIRE should mature into the full FIRE number
  coastFireCustomExpenses?: number; // User-defined annual retirement expenses for Coast FIRE; undefined = the cashflow's (`computeAnnualCashflowData`)
  coastFirePensions?: CoastFirePensionInput[]; // Optional state-pension inputs used only by the Coast FIRE tab
  coastFireTaxBrackets?: CoastFireTaxBracket[]; // Progressive IRPEF brackets used to estimate state-pension net income
  includePrimaryResidenceInFIRE?: boolean; // If true, include primary residences in FIRE calculations; if false, exclude them (FIRE standard)
  dividendIncomeCategoryId?: string; // Category ID for automatic dividend income entries
  dividendIncomeSubCategoryId?: string; // Subcategory ID for automatic dividend income entries
  // Where the fee of a transfer lands (lib/utils/transferFee.ts): a spending category, its type
  // decides the fee row's. Absent → the form's «Commissione» field is disabled, with a pointer here.
  transferFeeCategoryId?: string;
  transferFeeSubCategoryId?: string;
  // Patrimonio › Compravendita (2026-10-21): the category each kind of cost starts on (notary,
  // taxes, instalments…), set in Impostazioni › Spese. A list, replaced whole on every save
  // (types/realEstateOperation.ts → RealEstateCostDefault); absent or empty = the path suggests.
  realEstateCostCategories?: RealEstateCostDefault[];
  // Default cash account credited by dividends and coupons; an instrument's own
  // `Asset.dividendCashAssetId` wins over it (lib/utils/dividendAccount.ts). Read server-side
  // straight from the settings doc by `dividendIncomeService`.
  dividendCashAssetId?: string;
  fireProjectionScenarios?: FIREProjectionScenarios; // Custom scenario parameters for FIRE projections (Bear/Base/Bull)
  monteCarloScenarios?: MonteCarloScenarios; // Custom scenario parameters for Monte Carlo simulations (Bear/Base/Bull)
  goalBasedInvestingEnabled?: boolean; // Toggle to enable goal-based investing feature (mental allocation of portfolio to financial goals)
  goalDrivenAllocationEnabled?: boolean; // When true AND goalBasedInvestingEnabled, derive allocation targets from goal recommended allocations instead of manual Settings targets
  autoCalculateEquityBonds?: boolean; // When true, equity and bond targets are auto-computed via the "125 − age − (rate × 5)" formula; stored explicitly so disabling persists across reloads
  defaultDebitCashAssetId?: string; // Default cash asset pre-selected for expenses/debts in expense dialog
  defaultCreditCashAssetId?: string; // Default cash asset pre-selected for income entries in expense dialog
  investmentCashAssetId?: string; // The account a plan of accumulation draws from by default
  stampDutyEnabled?: boolean; // Toggle to include stamp duty (imposta di bollo) in annual portfolio cost
  stampDutyRate?: number; // Annual stamp duty rate as a percentage (e.g. 0.2 for 0.20%)
  checkingAccountSubCategory?: string; // Cash subcategory name representing checking accounts (conti correnti); stamp duty applies only if value > 5000€
  cashflowHistoryStartYear?: number; // Min year shown in TotalHistoryTab charts (excludes bulk-imported older data); defaults to 2025
  laborIncomeCategoryIds?: string[]; // Category IDs of type 'income' representing labor/salary income; used for dashboard KPI cards
  assistantResponseStyle?: 'balanced' | 'concise' | 'deep'; // Mirrors assistant preference for cross-feature defaults
  assistantMacroContextEnabled?: boolean; // Enables macro/web context in assistant flows when explicitly requested
  assistantMemoryEnabled?: boolean; // Allows the assistant to persist reusable user context
  costCentersEnabled?: boolean; // When true, Centri di Costo tab appears in Cashflow and the cost center selector appears in ExpenseDialog
  // When true, the Divisione tab appears in Cashflow and every expense/income row can be marked as
  // one person's instead of the household's. Reads familyMembers (who) and laborIncomeCategoryIds
  // (which income is a salary) — it adds no configuration of its own. Also read SERVER-side by the
  // monthly email, so it lives in the settings mapper of dashboardOverviewService.ts too.
  expenseSplitEnabled?: boolean;
  // When true, the category dialog offers the 50/30/20 role (Necessità / Desideri / Risparmi) and
  // Analisi's Flusso can split spending by it. The roles themselves live on the category documents
  // (ExpenseCategory.spendingRole), so turning this off hides them without erasing them. Read only
  // client-side: not in the server settings mappers.
  spendingRolesEnabled?: boolean;
  monthlyEmailEnabled?: boolean; // When true, the summary of the month just closed is sent on the 1st of the next (2nd and 3rd as catch-up)
  yearlyEmailEnabled?: boolean; // When true, the summary of the year just closed is sent on 1 January (2nd and 3rd as catch-up)
  spendingReviewEmailEnabled?: boolean; // When true, the «Revisione delle spese» of the month just closed is sent on the 1st of the next (2nd and 3rd as catch-up)
  monthlyEmailRecipients?: string[]; // Recipient list shared by the monthly, the yearly and the spending-review emails
  // Fondo pensione — household members, one RAL/eligibility per taxpayer (see FamilyMember). Feeds
  // computePensionTaxRecap in the Previdenza view, once per member with ≥1 linked fund. Editable
  // from Impostazioni → Preferenze → Famiglia, not part of the FIRE Coast tax params above.
  familyMembers?: FamilyMember[];
  // When true, FireCalculatorTab subtracts locked pension-fund capital (unlockDate in the future)
  // from the FIRE-eligible net worth — see lib/utils/pensionFire.ts. Off by default (opt-in, MVP).
  respectPensionLockInFire?: boolean;
  // RITA rule inputs — resolve when a pension fund unlocks in the FIRE bridge model,
  // single source in lib/utils/pensionUnlock.ts: unlock age = INPS age − 5, or − 10 with the
  // long-unemployment hypothesis. A per-fund pensionFundDetails.unlockDate overrides the rule.
  pensionInpsRetirementAge?: number; // Applicative default 67; UI allows 60-75
  pensionRitaLongUnemployment?: boolean; // Default false (−5); true → unemployed ≥ 24 months after FIRE (−10)
  // Base di calcolo delle metriche Rendimenti (TWR/Sharpe/volatilità/MaxDD/ROI/CAGR).
  // Entrambi OFF di default = base "portafoglio gestito": fuori i fondi pensione (capitale
  // illiquido alimentato da versamenti) e gli asset allocationRole 'excluded' (la casa in cui vivi,
  // valutata a mano). Attivarli riporta quel capitale dentro le metriche.
  // WARNING (checklist comment): questi flag sono letti da resolvePerformanceBaseOptions
  // (lib/utils/performanceBase.ts) e consumati da DUE chiamanti che devono restare allineati —
  // lib/services/performanceService.ts e app/dashboard/performance/page.tsx. Cambiarli invalida
  // anche la cache metriche (buildCacheKey ne incorpora la firma).
  performanceIncludesPensionFunds?: boolean;
  performanceIncludesExcludedAssets?: boolean;
  // «Liquidità fuori dalla base» (2026-09-07): i conti di tipo `cash` escono dalle metriche di
  // Rendimenti senza toccare il loro `allocationRole` (restano nell'Allocazione). Un ETF monetario
  // ha un prezzo di mercato e resta dentro. Default OFF = il comportamento di sempre. Acceso, ogni
  // acquisto pagato da un conto è capitale che entra nella base: lo misurano il registro operazioni
  // e le Δquantità (lib/utils/portfolioFlows.ts), non il cashflow. Stesso fan-out dei due flag sopra.
  performanceExcludesCash?: boolean;
  // Mese (ISO 'YYYY-MM') da cui il rendimento del fondo pensione è calcolabile: prima di questa
  // data i versamenti non venivano registrati e il valore del fondo veniva solo aggiornato a mano,
  // quindi ogni crescita risulterebbe "rendimento di mercato". Assente = si parte dal primo
  // versamento registrato. Vedi lib/utils/pensionReturn.ts.
  pensionReturnStartMonth?: string;
  targets: AssetAllocationTarget;
}

export interface AllocationData {
  currentPercentage: number;
  currentValue: number;
  targetPercentage: number;
  targetValue: number;
  difference: number;
  differenceValue: number;
  action: 'COMPRA' | 'VENDI' | 'OK';
  /**
   * A sub-category row the targets do not name: the residual «Senza sottocategoria», or a sleeve held
   * under a name no target carries (renamed in Impostazioni, a typo, another case). Its zero target is a
   * display convention — «no target declared» — never a 0% to reach: the row wears no verdict, a
   * contribution never lands on it and a withdrawal takes from it pro-rata.
   */
  untargeted?: true;
}

export interface AllocationResult {
  byAssetClass: {
    [assetClass: string]: AllocationData;
  };
  bySubCategory: {
    [subCategory: string]: AllocationData; // Key format: "assetClass:subCategory"
  };
  bySpecificAsset: {
    [specificAsset: string]: AllocationData; // Key format: "assetClass:subCategory:assetName"
  };
  // Leverage-aware totals. For an unleveraged portfolio
  // notional === market, so every field below collapses to the pre-leverage number and the
  // result is byte-identical to before (invariant #1).
  //
  // `totalValue` is the NOTIONAL exposure total of the investable base — kept under this name
  // for backward compatibility (existing readers get notional, == market when unleveraged). Each
  // class's `currentValue`/`currentPercentage` is likewise a notional figure, so the percentages
  // sum to `leverageRatio × 100` rather than to 100 under leverage.
  totalValue: number;
  /** Market total of the investable base (tradable + frozen). Hero "Patrimonio investito". */
  marketValue: number;
  /** Notional exposure total of the investable base. Hero "Esposizione nozionale". == totalValue. */
  notionalValue: number;
  /** notionalValue / marketValue over the investable base (1 when unleveraged or market = 0). */
  leverageRatio: number;
  /** True when leverageRatio exceeds 1 by more than a rounding epsilon — drives the hero split. */
  hasLeveragedExposure: boolean;
}

export interface PieChartData {
  name: string;
  value: number;
  percentage: number;
  color: string;
  /** Raw asset-class key (e.g. 'equity'), set only by asset-class distribution data. */
  assetClass?: string;
  [key: string]: unknown; // Index signature for Recharts compatibility
}

export interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export interface MonthlySnapshot {
  userId: string;
  year: number;
  month: number;
  isDummy?: boolean; // Indicates if this is a test/dummy snapshot
  totalNetWorth: number;
  liquidNetWorth: number;
  illiquidNetWorth: number; // New field to track illiquid assets separately
  // FIRE-adjusted net worth excludes the primary residence (isPrimaryResidence flag).
  // Optional for backwards compatibility — absent on snapshots created before this field was added.
  fireNetWorth?: number;
  byAssetClass: {
    [assetClass: string]: number;
  };
  byAsset: Array<{
    assetId: string;
    ticker: string;
    name: string;
    quantity: number;
    price: number;
    totalValue: number;
  }>;
  /**
   * What the `pensionFund` assets contributed to THIS month's `byAssetClass`, frozen at write time.
   *
   * `byAssetClass` folds each fund into its classes through the fund's `composition`, so anything
   * wanting to show Previdenza as a band of its own has to subtract that contribution back out.
   * Without this field the only way to do it is to apply the fund's CURRENT composition to a past
   * month — an estimate that silently drifts the day the user re-balances the fund, and whose
   * per-class clamp can push the plotted parts above the total. Storing the split at write time
   * makes the subtraction exact, and freezes it against later edits to the fund.
   *
   * OPTIONAL because snapshots written before 2026-08 do not have it, and hand-entered snapshots
   * (`/api/portfolio/snapshot/manual`) never will — there is no pension input on that form. Absent
   * means "unknown, fall back to the estimate"; present with `totalValue: 0` means "measured, and
   * there were no pension funds". Those are different facts and must stay distinguishable.
   */
  pension?: {
    totalValue: number;
    byAssetClass: { [assetClass: string]: number };
  };
  assetAllocation: {
    [assetClass: string]: number;
  };
  createdAt: Date;
  note?: string; // Optional note to document significant financial events (max 500 characters)
}

// Monte Carlo Simulation Types
type PortfolioSource = 'total' | 'liquid' | 'custom';
type WithdrawalAdjustment = 'inflation' | 'fixed' | 'percentage';
export interface MonteCarloParams {
  // Portfolio settings
  portfolioSource: PortfolioSource;
  initialPortfolio: number;

  // Retirement duration
  retirementYears: number;

  // Asset allocation (all 4 must sum to 100%)
  equityPercentage: number;
  bondsPercentage: number;
  realEstatePercentage: number;
  commoditiesPercentage: number;

  // Withdrawal settings
  annualWithdrawal: number;
  withdrawalAdjustment: WithdrawalAdjustment;

  // Market parameters
  equityReturn: number;
  equityVolatility: number;
  bondsReturn: number;
  bondsVolatility: number;
  realEstateReturn: number;
  realEstateVolatility: number;
  commoditiesReturn: number;
  commoditiesVolatility: number;
  inflationRate: number;

  // Simulation settings
  numberOfSimulations: number;

  // One-off capital arrivals during the simulated horizon (a pension fund unlocking).
  // Applied at the START of their year, before that year's market return and withdrawal;
  // entries with year <= 0 are folded into the initial portfolio.
  capitalInflows?: MonteCarloCapitalInflow[];

  // The state pensions (2026-09-24): a net annual amount at today's value from `fromYear` on,
  // indexed like the withdrawal, taken off the withdrawal before the sale.
  annualInflows?: { fromYear: number; annualNetToday: number }[];
  // The tax on withdrawals (lib/utils/withdrawalTax.ts): today's cost basis and the rate, in
  // percent. Absent = every withdrawn euro is a euro sold.
  withdrawalTax?: { basisToday: number; rate: number };
}

export interface MonteCarloCapitalInflow {
  year: number; // 1-based simulation year; <= 0 = already available at start
  amount: number;
}

interface SimulationPath {
  year: number;
  value: number;
}

export interface SingleSimulationResult {
  simulationId: number;
  success: boolean;
  failureYear?: number;
  finalValue: number;
  path: SimulationPath[];
}

export interface PercentilesData {
  year: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
}

export interface MonteCarloResults {
  successRate: number;
  successCount: number;
  failureCount: number;
  medianFinalValue: number;
  percentiles: PercentilesData[];
  failureAnalysis: {
    averageFailureYear: number;
    medianFailureYear: number;
  } | null;
  distribution: {
    range: string;
    count: number;
    percentage: number;
    /** Bin bounds in EUR — half-open, the last bin closed on `to`. */
    from: number;
    to: number;
  }[];
  simulations: SingleSimulationResult[];
}

// Monte Carlo Scenario Types
// Each scenario defines per-asset-class returns/volatilities plus inflation,
// enabling Bear/Base/Bull comparison of retirement outcomes.
export interface MonteCarloScenarioParams {
  equityReturn: number;
  equityVolatility: number;
  bondsReturn: number;
  bondsVolatility: number;
  realEstateReturn: number;
  realEstateVolatility: number;
  commoditiesReturn: number;
  commoditiesVolatility: number;
  inflationRate: number;
}

export interface MonteCarloScenarios {
  bear: MonteCarloScenarioParams;
  base: MonteCarloScenarioParams;
  bull: MonteCarloScenarioParams;
}

// Doubling Time Metric Types
// Used by History page to visualize wealth accumulation velocity
// Tracks when net worth doubles over time (2x, 4x, 8x... or €100k, €200k, €500k...)

export type DoublingMode = 'geometric' | 'threshold';

// Doubling Time Milestone represents a period where net worth doubled.
// Each milestone tracks either geometric progression (2x, 4x, 8x...)
// or fixed thresholds (€100k, €200k, €500k, €1M...).
export interface DoublingMilestone {
  milestoneNumber: number;           // 1st, 2nd, 3rd... milestone
  startValue: number;                 // Starting net worth (e.g., €50,000)
  endValue: number;                   // Ending net worth (e.g., €100,000)
  startDate: {
    year: number;
    month: number;
  };
  endDate: {
    year: number;
    month: number;
  };
  durationMonths: number;             // Time taken in months
  periodLabel: string;                // "01/20 - 06/22" (MM/YY format)
  isComplete: boolean;                // true if milestone reached, false if in progress
  progressPercentage?: number;        // 0-100 for incomplete milestones
  milestoneType: 'geometric' | 'threshold';  // Type of milestone
  thresholdValue?: number;            // e.g., 100000 for €100k threshold (only for threshold type)
}

// Summary of all doubling time milestones with aggregate statistics.
// Used to display fastest doubling, average time, and current progress.
export interface DoublingTimeSummary {
  milestones: DoublingMilestone[];
  fastestDoubling: DoublingMilestone | null;
  averageMonths: number | null;
  totalDoublings: number;
  currentDoublingInProgress: DoublingMilestone | null;
}

// FIRE Projection Scenario Types
// Used by the FIRE Calculator tab to project portfolio growth under different
// market conditions (Bear/Base/Bull) with inflation-adjusted expenses.
// Complementary to Monte Carlo (stochastic) — these are deterministic projections.

export interface FIREScenarioParams {
  growthRate: number;    // Annual market growth rate as percentage (e.g., 7.0 for 7%)
  inflationRate: number; // Annual inflation rate as percentage (e.g., 2.5 for 2.5%)
}

export interface FIREProjectionScenarios {
  bear: FIREScenarioParams;
  base: FIREScenarioParams;
  bull: FIREScenarioParams;
}

export interface FIREProjectionYearData {
  year: number;            // Projection year number (1, 2, 3...)
  calendarYear: number;    // Actual calendar year (2026, 2027...)
  bearNetWorth: number;
  baseNetWorth: number;
  bullNetWorth: number;
  bearExpenses: number;    // Annual expenses inflated with bear scenario inflation
  baseExpenses: number;    // Annual expenses inflated with base scenario inflation
  bullExpenses: number;    // Annual expenses inflated with bull scenario inflation
  bearFireNumber: number;  // FIRE Number using bear expenses
  baseFireNumber: number;  // FIRE Number using base expenses
  bullFireNumber: number;  // FIRE Number using bull expenses
  bearFireReached: boolean;
  baseFireReached: boolean;
  bullFireReached: boolean;
}

export interface FIREProjectionResult {
  yearlyData: FIREProjectionYearData[];
  bearYearsToFIRE: number | null;  // null = not reached within projection horizon
  baseYearsToFIRE: number | null;
  bullYearsToFIRE: number | null;
  annualSavings: number;
  initialNetWorth: number;
  initialExpenses: number;
  scenarios: FIREProjectionScenarios;
}

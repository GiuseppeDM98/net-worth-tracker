/**
 * Asset Dialog - Create and Edit Assets
 *
 * Complex form component for managing portfolio assets with React Hook Form and Zod validation.
 *
 * Key Features:
 * - Dynamic field visibility based on asset type and class
 * - Type-aware isLiquid default in create mode (suggestIsLiquid + touched-flag, like allocationRole)
 * - Price fetching: manual entry, Yahoo Finance API, or keep existing price
 * - Composition management for multi-asset portfolios (e.g., funds with multiple holdings)
 * - Inline subcategory creation without leaving the form
 * - Outstanding debt tracking for real estate assets
 * - Cost basis tracking for capital gains calculations
 * - Total Expense Ratio (TER) for ETFs, commodities and crypto (ETC wrappers)
 *
 * Form State Management:
 * - 10 useState hooks for UI state (composition, toggles, loading states)
 * - React Hook Form for form data and validation
 * - Zod schema for type-safe validation with custom error messages
 *
 * Price Resolution Strategy:
 * 1. Manual price provided → use it directly
 * 2. Ticker exists + auto-update enabled → fetch from Yahoo Finance API
 * 3. Editing existing asset → keep current price
 * 4. No price source → validation error
 *
 * Teacher Note - ISIN Format:
 * ISIN (International Securities Identification Number) format: XX000000000C
 * - XX: 2-letter country code (e.g., IT for Italy, US for United States)
 * - 000000000: 9 alphanumeric characters (security identifier)
 * - C: 1 check digit
 * Example: IT0003128367 (Italian government bond)
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Timestamp } from 'firebase/firestore';
import { useForm, useFieldArray, useWatch, type Control, type FieldErrors, type UseFormRegisterReturn, type UseFormSetValue } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import { Asset, AssetFormData, AssetType, AssetClass, AllocationRole, AssetComposition, CouponFrequency, BondDetails, BondInflationIndexation, type AssetOwnerShare, type FamilyMember } from '@/types/assets';
import type { PensionFundDetails } from '@/types/pension';
import { createAsset, getAssetById, updateAsset, updateAssetMetadata } from '@/lib/services/assetService';
import { isLedgerAssetType } from '@/types/assetTransactions';
import { quoteCurrencyDiffers, resolveQuoteStamp } from '@/lib/utils/quoteFreshness';
import type { QuoteStamp } from '@/lib/utils/quoteStamp';
import { deleteAllAssetTransactionsForAsset } from '@/lib/services/assetTransactionService';
import { useAssets } from '@/lib/hooks/useAssets';
import { fetchFreshLedgerMeta, useAssetLedgerMeta, useAssetTransactions } from '@/lib/hooks/useAssetTransactions';
import { useQueryClient } from '@tanstack/react-query';
import { useSettings } from '@/lib/hooks/useSettings';
import { queryKeys } from '@/lib/query/queryKeys';
import { formatCurrency, formatNumberIt, formatPercentageIt } from '@/lib/utils/formatters';
import { exposureLegsToStored, storedToExposureLegs } from '@/lib/utils/compositionExposure';
import { resolveAllocationRole } from '@/lib/utils/allocationUtils';
import { hasOwnOwnerField } from '@/lib/utils/assetOwnership';
import { suggestIsLiquid } from '@/lib/utils/assetLiquidity';
import { hasMarketPrice } from '@/lib/utils/assetPricing';
import { sliceBase, sliceUnit, sliceUnitLabel, summarizeSlices, type AssetSlice } from '@/lib/utils/assetSlice';
import { formatOwnerPercent, formatOwnerUnits, ownerShareSlice } from '@/lib/utils/assetOwnership';
import { SegmentedPill } from '@/components/ui/segmented-pill';
import {
  effectiveBondNominal,
  isBondQuotedInPercent,
  resolveBondPrice,
  toBorsaItalianaQuote,
  type BondQuoteBasis,
} from '@/lib/utils/bondPricing';
import { DEFAULT_BOND_MINIMUM_LOT, effectiveBondMinimumLot } from '@/lib/utils/bondLot';
import { buildBondDetailsFromForm, NO_INFLATION_INDEXATION } from '@/lib/utils/bondDetailsForm';
import {
  bondTermYears,
  calculateMaturityCouponPerShare,
  getPeriodsPerYear,
  isSingleCouponAtMaturity,
  latestIndexationCoefficient,
  resolveInflationIndexation,
} from '@/lib/utils/couponUtils';
import { NO_DIVIDEND_ACCOUNT, dividendAccountFromForm, paysDividends } from '@/lib/utils/dividendAccount';
import { scheduleNextCoupon, scheduleFinalPremium } from '@/lib/services/couponScheduling';
import { addSubCategory } from '@/lib/services/assetAllocationService';
import { ResponsiveModal } from '@/components/ui/responsive-modal';
import {
  ASSET_TYPE_PICKER_READING,
  describeAssetIntent,
  describeFormRefusal,
  describeModalStatus,
  describeWriteError,
  type ModalStatus,
} from '@/lib/utils/dialogNarrative';
import { INSTRUMENT_CURRENCIES } from '@/lib/constants/currencies';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { Calculator, Plus, X, BarChart3, Landmark, Bitcoin, Wallet, Home, Package, TrendingUp, ChevronLeft, PiggyBank, HandCoins } from 'lucide-react';
import { Switch } from '@/components/ui/switch';

/**
 * Determines if an asset type should fetch automatic price updates.
 *
 * Local alias over the shared rule so the ~8 call sites below keep reading in terms of
 * "should I fetch a price?"; the rule itself lives in `lib/utils/assetPricing.ts` (it is
 * shared with the price-update cron and with Patrimonio's manual-price row tint, which
 * used to disagree with this file about `pensionFund`).
 */
const shouldUpdatePrice = hasMarketPrice;

/**
 * The scaling a bond's Borsa Italiana quote needs to become euro per unit
 * (`lib/utils/bondPricing.ts`): the nominal per unit and, for a BTP€i only, the indexation
 * coefficient the form carries. Used on every price the form resolves — the fetched quote, the
 * manual price, the purchase price — so the three can never disagree about what a unit is worth.
 */
function bondQuoteBasisOf(
  data: Pick<AssetFormValues, 'bondNominalValue' | 'bondInflationIndexation' | 'bondIndexationCoefficient'>,
  knownCoefficient: number | undefined
): BondQuoteBasis {
  const typed = data.bondIndexationCoefficient;
  const hasTyped = typed !== undefined && !isNaN(typed) && typed > 0;
  return {
    nominalValue: data.bondNominalValue,
    // An empty field falls back to the latest coefficient the bond already knows: the price this
    // save stores must agree with what the nightly cron will store from the same list (owner's
    // tour, 2026-09-11: an emptied field saved a quote without its coefficient).
    indexationCoefficient: data.bondInflationIndexation === 'euro' ? (hasTyped ? typed : knownCoefficient) : undefined,
  };
}

/**
 * Fetches the current market price for an asset from either Borsa Italiana (bonds with ISIN)
 * or Yahoo Finance (all other assets). Shows toast feedback on success or failure, unless `silent`
 * (the currency lookup on the ticker's blur, 2026-11-23: the reader asked nothing yet).
 * Returns price=0 when the quote cannot be retrieved, signalling that a manual update is needed.
 */
async function fetchMarketPrice(
  ticker: string,
  isin: string | undefined,
  bondQuoteBasis: BondQuoteBasis,
  isBondWithIsin: boolean,
  options: { silent?: boolean } = {}
): Promise<{ price: number; currency?: string; priceEur?: number; quotedAt?: string }> {
  try {
    let response: Response;
    let source: string;

    if (isBondWithIsin) {
      response = await authenticatedFetch(`/api/prices/bond-quote?isin=${encodeURIComponent(isin!.trim())}`);
      source = 'Borsa Italiana';
    } else {
      response = await authenticatedFetch(`/api/prices/quote?ticker=${encodeURIComponent(ticker)}`);
      source = 'Yahoo Finance';
    }

    const quote = await response.json();

    if (quote.price && quote.price > 0) {
      const price = resolveBondPrice(quote.price, bondQuoteBasis, isBondWithIsin);
      const currency: string | undefined = quote.currency?.trim() || undefined;
      const priceEur: number | undefined = quote.currentPriceEur > 0 ? quote.currentPriceEur : undefined;
      if (!options.silent) toast.success(`Prezzo recuperato da ${source}: ${formatNumberIt(price)} ${quote.currency}`);
      return { price, currency, priceEur, quotedAt: typeof quote.quotedAt === 'string' ? quote.quotedAt : undefined };
    }

    if (!options.silent) toast.error(
      isBondWithIsin
        ? `Impossibile recuperare il prezzo per ISIN ${isin}. Puoi inserire manualmente il prezzo nel campo apposito.`
        : `Impossibile recuperare il prezzo per ${ticker}. Puoi inserire manualmente il prezzo nel campo apposito.`
    );
    return { price: 0 };
  } catch (error) {
    console.error('Error fetching quote:', error);
    if (!options.silent) toast.error('Errore nel recupero del prezzo. Puoi inserire manualmente il prezzo nel campo apposito.');
    return { price: 0 };
  }
}

/**
 * Assembles a PensionFundDetails object from validated form values.
 * Returns undefined when the type isn't pensionFund or none of the fields were filled in — an empty
 * block is pointless noise on the asset doc (removeUndefinedDeep-equivalent restraint at the source).
 */
function buildPensionFundDetailsFromForm(data: AssetFormValues): PensionFundDetails | undefined {
  if (data.type !== 'pensionFund') return undefined;

  const provider = data.pensionProvider?.trim();
  const familyMemberId =
    data.pensionFamilyMemberId && data.pensionFamilyMemberId !== '__none__'
      ? data.pensionFamilyMemberId
      : undefined;
  const hasAnyField = !!provider || !!data.pensionUnlockDate || !!familyMemberId;

  if (!hasAnyField) return undefined;

  return {
    provider: provider || '',
    ...(data.pensionUnlockDate ? { unlockDate: data.pensionUnlockDate } : {}),
    ...(familyMemberId ? { familyMemberId } : {}),
  };
}

/**
 * Builds the AssetFormData payload from resolved form values and price data.
 * averageCost uses the same Borsa Italiana % of par convention as currentPrice:
 * entered as BI price, stored in EUR (e.g. user enters 100 → stored as nominalValue€ per unit,
 * 1 € per unit when the nominal is left empty).
 */
function buildAssetFormDataFromValues(
  data: AssetFormValues,
  currentPrice: number,
  fetchedCurrentPriceEur: number | undefined,
  isComposite: boolean,
  composition: AssetComposition[],
  isBondWithIsin: boolean,
  knownCoefficient: number | undefined
): AssetFormData {
  return {
    ticker: data.ticker,
    displayTicker: data.displayTicker && data.displayTicker.trim() !== '' ? data.displayTicker.trim() : undefined,
    name: data.name,
    isin: data.isin && data.isin.trim() !== '' ? data.isin.trim().toUpperCase() : undefined,
    dividendCashAssetId: dividendAccountFromForm(data.type, data.dividendCashAssetId),
    type: data.type,
    assetClass: data.assetClass,
    subCategory: data.subCategory || undefined,
    currency: data.currency,
    quantity: data.quantity,
    averageCost:
      data.averageCost && !isNaN(data.averageCost) && data.averageCost > 0
        ? resolveBondPrice(data.averageCost, bondQuoteBasisOf(data, knownCoefficient), isBondWithIsin)
        : undefined,
    // `data.taxRate &&` would treat an explicit 0 as falsy and drop it like an empty field;
    // `!== undefined` + `!isNaN` together already exclude the empty-input case (valueAsNumber → NaN).
    taxRate: data.taxRate !== undefined && !isNaN(data.taxRate) && data.taxRate >= 0 ? data.taxRate : undefined,
    totalExpenseRatio:
      data.totalExpenseRatio && !isNaN(data.totalExpenseRatio) && data.totalExpenseRatio >= 0
        ? data.totalExpenseRatio
        : undefined,
    // Leverage is an ETF-only concept; a value of exactly 1 means "no leverage" → store undefined.
    leverageRatio:
      data.type === 'etf' && data.leverageRatio && !isNaN(data.leverageRatio) && data.leverageRatio > 1
        ? data.leverageRatio
        : undefined,
    // A loan is no securities account: never in the stamp duty, whatever the switch says.
    stampDutyExempt: data.type === 'loan' ? true : data.stampDutyExempt || false,
    currentPrice,
    currentPriceEur: fetchedCurrentPriceEur,
    isLiquid: data.isLiquid,
    // An asset with no market price can never be auto-updated, so never store `true` for one.
    // The form default is `true` and the switch is hidden for cash/realestate/pensionFund, so
    // without this clamp those assets were persisted claiming an auto-update they can't have.
    autoUpdatePrice: hasMarketPrice(data.type, data.subCategory || undefined)
      ? data.autoUpdatePrice
      : false,
    composition: isComposite && composition.length > 0 ? composition : undefined,
    // LEGACY, always cleared: a property saved after the migration sheds its old debt field
    // (`updateAsset`'s `in` guard turns the undefined into a deleteField).
    outstandingDebt: undefined,
    // The TAN and the financed property belong to a loan (lib/utils/mortgageRepayment.ts).
    debtInterestRate:
      data.type === 'loan' && data.debtInterestRate && !isNaN(data.debtInterestRate) && data.debtInterestRate > 0
        ? data.debtInterestRate
        : undefined,
    financedAssetId: data.type === 'loan' && data.financedAssetId && data.financedAssetId !== '__none__' ? data.financedAssetId : undefined,
    isPrimaryResidence: data.isPrimaryResidence || false,
    // A loan's role is derived from what it finances (lib/utils/allocationUtils.ts), so none is
    // written; a value an older document carries is inert.
    allocationRole: data.type === 'loan' ? undefined : (data.allocationRole ?? 'tradable'),
    // «In comune» is the ABSENCE of the field (`updateAsset` turns the undefined into a
    // deleteField); a pension fund and a linked mortgage derive their owner and carry none.
    // `ownerMemberId` names who takes the REST of the quotas, `ownerShares` the rows typed —
    // none typed and a rest member is the whole asset to that member, the shape of before.
    ...(() => {
      const owns = hasOwnOwnerField({ type: data.type, financedAssetId: data.type === 'loan' && data.financedAssetId !== '__none__' ? data.financedAssetId : undefined });
      const shares = owns ? typedOwnerShares(data.ownerShares, data.ownerMemberId, resolveOwnerSharesMode(data)) : [];
      return {
        ownerMemberId: owns && data.ownerMemberId && data.ownerMemberId !== '__none__' ? data.ownerMemberId : undefined,
        ownerShares: shares.length > 0 ? shares : undefined,
      };
    })(),
    pensionFundDetails: buildPensionFundDetailsFromForm(data),
  };
}

/**
 * Generates the next coupon dividend and optional final premium for a bond asset
 * via POST /api/dividends. Non-critical: a failure here does not roll back the asset save.
 */
async function scheduleCouponDividends(
  bondDetails: BondDetails,
  data: AssetFormValues,
  savedAssetId: string,
  userId: string
): Promise<void> {
  // Thin UI adapter over the shared couponScheduling service: it owns only the
  // toast feedback (a component concern); the coupon math + upsert live in the
  // service so AssetDialog, InflationRateDialog and the cron stay in lockstep.
  const params = {
    assetId: savedAssetId,
    bondDetails,
    quantity: data.quantity,
    currency: data.currency,
    taxRate: data.taxRate,
    userId,
  };

  const couponResult = await scheduleNextCoupon(params);
  if (couponResult.scheduled && couponResult.date) {
    const formattedDate = couponResult.date.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    toast.success(
      couponResult.isProvisional
        ? `Cedola provvisoria programmata: ${formattedDate} (in attesa del tasso di inflazione)`
        : `Prossima cedola programmata: ${formattedDate}`
    );
  }

  await scheduleFinalPremium(params);
}

// Auto-derives asset class from the chosen type so the user never picks both
const TYPE_TO_CLASS: Record<AssetType, AssetClass> = {
  stock: 'equity',
  etf: 'equity',
  bond: 'bonds',
  crypto: 'crypto',
  cash: 'cash',
  realestate: 'realestate',
  commodity: 'commodity',
  // A fondo pensione has no asset class of its OWN — its real exposure is the internal comparto mix,
  // which lives in `Asset.composition` (decision D2: no `AssetClass 'pension'`). Every consumer that
  // matters reads `composition` when present, so this entry is only the fallback for a fund whose
  // composition has not been filled in yet; 'equity' is the least-wrong default for the typical
  // (equity-tilted) comparto. The form always prompts for the composition.
  pensionFund: 'equity',
  // A loan takes the class of what it finances (types/assets.ts → LOAN_ASSET_TYPE): `realestate`
  // once «Immobile finanziato» names a property (the effect below re-points it), `cash` for a
  // personal loan — negative liquidity, like a credit card.
  loan: 'cash',
};

/** The class a loan sits in, from the property it finances. */
function loanClassOf(financedAssetId: string | undefined): AssetClass {
  return financedAssetId && financedAssetId !== '__none__' ? 'realestate' : 'cash';
}

// Type picker card definitions for step 1 of the create flow
const TYPE_CARDS: { type: AssetType; label: string; title: string; Icon: React.ElementType; description: string }[] = [
  { type: 'stock', label: 'Azione', title: 'Nuova Azione', Icon: TrendingUp, description: 'Titoli azionari quotati in borsa' },
  { type: 'etf', label: 'ETF', title: 'Nuovo ETF', Icon: BarChart3, description: 'Fondi indicizzati diversificati' },
  { type: 'bond', label: 'Obbligazione', title: 'Nuova Obbligazione', Icon: Landmark, description: 'Titoli di debito con cedole' },
  { type: 'crypto', label: 'Criptovaluta', title: 'Nuova Criptovaluta', Icon: Bitcoin, description: 'Asset digitali decentralizzati' },
  { type: 'cash', label: 'Liquidità', title: 'Nuova Liquidità', Icon: Wallet, description: 'Conti correnti e conti deposito' },
  { type: 'realestate', label: 'Immobile', title: 'Nuovo Immobile', Icon: Home, description: 'Proprietà immobiliari' },
  { type: 'commodity', label: 'Materia Prima', title: 'Nuova Materia Prima', Icon: Package, description: 'Oro, argento, petrolio, ecc.' },
  { type: 'pensionFund', label: 'Fondo Pensione', title: 'Nuovo Fondo Pensione', Icon: PiggyBank, description: 'Previdenza complementare, valore da estratto conto' },
  { type: 'loan', label: 'Prestito', title: 'Nuovo Prestito', Icon: HandCoins, description: 'Mutuo o prestito: il debito residuo, che le rate riducono' },
];

// Zod validation schema for asset form
// Note: .or(z.nan()) allows undefined values for optional numeric fields
/**
 * Radix `Select` reserves the empty string for "no value", so the "Nessuna" item needs a sentinel
 * of its own; `onValueChange` maps it back to '' before the form ever sees it. The subcategory is
 * optional on purpose (it used to be blocked at submit): a holding without one is bucketed under
 * `NO_SUBCATEGORY_LABEL` by the allocation engine, so its euros stay visible in Allocazione.
 */
const NO_SUB_CATEGORY_VALUE = '__none__';

/** The form's id, so the footer's submit can live outside the `<form>` in the modal's footer. */
const ASSET_FORM_ID = 'asset-form';

const assetSchema = z.object({
  ticker: z.string(),
  // User-facing alias for `ticker`. Purely cosmetic — never
  // touches price retrieval, which always reads `ticker`. Gated the same as `ticker` itself.
  displayTicker: z.string().optional(),
  name: z.string().min(1, 'Serve il nome'),
  isin: z.string().regex(/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/, 'ISIN non valido (esempio: IT0003128367)').optional().or(z.literal('')),
  // Mirrors the AssetType union in types/assets.ts — keep the two in lock-step (tsc catches drift
  // where the form value is passed back as an AssetType). 'pensionFund' is accepted here from P0 on;
  // its type card and its dedicated fields land with the pension UI phase.
  type: z.enum(['stock', 'etf', 'bond', 'crypto', 'commodity', 'cash', 'realestate', 'pensionFund', 'loan']),
  // Mirrors the AssetClass union in types/assets.ts (tsc catches drift the same way as `type` above).
  // 'trendFollowing'/'carry' are accepted here from L0 on but have no picker entry yet in the
  // `assetClasses` composition-leg Select below — that lands with the leverage UI (phase L2).
  assetClass: z.enum(['equity', 'bonds', 'crypto', 'realestate', 'cash', 'commodity', 'trendFollowing', 'carry']),
  subCategory: z.string().optional(),
  currency: z.string().min(1, 'Serve la valuta'),
  // A cash account may go below zero (a credit card is an account in the red until it is debited);
  // every other type is refused in the superRefine below.
  quantity: z.number(),
  manualPrice: z.number().positive('Il prezzo deve essere maggiore di zero').optional().or(z.nan()),
  averageCost: z.number().positive('Il prezzo di carico deve essere maggiore di zero').optional().or(z.nan()),
  taxRate: z.number().min(0, "L'aliquota non può essere negativa").max(100, "L'aliquota non può superare il 100%").optional().or(z.nan()),
  totalExpenseRatio: z.number().min(0, 'Il TER non può essere negativo').max(100, 'Il TER non può superare il 100%').optional().or(z.nan()),
  // Leverage multiplier for a leveraged/composite ETF (2 = 2x). Empty/1 = no leverage. Shown for
  // type 'etf' only. It is metadata (multiplies notional
  // exposure), independent of quantity/PMC — so for ledger types it rides updateAssetMetadata.
  leverageRatio: z.number().min(1, 'La leva deve essere almeno 1').max(10, 'Leva massima 10').optional().or(z.nan()),
  stampDutyExempt: z.boolean().optional(),
  isLiquid: z.boolean().optional(),
  autoUpdatePrice: z.boolean().optional(),
  isComposite: z.boolean().optional(),
  // A loan's TAN and the property it finances ('__none__' = a personal loan), type 'loan' only.
  debtInterestRate: z.number().nonnegative('Il TAN non può essere negativo').max(30, 'Un TAN tra 0 e 30%').optional().or(z.nan()),
  financedAssetId: z.string().optional(),
  isPrimaryResidence: z.boolean().optional(),
  allocationRole: z.enum(['tradable', 'frozen', 'excluded']).optional(),
  // The cash account this instrument's dividends/coupons credit ('__none__' = the settings default).
  dividendCashAssetId: z.string().optional(),
  // Bond coupon details (optional, only shown for type=bond + assetClass=bonds)
  bondCouponRate: z.number().min(0).max(100).optional().or(z.nan()),
  bondCouponFrequency: z.enum(['monthly', 'quarterly', 'semiannual', 'annual', 'maturity']).optional(),
  bondIssueDate: z.string().optional(),
  bondMaturityDate: z.string().optional(),
  bondNominalValue: z.number().positive('Il valore nominale deve essere positivo').optional().or(z.nan()),
  // The lot (2026-11-23): an empty minimum is 1.000, an empty step the minimum (lib/utils/bondLot.ts)
  bondMinimumLot: z.number().positive('Il taglio minimo deve essere positivo').optional().or(z.nan()),
  bondLotStep: z.number().positive('Il multiplo deve essere positivo').optional().or(z.nan()),
  // Step-up coupon rate tiers (optional, up to 5)
  bondCouponRateSchedule: z.array(z.object({
    yearFrom: z.number().int().min(1, 'Anno minimo 1'),
    yearTo: z.number().int().min(1, 'Anno minimo 1'),
    rate: z.number().min(0).max(100),
  })).optional(),
  // Final premium at maturity (optional, e.g. BTP Valore 0.8%)
  bondFinalPremiumRate: z.number().min(0).max(100).optional().or(z.nan()),
  // The units the premium is owed on (lib/utils/bondPremium.ts); empty = everything held
  bondFinalPremiumQuantity: z.number().min(0, 'Le unità non possono essere negative').optional().or(z.nan()),
  // Inflation mechanism: `italia` (BTP Italia: coupon = fixed minimum + announced FOI inflation),
  // `euro` (BTP€i: coupon = real rate × indexation coefficient), `none`. The announced figures
  // themselves are managed from the Dividendi tab, not this form — except the BTP€i's coefficient
  // read today, which the form takes so the price it saves carries the accrued revaluation.
  bondInflationIndexation: z.enum([NO_INFLATION_INDEXATION, 'italia', 'euro']).optional(),
  bondIndexationCoefficient: z.number().positive('Il coefficiente deve essere positivo').optional().or(z.nan()),
  // Fondo pensione details (type 'pensionFund' only) — dates as ISO strings (types/pension.ts).
  // enrollmentDate/firstEmploymentDate/isFirstEmploymentPost2007 were removed from this form: they
  // were never read by any calculation (only unlockDate is, for the FIRE lock-in), and now that RAL
  // and "prima occupazione" live per family member in Settings, keeping a second unused copy here
  // was actively confusing next to the new "Membro famiglia" field.
  pensionProvider: z.string().optional(),
  pensionUnlockDate: z.string().optional(),
  pensionFamilyMemberId: z.string().optional(),
  // «Intestatari» (lib/utils/assetOwnership.ts): `ownerMemberId` is the member who takes the
  // REST of the quotas, '__none__' = in comune («Nessuna quota in comune» off); `ownerShares` the
  // rows typed, member → units (quote, or euro at price 1). Not for a pension fund (its member is
  // `pensionFamilyMemberId`) nor a mortgage (it follows its property).
  ownerMemberId: z.string().optional(),
  // The rows' figures, read in `ownerSharesMode`: a percent of the asset, or units (quote, or
  // euro where the value lives in quantity at price 1). Absent mode = the type's default
  // (`defaultOwnerSharesMode`): % where the value is money, quote on a quoted instrument.
  ownerShares: z.array(z.object({ memberId: z.string(), amount: z.number().min(0, 'Una quota non può essere negativa').or(z.nan()) })).optional(),
  ownerSharesMode: z.enum(['percent', 'units']).optional(),
}).superRefine((data, ctx) => {
  const tickerRequired = data.type !== 'cash' && data.type !== 'realestate' && data.type !== 'pensionFund' && data.type !== 'loan';
  if (tickerRequired && (!data.ticker || data.ticker.trim().length === 0)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Serve il ticker', path: ['ticker'] });
  }
  if (data.type !== 'cash' && data.quantity < 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'La quantità non può essere negativa', path: ['quantity'] });
  }
  // Only where the field is shown: a redeemed bond keeps its count at quantity 0, and its form must still save.
  const entitledUnits = data.bondFinalPremiumQuantity;
  const asksEntitledUnits = data.type === 'bond' && (data.bondFinalPremiumRate ?? 0) > 0 && data.quantity > 0;
  if (asksEntitledUnits && entitledUnits !== undefined && entitledUnits > data.quantity + 1e-9) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Non può superare le unità possedute.', path: ['bondFinalPremiumQuantity'] });
  }
  // The typed quotas never exceed the quantity: a refusal in the reading line, never a save that
  // the row would then declare «da riassegnare» (lib/utils/assetSlice.ts).
  const mode = resolveOwnerSharesMode(data);
  const typed = typedOwnerShares(data.ownerShares, data.ownerMemberId, mode);
  if (typed.length > 0) {
    if (mode === 'percent') {
      const total = typed.reduce((sum, share) => sum + ('percent' in share ? share.percent : 0), 0);
      if (total > 100 + 1e-9) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Le percentuali intestate superano il 100%', path: ['ownerShares'] });
    } else if (!Number.isNaN(data.quantity) && summarizeSlices(typed.map(ownerShareSlice), data.quantity).needsReassignment) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Le quote intestate superano la quantità', path: ['ownerShares'] });
    }
  }
});

type OwnerSharesMode = 'percent' | 'units';

/** The default form of the quotas: % where the value is money (an account stays 50/50 as it moves), quote on a quoted instrument. */
function defaultOwnerSharesMode(type: AssetType, subCategory: string | undefined): OwnerSharesMode {
  return hasMarketPrice(type, subCategory) ? 'units' : 'percent';
}

function resolveOwnerSharesMode(data: Pick<AssetFormValues, 'ownerSharesMode' | 'type' | 'subCategory'>): OwnerSharesMode {
  return data.ownerSharesMode ?? defaultOwnerSharesMode(data.type, data.subCategory || undefined);
}

/** The quota rows that count, in the block's form: a positive figure, not the rest member's (its row is computed). */
function typedOwnerShares(shares: { memberId: string; amount: number }[] | undefined, restMemberId: string | undefined, mode: OwnerSharesMode): AssetOwnerShare[] {
  const rest = restMemberId && restMemberId !== '__none__' ? restMemberId : null;
  return (shares ?? [])
    .filter((share) => share.memberId !== rest && !Number.isNaN(share.amount) && share.amount > 0)
    .map((share) => (mode === 'percent' ? { memberId: share.memberId, percent: share.amount } : { memberId: share.memberId, units: share.amount }));
}

type AssetFormValues = z.infer<typeof assetSchema>;

interface AssetDialogProps {
  open: boolean;
  onClose: () => void;
  asset?: Asset | null;
  /**
   * Opens the TransactionDialog for a ledger asset: from the edit-mode read-only summary block
   * ("Registra operazione") and right after a ledger create. Wired by every host that also renders a
   * TransactionDialog (on 2026-12-15: Patrimonio, the Assistente's trade proposal, the first steps' path).
   */
  onRegisterTrade?: (asset: Asset) => void;
  /**
   * Create mode only: skip the type picker and open on step 2 for this type. «Aggiungi conto»
   * in the Liquidità tile passes `cash` — the reader has already said what they want, and a
   * «Che cosa vuoi aggiungere?» with eight choices answered a question they did not ask
   * (2026-09-14). Ignored in edit mode.
   */
  initialType?: AssetType;
  /**
   * Create mode only: the instrument already named elsewhere (the Assistente's trade card, 2026-11-30),
   * applied at the create reset beside `initialType`. Ignored in edit mode.
   */
  createPrefill?: { name?: string; ticker?: string; isin?: string; currency?: string };
  /** The control that opened the dialog: the focus goes back to it on close (`ResponsiveModal`). */
  returnFocusTo?: React.RefObject<HTMLElement | null>;
  /** The exit animation is over: a host that mounts the dialog only while open unmounts it here. */
  onExitComplete?: () => void;
  /** Create the asset at quantity 0 with no opening trade (Accumulo → Nuovo asset). */
  createEmpty?: boolean;
  /** Called with the new asset id after a successful create. */
  onCreated?: (assetId: string) => void;
}

/**
 * The words a refused submit names each field by, for the reading line («Mancano 2 campi:
 * Ticker e Nome»). A field absent here is named by its key, which is the bug to fix next.
 */
const FIELD_LABELS: Partial<Record<keyof AssetFormValues, string>> = {
  ticker: 'Ticker',
  displayTicker: 'Alias',
  name: 'Nome',
  isin: 'ISIN',
  type: 'Tipo',
  assetClass: 'Classe',
  subCategory: 'Sottocategoria',
  currency: 'Valuta',
  quantity: 'Quantità',
  manualPrice: 'Prezzo',
  averageCost: 'Prezzo di carico',
  taxRate: 'Aliquota fiscale',
  totalExpenseRatio: 'TER',
  leverageRatio: 'Leva',
  debtInterestRate: 'TAN',
  financedAssetId: 'Immobile finanziato',
  bondCouponRate: 'Tasso cedola',
  bondNominalValue: 'Valore nominale',
  bondMinimumLot: 'Taglio minimo',
  bondLotStep: 'Multipli di',
  bondFinalPremiumRate: 'Premio finale',
  bondFinalPremiumQuantity: 'Unità con diritto al premio',
  bondIndexationCoefficient: 'Coefficiente di indicizzazione',
  bondCouponRateSchedule: 'Tasso variabile',
  ownerShares: 'Intestatari',
};

const assetTypes: { value: AssetType; label: string }[] = [
  { value: 'stock', label: 'Azione' },
  { value: 'etf', label: 'ETF' },
  { value: 'bond', label: 'Obbligazione' },
  { value: 'crypto', label: 'Criptovaluta' },
  { value: 'commodity', label: 'Materia Prima' },
  { value: 'cash', label: 'Liquidità' },
  { value: 'realestate', label: 'Immobile' },
  { value: 'pensionFund', label: 'Fondo Pensione' },
  { value: 'loan', label: 'Prestito' },
];

/**
 * The three allocation roles, in the order a user should reason about them: the default first, then
 * the two ways an asset can be untouchable. The descriptions name the calculation each one drives —
 * without that, three near-identical switches (this, "Asset Liquido", "Casa di Abitazione") are
 * indistinguishable, which is exactly how the earlier boolean version misled.
 */
const ALLOCATION_ROLE_OPTIONS: { value: AllocationRole; label: string; description: string }[] = [
  {
    value: 'tradable',
    label: 'Ribilanciabile',
    description:
      'Lo puoi comprare e vendere liberamente. Conta nelle percentuali e compare in Ribilancia, Versa e Preleva. È il caso normale: ETF, azioni, obbligazioni, liquidità.',
  },
  {
    value: 'frozen',
    label: 'Non negoziabile',
    description:
      'È denaro investito a tutti gli effetti, ma non lo puoi muovere: fondo pensione vincolato, private equity. Conta nelle percentuali (così vedi il rischio vero), ma i piani non lo toccano mai e raggiungono il target muovendo gli altri asset.',
  },
  {
    value: 'excluded',
    label: "Escluso dall'allocazione",
    description:
      "Non fa parte del portafoglio investito: la casa in cui vivi. Esce del tutto dalla pagina Allocazione, denominatore incluso — tenercelo dentro terrebbe la classe Immobili fuori target per sempre, contro una vendita che non farai mai.",
  },
];

const assetClasses: { value: AssetClass; label: string }[] = [
  { value: 'equity', label: 'Azioni' },
  { value: 'bonds', label: 'Obbligazioni' },
  { value: 'crypto', label: 'Criptovalute' },
  { value: 'realestate', label: 'Immobili' },
  { value: 'cash', label: 'Liquidità' },
  { value: 'commodity', label: 'Materie Prime' },
  { value: 'trendFollowing', label: 'Trend Following' },
  { value: 'carry', label: 'Carry' },
];

/*
 * The fields typed key by key, watched WHERE they are read (since 2026-10-07). With their
 * `useWatch` at the dialog's root, every key in «Quantità» re-rendered the whole form — 562
 * components per key on the census, two commits each, with the React Compiler on: the compiler
 * compiles `AssetDialog` but leaves the step-2 form outside every memo scope, so nothing under the
 * root was skipped. Each preview or notice below is the only reader of its fields and subscribes to
 * them itself; the root keeps the watches that decide the form's SHAPE (type, class, the toggles,
 * the selects — one change per click) and the ISIN, which turns every bond label to «% del
 * nominale». `useWatch` for the render, `getValues` in the handlers, never `watch()` (AGENTS.md
 * § Dialog Form Reset).
 */
type AssetFormControl = Control<AssetFormValues>;

/** The scaling of a typed bond quote, from the three fields that decide it, watched here. */
function useBondQuoteBasis(control: AssetFormControl, knownCoefficient: number | undefined): BondQuoteBasis {
  const bondNominalValue = useWatch({ control, name: 'bondNominalValue' });
  const bondInflationIndexation = useWatch({ control, name: 'bondInflationIndexation' });
  const bondIndexationCoefficient = useWatch({ control, name: 'bondIndexationCoefficient' });
  return bondQuoteBasisOf({ bondNominalValue, bondInflationIndexation, bondIndexationCoefficient }, knownCoefficient);
}

/**
 * Edit mode, a non-ledger asset: a quantity moved by hand is capital in or out of the portfolio,
 * which the performance metrics only see through a cashflow entry.
 */
function QuantityChangeNotice({ control, previousQuantity }: { control: AssetFormControl; previousQuantity: number }) {
  const quantity = useWatch({ control, name: 'quantity' }) ?? 0;
  if (quantity > previousQuantity) {
    return (
      <p className="text-xs text-warning-foreground">
        Hai investito nuovo capitale? Se i fondi provengono dall&apos;esterno del portafoglio tracciato, registra un&apos;entrata nel cashflow per mantenere le metriche di performance accurate.
      </p>
    );
  }
  if (quantity < previousQuantity) {
    return (
      <p className="text-xs text-warning-foreground">
        Hai venduto questo asset? Se il ricavato è uscito dal portafoglio tracciato, registra un&apos;uscita nel cashflow per mantenere le metriche di performance accurate.
      </p>
    );
  }
  return null;
}

/** «≈ 0,9950 € per unità» under a purchase price typed as a Borsa Italiana quote. */
function BondPurchasePricePreview({
  control,
  knownCoefficient,
  isEuroIndexed,
}: {
  control: AssetFormControl;
  knownCoefficient: number | undefined;
  isEuroIndexed: boolean;
}) {
  const biPrice = useWatch({ control, name: 'averageCost' });
  const bondQuoteBasis = useBondQuoteBasis(control, knownCoefficient);
  if (!biPrice || isNaN(biPrice)) return null;
  const eurVal = resolveBondPrice(biPrice, bondQuoteBasis, true);
  return (
    <p className="text-xs font-medium text-primary">
      ≈ {formatNumberIt(eurVal, 4)} € per unità
      {isEuroIndexed ? ' (al coefficiente di indicizzazione inserito sotto)' : ''}
    </p>
  );
}

/** The euro value of a sample quote with the nominal (and coefficient) typed so far — inline text. */
function BondQuoteInEuro({ control, knownCoefficient, quote }: { control: AssetFormControl; knownCoefficient: number | undefined; quote: number }) {
  const bondQuoteBasis = useBondQuoteBasis(control, knownCoefficient);
  return <>{formatNumberIt(resolveBondPrice(quote, bondQuoteBasis, true), 4)}</>;
}

/**
 * Dynamic coupon preview based on current form values. The nominal defaults to 1 € exactly as the
 * saved bond will (effectiveBondNominal), so the preview and the first materialised coupon agree.
 * A rate of 0 is a zero coupon: no preview. A single coupon at maturity reads the two dates too:
 * it is the rate capitalised over the term (`calculateMaturityCouponPerShare`), so the owner can
 * check it against the MEF's scheda before saving.
 */
function CouponPreview({
  control,
  couponFrequency,
  inflationIndexation,
  isEuroIndexed,
  currency,
}: {
  control: AssetFormControl;
  couponFrequency: CouponFrequency | undefined;
  inflationIndexation: AssetFormValues['bondInflationIndexation'];
  isEuroIndexed: boolean;
  currency: string;
}) {
  const rate = useWatch({ control, name: 'bondCouponRate' });
  const nominal = effectiveBondNominal(useWatch({ control, name: 'bondNominalValue' }));
  const qty = useWatch({ control, name: 'quantity' });
  const typedCoefficient = useWatch({ control, name: 'bondIndexationCoefficient' });
  const issueDateStr = useWatch({ control, name: 'bondIssueDate' });
  const maturityDateStr = useWatch({ control, name: 'bondMaturityDate' });
  const atMaturity = couponFrequency ? isSingleCouponAtMaturity(couponFrequency) : false;
  const periods = couponFrequency && !atMaturity ? getPeriodsPerYear(couponFrequency) : null;
  const termYears = atMaturity && issueDateStr && maturityDateStr ? bondTermYears(new Date(issueDateStr), new Date(maturityDateStr)) : null;
  if (rate && !isNaN(rate) && (periods || termYears) && qty > 0) {
    const coefficient = isEuroIndexed && typedCoefficient && !isNaN(typedCoefficient) && typedCoefficient > 0
      ? typedCoefficient
      : 1;
    const perShare = termYears ? calculateMaturityCouponPerShare(rate, nominal, termYears) : (rate / 100 / (periods as number)) * nominal * coefficient;
    const total = perShare * qty;
    const label = termYears
      ? `Cedola unica a scadenza (${formatNumberIt(rate, 2)}% capitalizzato per ${formatNumberIt(termYears, 2)} anni)`
      : inflationIndexation === 'italia'
        ? 'Cedola minima (solo fisso)'
        : isEuroIndexed
          ? `Cedola stimata (al coefficiente ${formatNumberIt(coefficient, 5)})`
          : 'Cedola stimata';
    return (
      <p className="text-xs text-primary font-medium">
        → {label}: {formatNumberIt(perShare, 4)} {currency}/unità × {formatNumberIt(qty, 0)} = {formatNumberIt(total)} {currency} per pagamento
        {inflationIndexation === 'italia' && (
          <span className="block font-normal text-muted-foreground">La componente inflazione FOI si aggiunge a ogni periodo (inserita dalla tab Dividendi).</span>
        )}
        {isEuroIndexed && (
          <span className="block font-normal text-muted-foreground">Ogni cedola usa il coefficiente alla sua data di stacco (inserito dalla tab Dividendi).</span>
        )}
      </p>
    );
  }
  return (
    <div className="text-xs text-muted-foreground space-y-1">
      <p>Valore facciale di una unità nella tua valuta: decide cosa conta la quantità.</p>
      <p>• Quantità = nominale in euro, come sull&apos;estratto del broker (5.000 € di BTP → quantità 5000) → <strong>lascia vuoto</strong></p>
      <p>• Quantità = lotti da 1.000 € (5 lotti → quantità 5) → inserisci <strong>1000</strong></p>
    </div>
  );
}

/** The final premium a bond pays at maturity, on the entitled units when they are counted, on the quantity otherwise. */
function FinalPremiumPreview({ control, currency }: { control: AssetFormControl; currency: string }) {
  const premRate = useWatch({ control, name: 'bondFinalPremiumRate' });
  const nominal = effectiveBondNominal(useWatch({ control, name: 'bondNominalValue' }));
  const qty = useWatch({ control, name: 'quantity' });
  const counted = useWatch({ control, name: 'bondFinalPremiumQuantity' });
  if (premRate && !isNaN(premRate) && qty > 0) {
    const entitled = counted === undefined || isNaN(counted) ? qty : counted;
    const perShare = (premRate / 100) * nominal;
    const total = perShare * entitled;
    return (
      <p className="text-xs text-primary font-medium">
        → Premio stimato: {formatNumberIt(perShare, 4)} {currency}/unità × {formatNumberIt(entitled, 0)} unità con diritto = {formatNumberIt(total)} {currency} alla scadenza
      </p>
    );
  }
  return (
    <p className="text-xs text-muted-foreground">
      Bonus una-tantum pagato alla scadenza (es. 0.8% per BTP Valore)
    </p>
  );
}

/**
 * «Unità con diritto al premio»: how many of the units held the premium is owed on (owner, 2026-11-23).
 * A leaf of its own because it watches the rate: without a premium there is nothing to count.
 */
function PremiumQuantityField({
  control,
  registration,
  error,
}: {
  control: AssetFormControl;
  registration: UseFormRegisterReturn<'bondFinalPremiumQuantity'>;
  error: string | undefined;
}) {
  const premRate = useWatch({ control, name: 'bondFinalPremiumRate' });
  if (!premRate || isNaN(premRate) || premRate <= 0) return null;
  return (
    <div className="space-y-2">
      <Label htmlFor="bondFinalPremiumQuantity">Unità con diritto al premio</Label>
      <Input id="bondFinalPremiumQuantity" type="number" step="any" min="0" {...registration} />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">
        Le unità comprate all&apos;emissione e mai vendute: il premio spetta solo a queste. Un acquisto successivo non le
        aumenta. Vuoto = tutte le unità possedute.
      </p>
    </div>
  );
}

/**
 * The «Intestatari» rows (owner, 2026-10-17; lib/utils/assetSlice.ts): one input per member, in
 * PERCENT of the asset or in UNITS — quote of an instrument, euro of an account or a property —,
 * the % | quote switch above them (a `SegmentedPill`; % by default where the value is money, so
 * a joint account stays 50/50 as its balance moves, quote on a quoted instrument), the other
 * figure derived beside each row, and the LAST row the rest, computed and never typed: «In
 * comune» by default, or the last member when «Nessuna quota in comune» is on (then the rest
 * member's row moves last and reads what the others leave: «scrivo 40 a Paolo, Elena legge
 * 60 da sola»). Under the rows the sum («50% + 50% = 100%», «40 + 60 = 100 quote»); a sum past
 * the whole is red here and a refusal in the reading line at submit (the schema's superRefine),
 * never a save. Switching the form converts what is typed, so a figure keeps its meaning. A leaf:
 * it watches the quantity and the rows itself, so a key in «Quantità» re-renders this block and
 * not the form.
 */
function OwnerSharesRows({
  control,
  setValue,
  members,
  restMemberId,
  unitOf,
  errorMessage,
}: {
  control: AssetFormControl;
  setValue: UseFormSetValue<AssetFormValues>;
  members: readonly FamilyMember[];
  /** `ownerMemberId` as watched at the root: the member who takes the rest, '__none__' = in comune. */
  restMemberId: string;
  unitOf: { type: AssetType; subCategory?: string; currency: string };
  errorMessage?: string;
}) {
  const quantity = useWatch({ control, name: 'quantity' });
  const shares = useWatch({ control, name: 'ownerShares' }) ?? [];
  const chosenMode = useWatch({ control, name: 'ownerSharesMode' });
  const mode: OwnerSharesMode = chosenMode ?? defaultOwnerSharesMode(unitOf.type, unitOf.subCategory);
  const unit = sliceUnit(unitOf);
  const base = Number.isNaN(quantity) ? 0 : sliceBase(quantity);
  const rest = restMemberId !== '__none__' ? restMemberId : null;
  const noCommon = rest !== null && members.some((member) => member.id === rest);
  // The rest member's row goes last; the others keep the settings' order.
  const typedMembers = members.filter((member) => member.id !== rest);
  const amountOf = (memberId: string): number => {
    const share = shares.find((s) => s.memberId === memberId);
    return share && !Number.isNaN(share.amount) ? share.amount : 0;
  };
  const sliceOf = (amount: number): AssetSlice => (mode === 'percent' ? { percent: amount } : { units: amount });
  const typedSlices = typedMembers.map((member) => sliceOf(amountOf(member.id)));
  const budget = summarizeSlices(typedSlices, base);
  const typedPercent = typedMembers.reduce((sum, member) => sum + (mode === 'percent' ? amountOf(member.id) : 0), 0);
  // Over the whole: a percent block past 100, a units block past the quantity.
  const over = mode === 'percent' ? typedPercent > 100 + 1e-9 : budget.needsReassignment;
  const restPercent = Math.max(0, 100 - typedPercent);
  const restUnits = budget.freeUnits;
  const unitWord = sliceUnitLabel(unit);
  const modeWord = mode === 'percent' ? '%' : unitWord;
  const restLabel = noCommon ? `${members.find((member) => member.id === rest)?.name ?? ''} (il resto)` : 'In comune';

  // The figure typed in the block's form, and the other form derived beside it.
  const primary = (amount: number) => (mode === 'percent' ? formatOwnerPercent(amount) : formatOwnerUnits(amount, unit));
  const derived = (amount: number) =>
    mode === 'percent'
      ? `${formatOwnerUnits((amount / 100) * base, unit)}${unit.kind === 'units' ? ` ${unitWord}` : ''}`
      : base > 0
        ? formatOwnerPercent((amount / base) * 100)
        : '—';

  const updateAmount = (memberId: string, raw: string) => {
    const amount = raw === '' ? NaN : Number(raw);
    const next = shares.filter((s) => s.memberId !== memberId);
    setValue('ownerShares', Number.isNaN(amount) ? next : [...next, { memberId, amount }], { shouldValidate: !!errorMessage });
  };
  const switchMode = (next: OwnerSharesMode) => {
    if (next === mode) return;
    // The figures follow the switch: 50 % of 100 quote becomes 50 quote, and back.
    const converted = shares
      .filter((s) => !Number.isNaN(s.amount))
      .map((s) => ({ memberId: s.memberId, amount: Math.round((next === 'percent' ? (base > 0 ? (s.amount / base) * 100 : 0) : (s.amount / 100) * base) * 10000) / 10000 }));
    setValue('ownerShares', converted, { shouldValidate: !!errorMessage });
    setValue('ownerSharesMode', next, { shouldValidate: !!errorMessage });
  };
  const toggleNoCommon = (checked: boolean) => {
    // On: the last member takes the rest (its typed row, if any, is dropped — it is computed now).
    const last = members[members.length - 1];
    setValue('ownerMemberId', checked && last ? last.id : '__none__', { shouldValidate: !!errorMessage });
  };

  const restFigure = mode === 'percent' ? formatOwnerPercent(restPercent) : formatOwnerUnits(restUnits, unit);
  const wholeFigure = mode === 'percent' ? formatOwnerPercent(100) : `${formatOwnerUnits(base, unit)}${unit.kind === 'units' ? ` ${unitWord}` : ''}`;
  const sumWords = `${typedMembers.map((member) => primary(amountOf(member.id))).join(' + ')}${typedMembers.length > 0 ? ' + ' : ''}${restFigure} = ${wholeFigure}`;
  const overWords =
    mode === 'percent'
      ? `Le percentuali intestate (${formatOwnerPercent(typedPercent)}) superano il 100%.`
      : `Le quote intestate (${formatOwnerUnits(budget.assignedUnits, unit)}) superano la quantità (${wholeFigure}).`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">Forma delle quote</span>
        <SegmentedPill
          options={[{ value: 'percent', label: '%' }, { value: 'units', label: unitWord }] as const}
          value={mode}
          onChange={switchMode}
          layoutId="owner-shares-mode"
          ariaLabel="Forma delle quote"
          semantics="radio"
        />
      </div>
      <div className="space-y-2">
        {typedMembers.map((member) => {
          const id = `ownerShare-${member.id}`;
          const amount = amountOf(member.id);
          return (
            <div key={member.id} className="grid grid-cols-[1fr_auto_4.5rem] items-center gap-2">
              <Label htmlFor={id} className="truncate text-sm font-normal">{member.name}</Label>
              <div className="flex items-center gap-1.5">
                <Input
                  id={id}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  className="w-28 text-right font-mono tabular-nums"
                  value={shares.find((s) => s.memberId === member.id && !Number.isNaN(s.amount)) ? amount : ''}
                  onChange={(event) => updateAmount(member.id, event.target.value)}
                  aria-describedby={`${id}-derived`}
                />
                <span className="w-10 text-xs text-muted-foreground">{modeWord}</span>
              </div>
              <span id={`${id}-derived`} className="truncate text-right font-mono text-xs tabular-nums text-muted-foreground">{derived(amount)}</span>
            </div>
          );
        })}
        <div className="grid grid-cols-[1fr_auto_4.5rem] items-center gap-2" aria-live="polite">
          <span className="truncate text-sm text-muted-foreground">{restLabel}</span>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-9 w-28 items-center justify-end rounded-md border border-dashed border-border px-3 font-mono text-sm tabular-nums text-muted-foreground">
              {restFigure}
            </span>
            <span className="w-10 text-xs text-muted-foreground">{modeWord}</span>
          </div>
          <span className="truncate text-right font-mono text-xs tabular-nums text-muted-foreground">{derived(mode === 'percent' ? restPercent : restUnits)}</span>
        </div>
      </div>
      <p className={over || errorMessage ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
        {over ? overWords : errorMessage ?? sumWords}
      </p>
      {members.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <Label htmlFor="ownerNoCommon">Nessuna quota in comune</Label>
            <p className="text-xs text-muted-foreground">Il resto va a {members[members.length - 1].name}, anche le quote che arriveranno.</p>
          </div>
          <Switch id="ownerNoCommon" checked={noCommon} onCheckedChange={toggleNoCommon} />
        </div>
      )}
    </div>
  );
}

export function AssetDialog({ open, onClose, asset, onRegisterTrade, initialType, createPrefill, returnFocusTo, onExitComplete, createEmpty, onCreated }: AssetDialogProps) {
  // Primitives, not the object: a parent re-render must never re-reset a form the reader is typing in.
  const { name: prefillName, ticker: prefillTicker, isin: prefillIsin, currency: prefillCurrency } = createPrefill ?? {};
  const { user } = useAuth();
  const { ownerId } = useActiveAccount();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<1 | 2>(1);
  // The modal's reading IS the status line, so a refusal lands where the reader is looking.
  const [status, setStatus] = useState<ModalStatus>({ phase: 'idle' });
  const isEdit = !!asset;

  // Trade-ledger wiring (Phase C). Ledger assets (stock/etf/bond/crypto/commodity) manage quantity
  // and PMC through the ledger: edit becomes metadata-only, create makes the instrument empty and
  // hands it to the trade form for its first purchase (2026-11-23).
  const { data: ledgerMeta } = useAssetLedgerMeta(ownerId);
  const { data: ledgerAllAssets = [] } = useAssets(ownerId);
  // The settings document — the family members for the pensionFund «Membro famiglia» Select and
  // the allocation targets for the sub-category Select — from the ONE settings key (2026-09-29),
  // read only while the dialog is OPEN: Patrimonio mounts this dialog closed, and until
  // 2026-09-29 it read the targets at mount and the settings on its own key. A save in
  // Impostazioni invalidates the key, so it is picked up here too.
  const settingsQuery = useSettings(ownerId, { enabled: open });
  const settings = settingsQuery.data;
  // What `getTargets` used to read in a second round trip: the same document's `targets`.
  const allocationTargets = settings?.targets ?? null;
  const ledgerCashAssets = ledgerAllAssets.filter((a) => a.type === 'cash' && a.assetClass === 'cash');
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [showNewSubCategory, setShowNewSubCategory] = useState(false);
  const [newSubCategoryName, setNewSubCategoryName] = useState('');
  const [isAddingSubCategory, setIsAddingSubCategory] = useState(false);
  const [composition, setComposition] = useState<AssetComposition[]>([]);
  // The properties a loan can finance («Immobile finanziato»): the owner's real estate.
  const financeableProperties = ledgerAllAssets.filter((a) => a.type === 'realestate' && a.assetClass === 'realestate');
  // True once the user has picked an allocation role by hand — from then on the type/sub-category
  // driven suggestion stops overriding their choice.
  const [allocationRoleTouched, setAllocationRoleTouched] = useState(false);
  const [isLiquidTouched, setIsLiquidTouched] = useState(false);
  const [showCostBasis, setShowCostBasis] = useState(false);
  const [showTER, setShowTER] = useState(false);
  const [showBondDetails, setShowBondDetails] = useState(false);
  const [showStepUp, setShowStepUp] = useState(false);
  const [showCostCalculator, setShowCostCalculator] = useState(false);
  const [brokerEntries, setBrokerEntries] = useState<{ qty: string; price: string }[]>([{ qty: '', price: '' }]);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    getValues,
    getFieldState,
    formState: { errors, isSubmitting },
  } = useForm<AssetFormValues>({
    resolver: zodResolver(assetSchema),
    defaultValues: {
      currency: 'EUR',
      quantity: 0,
      isLiquid: true,
      autoUpdatePrice: true,
      isComposite: false,
      debtInterestRate: undefined,
      financedAssetId: '__none__',
      isPrimaryResidence: false,
      allocationRole: 'tradable',
      dividendCashAssetId: NO_DIVIDEND_ACCOUNT,
      bondMinimumLot: DEFAULT_BOND_MINIMUM_LOT,
      ownerShares: [],
    },
  });

  const { fields: tierFields, append: appendTier, remove: removeTier, replace: replaceTiers } = useFieldArray({
    control,
    name: 'bondCouponRateSchedule',
  });

  const selectedType = useWatch({ control, name: 'type' });
  const selectedAssetClass = useWatch({ control, name: 'assetClass' });
  const selectedSubCategory = useWatch({ control, name: 'subCategory' });
  const watchIsLiquid = useWatch({ control, name: 'isLiquid' });
  const watchAutoUpdatePrice = useWatch({ control, name: 'autoUpdatePrice' });
  const watchIsComposite = useWatch({ control, name: 'isComposite' });
  const watchCurrency = useWatch({ control, name: 'currency' });
  const watchIsin = useWatch({ control, name: 'isin' });
  const watchBondCouponFrequency = useWatch({ control, name: 'bondCouponFrequency' });
  const watchBondInflationIndexation = useWatch({ control, name: 'bondInflationIndexation' });
  const watchIsPrimaryResidence = useWatch({ control, name: 'isPrimaryResidence' });
  const watchAllocationRole = useWatch({ control, name: 'allocationRole' });
  const watchOwnerMemberId = useWatch({ control, name: 'ownerMemberId' });
  // A loan's property: one change per click, and it decides the class and the liquidity default.
  const watchFinancedAssetId = useWatch({ control, name: 'financedAssetId' });
  const watchStampDutyExempt = useWatch({ control, name: 'stampDutyExempt' });
  const watchDividendCashAssetId = useWatch({ control, name: 'dividendCashAssetId' });
  const watchPensionFamilyMemberId = useWatch({ control, name: 'pensionFamilyMemberId' });

  // Ledger gating:
  //  - isLedgerEdit: editing a ledger asset → quantity/PMC are read-only, submit via updateAssetMetadata.
  //  - isLedgerCreate: creating a ledger type on an account with the ledger → the instrument is created
  //    EMPTY and «Registra operazione» opens for its first purchase (2026-11-23: one form for every
  //    purchase), or, with createEmpty (Accumulo), it stays at 0. The form never asks the cached meta:
  //    a restored `null` may be stale (another device migrated the account), so the submit reads it
  //    fresh, and only an account with truly no ledger takes the classic create (at quantity 0).
  const isLedgerEdit = isEdit && !!asset && isLedgerAssetType(asset.type);
  const isLedgerCreate = !isEdit && !!selectedType && isLedgerAssetType(selectedType);
  // Accumulo → Nuovo asset: the position opens at quantity 0 and no trade form follows.
  const isEmptyLedgerCreate = !isEdit && !!createEmpty && isLedgerCreate;
  // The instrument's currency is the one its trades were recorded in: locked once it has any.
  const { data: assetTrades = [] } = useAssetTransactions(ownerId, asset?.id, { enabled: open && isLedgerEdit });
  const isCurrencyLocked = isLedgerEdit && !!asset && (asset.quantity !== 0 || assetTrades.length > 0);
  // The currency a silent lookup on the ticker found, shown under the select until the owner picks one.
  const [detectedCurrency, setDetectedCurrency] = useState<string | null>(null);
  // True when the bond's prices are Borsa Italiana quotes (% of par ↔ EUR conversion): a bond with
  // an ISIN, whatever its nominal — with the field empty one unit is 1 € of nominal
  // (`lib/utils/bondPricing.ts`). Used to show the % labels and apply the conversion on save.
  const isBondPctMode = isBondQuotedInPercent({
    type: selectedType,
    assetClass: selectedAssetClass,
    isin: watchIsin,
  });
  const isEuroIndexed = watchBondInflationIndexation === 'euro';
  // The latest coefficient the saved bond already knows (today or earlier) — the fallback of every
  // price the form resolves when the coefficient field is left empty.
  const knownCoefficient =
    asset?.bondDetails && resolveInflationIndexation(asset.bondDetails) === 'euro'
      ? (latestIndexationCoefficient(asset.bondDetails.indexationCoefficients, new Date()) ?? undefined)
      : undefined;

  // Field visibility based on asset type — applies to both create and edit modes.
  const isLoan = selectedType === 'loan';
  const newAsset_showTicker = selectedType !== 'cash' && selectedType !== 'realestate' && selectedType !== 'pensionFund' && !isLoan;
  // Every instrument of the trade ledger can store its ISIN (2026-12-07): an ETC is a commodity, a
  // crypto ETP a crypto, a bond ETF sits outside Azioni — and the allocation's targets recognise a
  // held instrument by the «Ticker o ISIN» pinned on their row (lib/utils/targetInstruments.ts).
  const newAsset_showISIN = isLedgerAssetType(selectedType);
  const newAsset_quantityLabel = selectedType === 'cash' ? 'Saldo' : selectedType === 'realestate' ? 'Valore stimato' : selectedType === 'pensionFund' ? 'Valore attuale' : isLoan ? 'Debito residuo' : 'Quantità';
  const newAsset_showAutoUpdate = selectedType !== 'cash' && selectedType !== 'realestate' && selectedType !== 'pensionFund' && !isLoan;
  const newAsset_showCostBasis = selectedType !== 'cash' && selectedType !== 'realestate' && selectedType !== 'pensionFund' && !isLoan;
  // TER applies to funds/ETC (ongoing management fee), never to a single stock. `commodity` and
  // `crypto` both double as either a direct spot holding (no TER) or an ETC wrapper around that
  // same underlying (e.g. WisdomTree Agriculture AIGA.MI, WisdomTree Physical Bitcoin) — the toggle
  // stays opt-in and off by default, so exposing it costs nothing for the spot case.
  const newAsset_showTER = selectedType === 'etf' || selectedType === 'commodity' || selectedType === 'crypto';
  // Leva: only ETFs can be leveraged/composite instruments.
  const newAsset_showLeverage = selectedType === 'etf';
  /** A composite ETF's leverage is the sum of its legs; a pension fund's legs sum 100. */
  const compositionTakesLeverage = selectedType === 'etf';
  const newAsset_showComposition = selectedType === 'etf' || selectedType === 'pensionFund';

  // Determine price source based on asset type
  const priceSource = selectedType === 'bond' && selectedAssetClass === 'bonds'
    ? 'Borsa Italiana'
    : 'Yahoo Finance';
  // `autoUpdatePrice` has no type-driven default: it is clamped at the boundary instead — see
  // `buildAssetFormDataFromValues`. `isLiquid` gets a create-mode suggestion below (touched-flag
  // pattern, same as allocationRole); what the switch says at submit is persisted as-is.

  // Suggest an allocation role for the two archetypal untouchable holdings, each getting the role
  // that actually fits it: a property is `excluded` (it is not an investment), private equity is
  // `frozen` (it IS an investment, you just cannot move it). This is a FORM default — visible in the
  // select before saving and one click from changed — never a read-time fallback: no existing
  // asset's role changes without the user asking. Once they pick a role, we stop steering.
  useEffect(() => {
    // A loan has no role of its own: it follows what it finances (`resolveAllocationRoleWithin`).
    if (isEdit || allocationRoleTouched || selectedType === 'loan') return;
    const suggested: AllocationRole =
      selectedAssetClass === 'realestate'
        ? 'excluded'
        : selectedSubCategory === 'Private Equity' || selectedType === 'pensionFund'
          ? 'frozen'
          : 'tradable';
    if (watchAllocationRole !== suggested) {
      setValue('allocationRole', suggested);
    }
  }, [
    isEdit,
    allocationRoleTouched,
    selectedAssetClass,
    selectedSubCategory,
    selectedType,
    watchAllocationRole,
    setValue,
  ]);

  // Same touched-flag pattern for liquidity: a property, a pension fund or a Private
  // Equity position created without touching the switch must NOT enter liquid net worth.
  // FORM default only — visible on the switch before saving, steering stops at the first
  // manual toggle, and no existing asset changes without the user asking (edit is out).
  useEffect(() => {
    if (isEdit || isLiquidTouched) return;
    const suggested = suggestIsLiquid(selectedType, selectedSubCategory, watchFinancedAssetId === '__none__' ? undefined : watchFinancedAssetId);
    if (watchIsLiquid !== suggested) {
      setValue('isLiquid', suggested);
    }
  }, [isEdit, isLiquidTouched, selectedType, selectedSubCategory, watchFinancedAssetId, watchIsLiquid, setValue]);

  // A loan's class follows what it finances (TYPE_TO_CLASS): a property puts it among the
  // Immobili, so the class still sums to the equity; none leaves it in Liquidità.
  useEffect(() => {
    if (selectedType !== 'loan') return;
    const suggested = loanClassOf(watchFinancedAssetId);
    if (selectedAssetClass !== suggested) setValue('assetClass', suggested);
  }, [selectedType, selectedAssetClass, watchFinancedAssetId, setValue]);

  // The three blocks below adjust UI state DURING render when the thing it follows changes
  // (React's "adjusting state when a prop changes"), never from an effect — a setter called
  // synchronously in an effect body is banned by `react-hooks/set-state-in-effect`. Each keeps
  // the previous value of its subject in state and acts only on a change; React re-renders
  // before committing, so the adjustment lands in the same paint. Source order matters: the
  // open/asset reset comes LAST, so on a reopen it has the final word over the two above it.

  // Auto-activate bond detail toggles for new bond assets
  // When type=bond and assetClass=bonds, automatically open the bond details and cost basis sections
  // so the user sees the available fields without needing to manually toggle them.
  // Only applies to new assets (!asset) to avoid overriding the user's existing saved state.
  const isNewBond = !asset && selectedType === 'bond' && selectedAssetClass === 'bonds';
  const [prevIsNewBond, setPrevIsNewBond] = useState(isNewBond);
  if (prevIsNewBond !== isNewBond) {
    setPrevIsNewBond(isNewBond);
    if (isNewBond) {
      setShowBondDetails(true);
      setShowCostBasis(true);
    }
  }

  // The composition switch is the form field itself; the entries are cleared when it turns off.
  const isComposite = !!watchIsComposite;
  const [prevIsComposite, setPrevIsComposite] = useState(isComposite);
  if (prevIsComposite !== isComposite) {
    setPrevIsComposite(isComposite);
    if (!isComposite) {
      setComposition([]);
    }
  }

  // Everything a reopen must reset that is NOT a form field: the step, the status line, the
  // touched flags, the section toggles, the composition and the calculator. Re-running on every
  // open is what makes a second "new asset" start clean — `asset` stays null between opens.
  // The form itself is reset in the effect further down: `reset`, `setValue` and `replaceTiers`
  // are not state setters. Patrimonio mounts this dialog only while it is open, where a
  // `useState(asset ? 2 : 1)` initializer would be right too; the reset stays here anyway, because
  // it is the one way that also holds for a host that keeps the dialog mounted (doc/guide/dialog.md
  // § Two-Step Create Dialogs), and two ways to open a dialog are one too many.
  const [openSubject, setOpenSubject] = useState<{ open: boolean; asset: Asset | null | undefined } | null>(null);
  if (!openSubject || openSubject.open !== open || openSubject.asset !== asset) {
    setOpenSubject({ open, asset });
    if (open) {
      setStatus({ phase: 'idle' });
      setDetectedCurrency(null);
      // A caller that already knows the type (the Liquidità tile's «Aggiungi conto») lands on
      // the form; the type is set by the reset effect below, from the same prop.
      setStep(asset || initialType ? 2 : 1);
      setAllocationRoleTouched(false);
      setIsLiquidTouched(false);
      // Reset calculator on every open to avoid stale data from previous session
      setShowCostCalculator(false);
      setBrokerEntries([{ qty: '', price: '' }]);
      if (asset) {
        // The legs are shown as EXPOSURE per 100 € (stored share × leverage): lib/utils/compositionExposure.ts.
        setComposition(
          asset.composition && asset.composition.length > 0
            ? storedToExposureLegs(asset.composition, asset.type === 'etf' ? asset.leverageRatio : undefined)
            : []
        );
        setShowCostBasis(!!((asset.averageCost && asset.averageCost > 0) || (asset.taxRate && asset.taxRate > 0)));
        setShowTER(!!(asset.totalExpenseRatio && asset.totalExpenseRatio > 0));
        setShowBondDetails(!!asset.bondDetails);
        // The step-up switch follows the saved schedule only when the asset HAS bond details;
        // without them it keeps its previous value, exactly as before this block existed.
        if (asset.bondDetails) {
          const schedule = asset.bondDetails.couponRateSchedule;
          setShowStepUp(!!(schedule && schedule.length > 0));
        }
      } else {
        setComposition([]);
        setShowCostBasis(false);
        setShowTER(false);
        setShowBondDetails(false);
        setShowStepUp(false);
      }
    }
  }

  useEffect(() => {
    // Re-run on every open so a second "new asset" dialog starts clean.
    // Without `open` in deps, `asset` stays null between opens and the effect never re-fires.
    if (!open) return;

    if (asset) {
      // Legacy fallback for documents saved before `isLiquid` existed — the same
      // predicate as the create-mode suggestion and calculateLiquidNetWorth.
      const defaultIsLiquid = asset.isLiquid !== undefined
        ? asset.isLiquid
        : suggestIsLiquid(asset.type, asset.subCategory, asset.financedAssetId);

      reset({
        ticker: asset.ticker,
        displayTicker: asset.displayTicker || undefined,
        name: asset.name,
        type: asset.type,
        assetClass: asset.assetClass,
        subCategory: asset.subCategory || '',
        currency: asset.currency,
        quantity: asset.quantity,
        // For bonds with ISIN, both currentPrice and averageCost are stored in EUR per unit but
        // both form fields use the Borsa Italiana convention (price per 100€ of nominal, same as
        // what the user sees on BI). Back-convert so the round-trip is consistent:
        // Firestore (EUR) → form (BI price) → onSubmit → Firestore (EUR).
        // Example: currentPrice=1042€, nominalValue=1000 → show 104.2 in form;
        //          currentPrice=0.93€, no nominal → show 93. A BTP€i divides by its latest
        //          coefficient too (the PMC by today's, an approximation the field says).
        ...((): { manualPrice: number | undefined; averageCost: number | undefined } => {
          const isBondPct = isBondQuotedInPercent(asset);
          const basis: BondQuoteBasis = {
            nominalValue: asset.bondDetails?.nominalValue,
            indexationCoefficient:
              asset.bondDetails && resolveInflationIndexation(asset.bondDetails) === 'euro'
                ? (latestIndexationCoefficient(asset.bondDetails.indexationCoefficients, new Date()) ?? undefined)
                : undefined,
          };
          const toBI = (eurVal: number) => toBorsaItalianaQuote(eurVal, basis);
          return {
            manualPrice: asset.currentPrice > 0
              ? (isBondPct ? toBI(asset.currentPrice) : asset.currentPrice)
              : undefined,
            averageCost: asset.averageCost
              ? (isBondPct ? toBI(asset.averageCost) : asset.averageCost)
              : undefined,
          };
        })(),
        // `?? undefined`, not `||`: a saved taxRate of 0 is legitimate and must survive a
        // round-trip through edit (`||` would treat 0 as falsy and blank the field).
        taxRate: asset.taxRate ?? undefined,
        totalExpenseRatio: asset.totalExpenseRatio || undefined,
        leverageRatio: asset.leverageRatio || undefined,
        stampDutyExempt: asset.stampDutyExempt || false,
        isLiquid: defaultIsLiquid,
        autoUpdatePrice: asset.autoUpdatePrice !== undefined ? asset.autoUpdatePrice : shouldUpdatePrice(asset.type, asset.subCategory),
        isComposite: !!(asset.composition && asset.composition.length > 0),
        debtInterestRate: asset.debtInterestRate || undefined,
        financedAssetId: asset.financedAssetId || '__none__',
        isPrimaryResidence: asset.isPrimaryResidence || false,
        allocationRole: resolveAllocationRole(asset),
        isin: asset.isin || undefined,
        dividendCashAssetId: asset.dividendCashAssetId || NO_DIVIDEND_ACCOUNT,
        // Here and not in the block below: a bond saved without details opens the section on its default lot.
        bondMinimumLot: effectiveBondMinimumLot(asset.bondDetails?.minimumLot),
        bondLotStep: asset.bondDetails?.lotStep,
        pensionProvider: asset.pensionFundDetails?.provider || undefined,
        pensionUnlockDate: asset.pensionFundDetails?.unlockDate || undefined,
        pensionFamilyMemberId: asset.pensionFundDetails?.familyMemberId || '__none__',
        ownerMemberId: asset.ownerMemberId || '__none__',
        ownerShares: (asset.ownerShares ?? []).map((share) => ({ memberId: share.memberId, amount: 'percent' in share ? share.percent : share.units })),
        // The block's form follows the stored rows; none stored, the type's default decides.
        ownerSharesMode: (asset.ownerShares ?? []).some((share) => 'percent' in share) ? 'percent' : (asset.ownerShares ?? []).length > 0 ? 'units' : undefined,
      });

      // Pre-fill the bond detail fields (the toggles were set during render, above)
      if (asset.bondDetails) {
        const bd = asset.bondDetails;
        // Convert Timestamp or Date to ISO date string for <input type="date">: the type says
        // Date, but a document read straight from Firestore still carries a Timestamp.
        const toDateStr = (d: Date | Timestamp): string => {
          const date = d instanceof Date ? d : d.toDate();
          return date.toISOString().split('T')[0];
        };
        setValue('bondCouponRate', bd.couponRate);
        setValue('bondCouponFrequency', bd.couponFrequency);
        setValue('bondIssueDate', toDateStr(bd.issueDate));
        setValue('bondMaturityDate', toDateStr(bd.maturityDate));
        setValue('bondNominalValue', bd.nominalValue);
        setValue('bondFinalPremiumRate', bd.finalPremiumRate);
        // Proposed on a held bond; a bond that holds nothing keeps what it stores, absent included, so
        // a save of its form never writes a count of 0.
        setValue(
          'bondFinalPremiumQuantity',
          asset.quantity > 0 ? Math.min(asset.quantity, bd.finalPremiumQuantity ?? asset.quantity) : bd.finalPremiumQuantity
        );
        setValue('bondInflationIndexation', resolveInflationIndexation(bd) ?? NO_INFLATION_INDEXATION);
        setValue('bondIndexationCoefficient', latestIndexationCoefficient(bd.indexationCoefficients, new Date()) ?? undefined);
        replaceTiers(bd.couponRateSchedule && bd.couponRateSchedule.length > 0 ? bd.couponRateSchedule : []);
      }
    } else {
      reset({
        ticker: prefillTicker ?? '',
        displayTicker: undefined,
        name: prefillName ?? '',
        isin: prefillIsin,
        type: initialType ?? 'etf',
        assetClass: TYPE_TO_CLASS[initialType ?? 'etf'],
        subCategory: '',
        currency: prefillCurrency ?? 'EUR',
        quantity: 0,
        manualPrice: undefined,
        averageCost: undefined,
        taxRate: undefined,
        totalExpenseRatio: undefined,
        leverageRatio: undefined,
        stampDutyExempt: false,
        isLiquid: true,
        autoUpdatePrice: true,
        isComposite: false,
        debtInterestRate: undefined,
        financedAssetId: '__none__',
        isPrimaryResidence: false,
        allocationRole: 'tradable',
        dividendCashAssetId: NO_DIVIDEND_ACCOUNT,
        bondCouponRate: undefined,
        bondCouponFrequency: undefined,
        bondIssueDate: undefined,
        bondMaturityDate: undefined,
        bondNominalValue: undefined,
        bondMinimumLot: DEFAULT_BOND_MINIMUM_LOT,
        bondLotStep: undefined,
        bondCouponRateSchedule: [],
        bondFinalPremiumRate: undefined,
        bondFinalPremiumQuantity: undefined,
        bondInflationIndexation: NO_INFLATION_INDEXATION,
        bondIndexationCoefficient: undefined,
        pensionProvider: undefined,
        pensionUnlockDate: undefined,
        pensionFamilyMemberId: '__none__',
        ownerMemberId: '__none__',
        ownerShares: [],
        ownerSharesMode: undefined,
      });
      replaceTiers([]);
    }
  }, [asset, reset, open, setValue, replaceTiers, initialType, prefillName, prefillTicker, prefillIsin, prefillCurrency]);

  // Selects the asset type in step 1, auto-derives the class, and advances to step 2
  const handleTypeSelect = (type: AssetType) => {
    setValue('type', type);
    setValue('assetClass', TYPE_TO_CLASS[type]);
    setStep(2);
  };

  // Get available sub-categories for the selected asset class
  const availableSubCategories = (): string[] => {
    if (!selectedAssetClass || !allocationTargets) return [];

    const assetClassConfig = allocationTargets[selectedAssetClass];
    if (!assetClassConfig?.subCategoryConfig?.enabled) return [];

    return assetClassConfig.subCategoryConfig.categories || [];
  };

  const isSubCategoryEnabled = (): boolean => {
    if (!selectedAssetClass || !allocationTargets) return false;

    const assetClassConfig = allocationTargets[selectedAssetClass];
    return assetClassConfig?.subCategoryConfig?.enabled || false;
  };

  const handleAddSubCategory = async () => {
    if (!user || !ownerId || !selectedAssetClass || !newSubCategoryName.trim()) {
      toast.error('Inserisci un nome per la sottocategoria');
      return;
    }

    try {
      setIsAddingSubCategory(true);
      await addSubCategory(ownerId, selectedAssetClass, newSubCategoryName.trim());
      toast.success(`Sottocategoria "${newSubCategoryName}" creata con successo!`);

      // Re-read the settings so the new sub-category is in the Select (every reader of the key sees it).
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings.all(ownerId) });

      // Seleziona automaticamente la nuova sottocategoria
      setValue('subCategory', newSubCategoryName.trim());

      // Reset
      setNewSubCategoryName('');
      setShowNewSubCategory(false);
    } catch (error) {
      console.error('Error adding subcategory:', error);
      toast.error(describeWriteError(error));
    }
    // After the try/catch, not in a `finally`: the React Compiler cannot lower try/finally.
    setIsAddingSubCategory(false);
  };

  const addCompositionEntry = () => {
    setComposition([...composition, { assetClass: 'equity', percentage: 0 }]);
  };

  const removeCompositionEntry = (index: number) => {
    setComposition(composition.filter((_, i) => i !== index));
  };

  const updateCompositionEntry = <K extends 'assetClass' | 'percentage' | 'subCategory'>(
    index: number,
    field: K,
    value: AssetComposition[K]
  ) => {
    const updated = [...composition];
    updated[index] = { ...updated[index], [field]: value };
    setComposition(updated);
  };

  // Get available sub-categories for a specific asset class in composition
  const getAvailableSubCategoriesForAssetClass = (assetClass: AssetClass): string[] => {
    if (!allocationTargets) return [];

    const assetClassConfig = allocationTargets[assetClass];
    if (!assetClassConfig?.subCategoryConfig?.enabled) return [];

    return assetClassConfig.subCategoryConfig.categories || [];
  };

  /**
   * Validate that composition percentages sum to 100%
   *
   * Teacher Note - Floating Point Tolerance:
   * We use a tolerance of 0.01% instead of exact equality to account for
   * floating-point rounding errors in JavaScript.
   *
   * Examples:
   * - 33.33% + 33.33% + 33.34% = 100.00% (valid)
   * - 33.33% + 33.33% + 33.33% = 99.99% (valid with tolerance)
   * - 30% + 30% + 30% = 90% (invalid - missing 10%)
   *
   * @returns true if composition is valid or not enabled
   */
  const compositionTotal = composition.reduce((sum, leg) => sum + leg.percentage, 0);

  const validateComposition = (): boolean => {
    if (!isComposite || composition.length === 0) return true;

    // The legs are exposure per 100 € (2026-12-07): on an ETF they may pass 100 — 90 + 60 is a fund
    // with a leverage of 1,5 — and never stay under it; a pension fund has no leverage, so exactly 100.
    const stored = exposureLegsToStored(composition, compositionTakesLeverage);
    if (stored.ok) return true;
    const total = formatPercentageIt(stored.total);
    setStatus({
      phase: 'error',
      message:
        stored.reason === 'below'
          ? `Le gambe della composizione sommano ${total}: devono arrivare almeno al 100%.`
          : compositionTakesLeverage
            ? `Le gambe della composizione sommano ${total}: la leva massima è 10 (1.000%).`
            : `Le percentuali della composizione devono sommare al 100%: adesso fanno ${total}.`,
    });
    return false;
  };

  // Weighted average cost across multiple broker positions.
  // Returns null when no valid (qty > 0, price > 0) entries exist.
  const calcWeightedAvg = (): number | null => {
    let totalQty = 0;
    let totalCost = 0;
    for (const e of brokerEntries) {
      const q = parseFloat(e.qty);
      const p = parseFloat(e.price);
      if (!isNaN(q) && q > 0 && !isNaN(p) && p > 0) {
        totalQty += q;
        totalCost += q * p;
      }
    }
    return totalQty > 0 ? totalCost / totalQty : null;
  };

  /**
   * Handle form submission - create or update asset
   *
   * Price Resolution Strategy (3 paths):
   * 1. Manual price provided → use it directly (user knows best)
   * 2. shouldUpdatePrice=true → fetch from Yahoo Finance API
   * 3. shouldUpdatePrice=false → use default price of 1 (cash, real estate)
   * 4. If all fail → set price to 0 as indicator for manual update
   */
  /**
   * A submit the client validation refused. The per-field messages stay under their fields,
   * but on a form three screens tall the READING has to say it (the status line, DESIGN.md →
   * The Status-Is-The-Reading Rule) and the first refused field has to come into view —
   * until 2026-09-14 the reading kept its idle sentence and `scrollTop` stayed at 0.
   */
  const onInvalid = (fieldErrors: FieldErrors<AssetFormValues>) => {
    const values = getValues();
    const form = document.getElementById(ASSET_FORM_ID);
    const fieldOf = (key: string) => form?.querySelector<HTMLElement>(`[name="${key}"], #${key}`) ?? null;
    // Named in the order the reader meets the fields, not in zod's (the custom ticker issue
    // comes last there while the Ticker input is the first on the form).
    const keys = (Object.keys(fieldErrors) as (keyof AssetFormValues)[]).sort((a, b) => {
      const ea = fieldOf(a);
      const eb = fieldOf(b);
      if (!ea || !eb) return ea ? -1 : eb ? 1 : 0;
      return ea.compareDocumentPosition(eb) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    const missing: string[] = [];
    const invalid: string[] = [];
    for (const key of keys) {
      const label = FIELD_LABELS[key] ?? key;
      const value = values[key];
      const isEmpty = value === undefined || value === '' || (typeof value === 'number' && Number.isNaN(value));
      (isEmpty ? missing : invalid).push(label);
    }
    setStatus({ phase: 'error', message: describeFormRefusal(missing, invalid) });

    const target = keys.length > 0 ? fieldOf(keys[0]) : null;
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      target.focus({ preventScroll: true });
    }
  };

  const onSubmit = async (data: AssetFormValues) => {
    if (!user || !ownerId) return;

    if (isComposite && !validateComposition()) {
      return;
    }

    // The save lives in a nested function so the try below wraps ONE await: the React Compiler
    // cannot lower try/finally, nor conditionals/logicals inside a try block. An early `return`
    // here leaves `save`, and `setFetchingPrice(false)` after the try/catch still runs, as the
    // `finally` did.
    const save = async () => {
      setFetchingPrice(true);

      // Bonds with ISIN use Borsa Italiana pricing (% of par convention).
      // This flag drives both price resolution and form data assembly.
      const isBondWithIsin =
        data.type === 'bond' &&
        data.assetClass === 'bonds' &&
        !!(data.isin?.trim());

      // Ledger flows (Phase C): edit is metadata-only; create makes the instrument empty and hands it
      // to the trade form (2026-11-23). Accumulo → Nuovo asset: an empty create never opens the trade
      // form, so it is excluded from ledgerCreateFlow whatever `ledgerMeta` says — it never reads it.
      const ledgerEditFlow = !!asset && isLedgerAssetType(asset.type);
      const emptyCreateFlow = !asset && !!createEmpty && isLedgerAssetType(data.type);
      // A cached `null` may be a restored one (IndexedDB) on an account migrated elsewhere: ask once.
      // An empty create never opens the trade form, so it never asks.
      const metaNow = !asset && !emptyCreateFlow && isLedgerAssetType(data.type) && ledgerMeta == null
        ? await fetchFreshLedgerMeta(queryClient, ownerId)
        : ledgerMeta;
      const ledgerCreateFlow = !asset && !emptyCreateFlow && isLedgerAssetType(data.type) && metaNow != null;

      // Step 1: Resolve current price using priority chain:
      //   Path 1 — manual entry
      //   Path 2 — fetch from Borsa Italiana / Yahoo Finance
      //   Path 3 — default 1 (cash, real estate, private equity)
      //   A ledger create has no purchase price here (2026-11-23): the trade form takes it.
      // The quote's currency is the net under the select, never over a currency the owner chose or
      // one the instrument's operations are recorded in.
      const keepsCurrency = getFieldState('currency').isDirty || isCurrencyLocked;
      let currentPrice = 1;
      let fetchedCurrentPriceEur: number | undefined;
      // What this save knows of the quote it fetched: written beside the price on a ledger edit, so the
      // row's warning does not wait for the night's job to learn that the ticker was corrected.
      let quoteStamp: QuoteStamp | null = null;

      if (data.manualPrice && !isNaN(data.manualPrice) && data.manualPrice > 0) {
        currentPrice = resolveBondPrice(data.manualPrice, bondQuoteBasisOf(data, knownCoefficient), isBondWithIsin);
        toast.success(`Prezzo manuale impostato: ${formatNumberIt(currentPrice)} ${data.currency}`);
      } else if (shouldUpdatePrice(data.type, data.subCategory)) {
        const fetched = await fetchMarketPrice(data.ticker, data.isin, bondQuoteBasisOf(data, knownCoefficient), isBondWithIsin);
        // Not for a bond priced on Borsa Italiana: its quote is a % of par, labelled EUR whatever the
        // bond is in, and the price job takes it every night with no comparison.
        if (!isBondWithIsin && keepsCurrency && quoteCurrencyDiffers(data.currency, fetched.currency)) {
          // The quote's price is in ITS currency (2026-12-07): stored under the one kept here it
          // would read 50 USD as 50 EUR — the same fund's line on another exchange, typed as ticker.
          // No price is taken from it (the instrument keeps the one it has; a new one has none), and
          // the daily job refuses the quote on the same rule (lib/helpers/priceUpdater.ts).
          currentPrice = asset?.currentPrice ?? 0;
          quoteStamp = resolveQuoteStamp({ price: fetched.price, refusedCurrency: fetched.currency });
          toast.warning(
            `${data.ticker} quota in ${fetched.currency}, lo strumento è in ${data.currency}: il prezzo non si aggiorna finché il ticker non è quello della linea in ${data.currency}.`,
          );
        } else {
          currentPrice = fetched.price;
          if (fetched.currency && !keepsCurrency) data.currency = fetched.currency;
          fetchedCurrentPriceEur = fetched.priceEur;
          // Borsa Italiana's page carries no time: the quote's is the read's, as in the price job.
          quoteStamp = resolveQuoteStamp({ price: fetched.price, quotedAt: fetched.quotedAt, readAt: isBondWithIsin ? new Date() : undefined });
        }
      }
      // An edit keeps the price in its field, so no quote is fetched: when the code changed, what the
      // instrument says of its quote (the mark, the time) was the old code's.
      const codeOf = (ticker: string | undefined, isin: string | undefined) => `${(ticker ?? '').trim().toUpperCase()}|${(isin ?? '').trim().toUpperCase()}`;
      if (!quoteStamp && asset && codeOf(data.ticker, data.isin) !== codeOf(asset.ticker, asset.isin)) quoteStamp = { kind: 'retargeted' };
      // A cash account is in euro: the ledger settles only on one (2026-11-23).
      if (data.type === 'cash') data.currency = 'EUR';

      // Step 2: Assemble bond details and full form payload
      // Only a bond's: the fields outlive a change of type, and a bond turned into an ETF went on being
      // scheduled coupons and a final premium (2026-12-04).
      const bondDetailsValue =
        data.type === 'bond' ? buildBondDetailsFromForm(data, showBondDetails, showStepUp, asset?.bondDetails, new Date()) : undefined;
      // A composite's legs are typed as exposure and stored as shares summing 100 with ONE leverage: the
      // sum of the legs IS the leverage, so the «Leva» field (hidden while composite) is not read.
      const storedLegs = isComposite ? exposureLegsToStored(composition, data.type === 'etf') : null;
      const storedComposition = storedLegs?.ok ? storedLegs.composition : composition;
      if (storedLegs?.ok && composition.length > 0) data.leverageRatio = storedLegs.leverageRatio;
      const formData: AssetFormData = {
        ...buildAssetFormDataFromValues(data, currentPrice, fetchedCurrentPriceEur, isComposite, storedComposition, isBondWithIsin, knownCoefficient),
        bondDetails: bondDetailsValue,
      };

      // Step 3: Persist asset
      let savedAssetId: string;
      // The instrument created empty for its first purchase, handed to the trade form after the close.
      let createdForTrade: Asset | null = null;
      if (ledgerEditFlow && asset) {
        // LEDGER EDIT — metadata only. Ledger types derive quantity/PMC from the trade ledger, so
        // this path MUST NOT go through updateAsset: its undefined→deleteField() for averageCost
        // would wipe the PMC on every metadata save. Strip the derived fields.
        if (!shouldUpdatePrice(data.type, data.subCategory)) {
          formData.currentPrice = asset.currentPrice;
        }
        const metadata: Partial<AssetFormData> = { ...formData };
        delete metadata.quantity;
        delete metadata.averageCost;
        await updateAssetMetadata(asset.id, metadata, quoteStamp);
        savedAssetId = asset.id;
        toast.success('Asset aggiornato con successo');

        // Conversion to pensionFund: the asset leaves the
        // ledger for good — pensionFund is not a LEDGER_ASSET_TYPE, so its trades would otherwise
        // sit as an orphan the Rendimenti "Capitale investito" aggregation still sums. Delete them
        // rather than leave a number that quietly stops matching the page it came from. Best-effort:
        // a failure here does not roll back the (already successful) type conversion.
        if (data.type === 'pensionFund' && ownerId) {
          try {
            await deleteAllAssetTransactionsForAsset(ownerId, asset.id);
            // Their fee rows stay as plain spending, unlinked (2026-11-12): Cashflow unlocks them.
            queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all(ownerId) });
          } catch (cleanupError) {
            console.error('Failed to clean up ledger trades after pensionFund conversion:', cleanupError);
            toast.error('Asset convertito, ma la pulizia del registro operazioni è fallita.');
          }
        }
      } else if (asset) {
        // Classic edit (cash / realestate): keep existing price for non-market-priced assets.
        if (!shouldUpdatePrice(data.type, data.subCategory)) {
          formData.currentPrice = asset.currentPrice;
        }
        await updateAsset(asset.id, formData);
        savedAssetId = asset.id;
        toast.success('Asset aggiornato con successo');
      } else if (emptyCreateFlow || ledgerCreateFlow) {
        // A ledger type is created EMPTY (quantity 0, no PMC) whichever path: the position opens with
        // the first purchase registered in «Registra operazione» (its 409 guard only fires on a
        // tracked quantity ≠ 0, which this asset never has until then). One form for every
        // purchase (2026-11-23): until then the ledger create carried its own opening purchase.
        // `createdEmpty`: with no ledger row it reads «mai comprato» (lib/utils/zeroQuantityChip.ts).
        savedAssetId = await createAsset(ownerId, { ...formData, quantity: 0, averageCost: undefined, createdEmpty: true }, quoteStamp);
        // Explicit here (not left to the caller's onClose) because this dialog is also mounted
        // standalone by the Accumulo tile/dialog, which has no reason to know about this cache key.
        queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
        if (emptyCreateFlow) {
          toast.success('Asset creato con successo');
          onCreated?.(savedAssetId);
        } else {
          toast.success('Strumento creato: ora registra il primo acquisto.');
          // The stored instrument, as the trade form reads it (its id, currency and bond details).
          createdForTrade = await getAssetById(savedAssetId);
        }
      } else {
        // Classic create (non-ledger, or ledger without meta → writes quantity/PMC directly).
        savedAssetId = await createAsset(ownerId, formData, quoteStamp);
        toast.success('Asset creato con successo');
      }

      // Step 4: Schedule coupon dividends for bonds with configured coupon details
      if (bondDetailsValue) {
        try {
          await scheduleCouponDividends(bondDetailsValue, data, savedAssetId, ownerId);
        } catch (couponError) {
          // Non-critical: asset was saved; coupon generation failed
          console.error('Error generating coupon dividend:', couponError);
          toast.error('Asset salvato, ma errore nella generazione della cedola automatica');
        }
      }

      onClose();
      if (createdForTrade) onRegisterTrade?.(createdForTrade);
    };

    try {
      await save();
    } catch (error) {
      console.error('Error saving asset:', error);
      setStatus({ phase: 'error', message: describeWriteError(error) });
    }
    setFetchingPrice(false);
  };

  // taxRate is asset metadata, not a ledger concept: the trade ledger derives quantity/PMC from
  // operations, but a single tax rate covers both capital gains AND dividends/coupons for the
  // asset (decision: one field, no separate dividendTaxRate). A render helper (not a nested
  // component) keeps one input registered across the three branches — non-ledger, ledger edit,
  // ledger create — without remounting it on every parent render.
  const renderTaxRateField = () => (
    <div className="space-y-2">
      <Label htmlFor="taxRate">Aliquota fiscale (%)</Label>
      <Input
        id="taxRate"
        type="number"
        step="0.01"
        min="0"
        max="100"
        {...register('taxRate', { valueAsNumber: true })}
        placeholder="es. 26"
      />
      {errors.taxRate && (
        <p className="text-sm text-destructive">{errors.taxRate.message}</p>
      )}
      <p className="text-xs text-muted-foreground">
        Percentuale di tassazione su plusvalenze e proventi (dividendi/cedole) (es. 26 per 26%)
      </p>
      {(selectedType === 'bond' || selectedAssetClass === 'bonds') && (
        <button
          type="button"
          onClick={() => setValue('taxRate', 12.5)}
          className="text-xs text-primary underline hover:no-underline"
        >
          Titoli di Stato italiani (BTP, CCT, BOT): imposta 12,5%
        </button>
      )}
    </div>
  );

  const isTypePicker = !isEdit && step === 1;

  // The select's options: the listed currencies, plus the form's own value when it is not listed.
  const currencyOptions: string[] = watchCurrency && !(INSTRUMENT_CURRENCIES as readonly string[]).includes(watchCurrency)
    ? [...INSTRUMENT_CURRENCIES, watchCurrency]
    : [...INSTRUMENT_CURRENCIES];

  // On a create of a ledger type, the ticker's blur asks the quote once, silently, for its currency:
  // it sets the select unless the owner has already picked one (2026-11-23).
  const detectCurrencyFromTicker = async () => {
    const values = getValues();
    if (isEdit || !isLedgerAssetType(values.type) || getFieldState('currency').isDirty) return;
    const ticker = values.ticker?.trim();
    if (!ticker) return;
    const isBondWithIsin = values.type === 'bond' && values.assetClass === 'bonds' && !!values.isin?.trim();
    const fetched = await fetchMarketPrice(ticker, values.isin, bondQuoteBasisOf(values, knownCoefficient), isBondWithIsin, { silent: true });
    if (!fetched.currency || getFieldState('currency').isDirty) return;
    setValue('currency', fetched.currency);
    setDetectedCurrency(fetched.currency);
  };

  // The reading IS the status line: what the form wants, what it is doing, how it went.
  const reading = describeModalStatus(
    isSubmitting || fetchingPrice ? { phase: 'submitting' } : status,
    {
      idle: isTypePicker
        ? ASSET_TYPE_PICKER_READING
        : describeAssetIntent({ isEdit, hasLedger: isLedgerEdit, isLedgerCreate: isLedgerCreate && !isEmptyLedgerCreate }),
      submitting: fetchingPrice ? 'Sto recuperando il prezzo di mercato.' : 'Sto salvando lo strumento.',
    },
  );

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      onExitComplete={onExitComplete}
      eyebrow={
        isTypePicker
          ? 'Patrimonio · Passo 1 di 2'
          : isEdit
            ? 'Patrimonio · Modifica strumento'
            // Step 2 keeps the counter: the eyebrow used to drop from «Passo 1 di 2» to the type alone.
            : `Patrimonio · Passo 2 di 2 · ${TYPE_CARDS.find((c) => c.type === selectedType)?.label ?? 'Nuovo strumento'}`
      }
      title={
        isEdit
          ? asset?.name || 'Modifica strumento'
          : isTypePicker
            ? 'Che cosa vuoi aggiungere?'
            : TYPE_CARDS.find((c) => c.type === selectedType)?.title ?? 'Nuovo strumento'
      }
      reading={reading}
      width="lg"
      footer={
        isTypePicker ? (
          <Button type="button" variant="outline" onClick={onClose}>
            Annulla
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={onClose}>
              Annulla
            </Button>
            <Button type="submit" form={ASSET_FORM_ID} disabled={isSubmitting || fetchingPrice}>
              {fetchingPrice
                ? 'Recupero prezzo...'
                : isSubmitting
                  ? 'Salvataggio...'
                  : asset
                    ? 'Salva modifiche'
                    : createEmpty
                      ? 'Crea e aggiungi al piano'
                      : isLedgerCreate
                        ? 'Crea e registra l’acquisto'
                        : 'Crea strumento'}
            </Button>
          </>
        )
      }
    >
        {/* Step 1: type picker — create mode only. No introductory paragraph: the reading line
            above already says what the type decides. */}
        {isTypePicker && (
          <div>
            {/* role="radiogroup" + role="radio" exposes mutually exclusive selection to screen readers.
                aria-checked reflects the form default (etf) until the user makes a choice. */}
            <div role="radiogroup" aria-label="Tipo di asset" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {TYPE_CARDS.map(({ type: t, label, Icon, description }, idx) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={selectedType === t}
                  onClick={() => handleTypeSelect(t)}
                  className={`flex items-start gap-3 rounded-lg border border-border p-4 text-left transition-colors duration-150 ease-out hover:bg-muted/50 hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring${idx === TYPE_CARDS.length - 1 && TYPE_CARDS.length % 2 !== 0 ? ' sm:col-span-2' : ''}`}
                >
                  <Icon className="h-5 w-5 mt-0.5 text-muted-foreground shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{label}</p>
                    <p className="text-xs text-muted-foreground leading-snug mt-0.5">{description}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: form — edit mode OR create mode after type selection */}
        {(isEdit || step === 2) && (
        <form id={ASSET_FORM_ID} autoComplete="off" onSubmit={handleSubmit(onSubmit, onInvalid)}>
          <div className="space-y-4">

          {/* Back to type picker — create mode only */}
          {!isEdit && (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors duration-150 -mt-1"
            >
              <ChevronLeft className="h-4 w-4" />
              Cambia tipo
            </button>
          )}

          {/* Classe Asset — ETF only, create mode.
              Every other type is silently derived from TYPE_TO_CLASS: an equity ETF, a bond ETF and
              a money-market ETF (e.g. XEON) are all `type: 'etf'`, and only the class tells them
              apart — that ambiguity doesn't exist for stock/bond/crypto/etc, so they don't get a
              picker. Defaults to 'equity' (set by `handleTypeSelect` in step 1), editable here
              before the suggestion effects below fire (allocationRole off `selectedAssetClass`,
              isLiquid off type/subCategory). Trend Following/Carry have no dedicated color/target yet in
              Impostazioni (doc/guide/allocazione.md § Allocation — the two plans and the leverage engine) — offered anyway since they exist for leveraged ETFs. */}
          {!isEdit && selectedType === 'etf' && (
            <div className="space-y-2">
              <Label htmlFor="assetClassEtf">Classe *</Label>
              <Select
                value={selectedAssetClass}
                onValueChange={(value) => setValue('assetClass', value as AssetClass)}
              >
                <SelectTrigger id="assetClassEtf">
                  <SelectValue placeholder="Seleziona classe" />
                </SelectTrigger>
                <SelectContent>
                  {assetClasses.map((assetClass) => (
                    <SelectItem key={assetClass.value} value={assetClass.value}>
                      {assetClass.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.assetClass && (
                <p className="text-sm text-destructive">{errors.assetClass.message}</p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Ticker hidden for cash/realestate (no market price needed) */}
            {newAsset_showTicker && (
            <div className="space-y-2">
              <Label htmlFor="ticker">Ticker *</Label>
              <Input
                id="ticker"
                {...register('ticker', { onBlur: () => void detectCurrencyFromTicker() })}
                placeholder="es. VWCE.DE"
              />
              {errors.ticker && (
                <p className="text-sm text-destructive">{errors.ticker.message}</p>
              )}
            </div>
            )}

            <div className={`space-y-2${!newAsset_showTicker ? ' sm:col-span-2' : ''}`}>
              <Label htmlFor="name">Nome *</Label>
              <Input
                id="name"
                {...register('name')}
                placeholder="es. Vanguard FTSE All-World"
              />
              {errors.name && (
                <p className="text-sm text-destructive">{errors.name.message}</p>
              )}
            </div>
          </div>

          {/* Alias visualizzato — hidden alongside the ticker */}
          {newAsset_showTicker && (
          <div className="space-y-2">
            <Label htmlFor="displayTicker">Alias visualizzato</Label>
            <Input
              id="displayTicker"
              {...register('displayTicker')}
              placeholder="es. CL2"
            />
            <p className="text-xs text-muted-foreground">
              Se impostato, sostituisce il ticker in tutta l&apos;app. Il ticker resta invariato per l&apos;aggiornamento prezzi.
            </p>
          </div>
          )}

          {/* ISIN — for every instrument of the trade ledger; hidden for cash, realestate, a fund, a loan */}
          {newAsset_showISIN && (
          <div className="space-y-2">
            <Label htmlFor="isin">ISIN</Label>
            <Input
              id="isin"
              {...register('isin')}
              placeholder="IE00B3RBWM25"
            />
            {errors.isin && (
              <p className="text-sm text-destructive">{errors.isin.message}</p>
            )}
            <p className="text-xs text-muted-foreground">
              Serve ai dividendi automatici (azioni/ETF), al prezzo delle obbligazioni MOT e a riconoscere lo strumento nei target dell&apos;allocazione
            </p>
          </div>
          )}

          {/* Where this instrument's dividends and coupons are credited — two brokers, two accounts.
              Only for the types that pay; the rule is lib/utils/dividendAccount.ts. */}
          {paysDividends(selectedType) && ledgerCashAssets.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="dividendCashAssetId">
                Conto di accredito {selectedType === 'bond' ? 'cedole' : 'dividendi'}{' '}
                <span className="font-normal text-muted-foreground">(opzionale)</span>
              </Label>
              <Select
                value={watchDividendCashAssetId ?? NO_DIVIDEND_ACCOUNT}
                onValueChange={(value) => setValue('dividendCashAssetId', value)}
              >
                <SelectTrigger id="dividendCashAssetId" aria-label="Conto di accredito dei pagamenti">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_DIVIDEND_ACCOUNT}>Predefinito (Impostazioni › Dividendi)</SelectItem>
                  {ledgerCashAssets.map((cash) => (
                    <SelectItem key={cash.id} value={cash.id}>
                      {cash.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Accreditato dal giorno del pagamento in poi: i pagamenti passati non muovono il conto.
              </p>
            </div>
          )}

          {/* Type + AssetClass selects — edit mode only; in create mode these are set in step 1 */}
          {isEdit && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="type">Tipo *</Label>
              <Select
                value={selectedType}
                onValueChange={(value) => {
                  const newType = value as AssetType;
                  setValue('type', newType);
                  // Re-derive the class from the new type, mirroring create's `handleTypeSelect` —
                  // except for `etf`, whose class stays whatever the user set in the Select below
                  // (decision 6: only ETF exposes a class choice; every other type is type-derived).
                  if (newType !== 'etf') {
                    setValue('assetClass', TYPE_TO_CLASS[newType]);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleziona tipo" />
                </SelectTrigger>
                <SelectContent>
                  {assetTypes.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.type && (
                <p className="text-sm text-destructive">{errors.type.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="assetClass">Classe *</Label>
              <Select
                value={selectedAssetClass}
                onValueChange={(value) =>
                  setValue('assetClass', value as AssetClass)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleziona classe" />
                </SelectTrigger>
                <SelectContent>
                  {assetClasses.map((assetClass) => (
                    <SelectItem key={assetClass.value} value={assetClass.value}>
                      {assetClass.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.assetClass && (
                <p className="text-sm text-destructive">
                  {errors.assetClass.message}
                </p>
              )}
            </div>
          </div>
          )}

          {isSubCategoryEnabled() && (
            <div className="space-y-2">
              <Label htmlFor="subCategory">
                Sottocategoria <span className="text-muted-foreground font-normal">(opzionale)</span>
              </Label>

              {showNewSubCategory ? (
                <div className="flex gap-2">
                  <Input
                    placeholder="Nuova sottocategoria"
                    value={newSubCategoryName}
                    onChange={(e) => setNewSubCategoryName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubCategory();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddSubCategory}
                    disabled={isAddingSubCategory || !newSubCategoryName.trim()}
                  >
                    {isAddingSubCategory ? 'Creazione...' : 'Crea'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowNewSubCategory(false);
                      setNewSubCategoryName('');
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                // __create_new__ is a sentinel value — intercepted in onValueChange
                // to open the inline creation form instead of setting the field.
                <Select
                  value={selectedSubCategory || NO_SUB_CATEGORY_VALUE}
                  onValueChange={(value) => {
                    if (value === '__create_new__') {
                      setShowNewSubCategory(true);
                    } else {
                      setValue('subCategory', value === NO_SUB_CATEGORY_VALUE ? '' : value);
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleziona sottocategoria" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_SUB_CATEGORY_VALUE} className="text-muted-foreground">
                      Nessuna
                    </SelectItem>
                    {availableSubCategories().length > 0 && <SelectSeparator />}
                    {availableSubCategories().map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                    <SelectSeparator />
                    <SelectItem value="__create_new__" className="text-primary">
                      <Plus className="h-3.5 w-3.5" />
                      Crea nuova sottocategoria
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* The currency is one of the list (lib/constants/currencies.ts) or the value already on
                the form (a legacy GBp, a code a lookup found). A cash account is in euro: no select. */}
            {selectedType !== 'cash' && (
            <div className={`space-y-2${(isLedgerEdit || isLedgerCreate) ? ' sm:col-span-2' : ''}`}>
              <Label htmlFor="currency">Valuta *</Label>
              <Select
                value={watchCurrency || 'EUR'}
                onValueChange={(value) => {
                  // Radix's hidden native select reports '' while a new code has no option yet: not a pick.
                  if (!value) return;
                  setValue('currency', value, { shouldDirty: true });
                  setDetectedCurrency(null);
                }}
                disabled={isCurrencyLocked}
              >
                <SelectTrigger id="currency" aria-label="Valuta">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencyOptions.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isCurrencyLocked && asset ? (
                <p className="text-xs text-muted-foreground">
                  La valuta non cambia: le operazioni sono registrate in {asset.currency}.
                </p>
              ) : detectedCurrency ? (
                <p className="text-xs text-muted-foreground">Valuta rilevata: {detectedCurrency}</p>
              ) : null}
              {errors.currency && (
                <p className="text-sm text-destructive">{errors.currency.message}</p>
              )}
            </div>
            )}

            {/* Quantity input — hidden for ledger types: on edit it is read-only (managed by the
                ledger), on create the instrument is born at 0 units and its first purchase is
                «Registra operazione»'s (2026-11-23). */}
            {!isLedgerEdit && !isLedgerCreate && (
            <div className={`space-y-2${selectedType === 'cash' ? ' sm:col-span-2' : ''}`}>
              {/* Label varies by type: cash = Saldo, realestate = Valore stimato, others = Quantità */}
              <Label htmlFor="quantity">{`${newAsset_quantityLabel} *`}</Label>
              <Input
                id="quantity"
                type="number"
                step="0.0001"
                {...register('quantity', { valueAsNumber: true })}
              />
              {errors.quantity && (
                <p className="text-sm text-destructive">{errors.quantity.message}</p>
              )}
              {selectedType === 'cash' && (
                <p className="text-xs text-muted-foreground">
                  Può essere negativo: una carta di credito è un conto in rosso fino all&apos;addebito. Per non contarla come liquidità da investire, escludila dall&apos;allocazione.
                </p>
              )}
              {isLoan && (
                <p className="text-xs text-muted-foreground">
                  Il capitale ancora dovuto oggi, come lo dice la banca: vale in negativo nel patrimonio. Le rate collegate lo
                  riducono da sole; per allinearlo alla banca correggilo qui.
                </p>
              )}
              {/* Show hint only in edit mode — in create mode there's no previous quantity to compare.
                  Quantity changes represent capital flowing in/out of the portfolio. */}
              {/* Not on a loan either: a changed principal is a correction of the debt, not capital. */}
              {isEdit && asset && selectedAssetClass !== 'cash' && !isLoan && (
                <QuantityChangeNotice control={control} previousQuantity={asset.quantity ?? 0} />
              )}
            </div>
            )}
          </div>

          {/* LEDGER EDIT — quantity + PMC are read-only (managed by the trade ledger). The two
              advisory hints and the cost-basis toggle/calculator are intentionally absent here. */}
          {isLedgerEdit && asset && (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="text-sm text-foreground">
                Quantità e PMC sono gestiti dal registro operazioni.
              </p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Quantità</p>
                  <p className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {asset.quantity.toLocaleString('it-IT', { maximumFractionDigits: 8 })}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">PMC</p>
                  <p className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {asset.averageCost ? formatCurrency(asset.averageCost, asset.currency, 4) : '—'}
                  </p>
                </div>
              </div>
              {newAsset_showCostBasis && renderTaxRateField()}
              {onRegisterTrade && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onRegisterTrade(asset);
                  }}
                >
                  Registra operazione
                </Button>
              )}
            </div>
          )}

          {/* LEDGER CREATE — no quantity, no price: the instrument is created empty, and the first
              purchase is registered in the trade form that opens after it (2026-11-23), or, with
              createEmpty (Accumulo → Nuovo asset), whenever a real buy is registered. */}
          {isLedgerCreate && (
            <div className="space-y-4 rounded-lg border p-4">
              <div className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
                {isEmptyLedgerCreate
                  ? 'Nessuna quantità né acquisto d’apertura: l’asset nasce a 0 quote e la posizione si apre col primo acquisto registrato nel Registro operazioni.'
                  : 'Lo strumento nasce a 0 quote: alla creazione si apre «Registra operazione» per il primo acquisto, con data, prezzo, commissione e conto.'}
              </div>
              {newAsset_showCostBasis && renderTaxRateField()}
            </div>
          )}

          {/* Dettagli Fondo Pensione — only for type pensionFund. Dates feed the tax/plafond engine
              (lib/utils/pensionDeduction.ts) and the FIRE lock-in (P3); none of it is required to
              save the asset, so every field stays optional here. */}
          {selectedType === 'pensionFund' && (
            <div className="space-y-4 rounded-lg border p-4">
              <div className="space-y-0.5">
                <Label>Dettagli fondo pensione</Label>
                <p className="text-xs text-muted-foreground">
                  Usati per il calcolo del beneficio fiscale e del plafond nella vista Previdenza.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="pensionProvider">Ente / Gestore</Label>
                <Input
                  id="pensionProvider"
                  {...register('pensionProvider')}
                  placeholder="es. Amundi, Fondo Cometa, PIP Poste Vita"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="pensionUnlockDate">Data di sblocco</Label>
                <Input
                  id="pensionUnlockDate"
                  type="date"
                  {...register('pensionUnlockDate')}
                />
                <p className="text-xs text-muted-foreground">Da quando il capitale è accessibile (uso FIRE).</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="pensionFamilyMemberId">Membro famiglia</Label>
                {(settings?.familyMembers ?? []).length > 0 ? (
                  <Select
                    value={watchPensionFamilyMemberId ?? '__none__'}
                    onValueChange={(value) => setValue('pensionFamilyMemberId', value)}
                  >
                    <SelectTrigger id="pensionFamilyMemberId">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Non assegnato</SelectItem>
                      <SelectSeparator />
                      {(settings?.familyMembers ?? []).map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Nessun membro configurato. Aggiungine uno in{' '}
                    <Link href="/dashboard/settings" className="text-primary underline hover:no-underline">
                      Impostazioni → Preferenze → Famiglia
                    </Link>{' '}
                    per collegare il beneficio fiscale a questo fondo.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Il beneficio fiscale in Previdenza si calcola per membro — un fondo non assegnato
                  resta visibile ma senza calcolo.
                </p>
              </div>

              <p className="text-xs text-muted-foreground border-t border-border/60 pt-3">
                I versamenti si registrano dalla vista{' '}
                <Link href="/dashboard/pension" className="text-primary underline hover:no-underline">
                  Previdenza
                </Link>
                , non da qui. Il valore sopra resta il saldo aggiornato manualmente dal tuo estratto conto.
              </p>
            </div>
          )}

          {/* Liquidità — the three switches below (liquid / non-rebalanceable / primary residence)
              each steer a DIFFERENT calculation, and the old copy never said which. Their
              descriptions now name the calculation they touch, and say what they leave alone. */}
          <div className="space-y-2 rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="isLiquid">Asset liquido</Label>
                <p className="text-xs text-muted-foreground">
                  Si converte rapidamente in contanti. Determina solo la divisione tra patrimonio
                  liquido e illiquido (Panoramica, FIRE): non tocca il ribilanciamento.
                </p>
              </div>
              <Switch
                id="isLiquid"
                checked={watchIsLiquid}
                onCheckedChange={(checked) => {
                  // A manual toggle ends the type-aware steering for this dialog session.
                  setIsLiquidTouched(true);
                  setValue('isLiquid', checked);
                }}
              />
            </div>
          </div>

          {/* Ruolo nell'allocazione — tre stati, non due switch sovrapposti. Le due domande
              ("fa parte del portafoglio investito?" e "lo posso muovere?") sono distinte, e
              confonderle era ciò che rendeva la vecchia coppia di flag indistinguibile.
              Not for a loan (2026-10-17): its role is DERIVED — it follows what it finances
              (`resolveAllocationRoleWithin`) — and the sentence below the loan's fields says so. */}
          {selectedType === 'loan' ? (
            <p className="rounded-lg border p-4 text-xs text-muted-foreground">
              In Allocazione il prestito segue ciò che finanzia: un mutuo sta con il suo immobile (dentro o
              fuori dall&apos;allocazione, e ne riduce il valore), un prestito personale riduce la Liquidità. Non
              compare mai in Ribilancia, Versa e Preleva.
            </p>
          ) : (
          <div className="space-y-3 rounded-lg border p-4">
            <div className="space-y-0.5">
              <Label htmlFor="allocationRole">Ruolo nell&apos;allocazione</Label>
              <p className="text-xs text-muted-foreground">
                Vale solo per la pagina Allocazione. Ovunque altro (Panoramica, Storico, FIRE)
                l&apos;asset conta sempre nel patrimonio.
              </p>
            </div>
            <Select
              value={watchAllocationRole ?? 'tradable'}
              onValueChange={(value) => {
                // Radix fires onValueChange('') when the controlled value is set while
                // the content is unmounted (no item to match — its "selected item
                // removed" cleanup). A real user pick is never empty: ignoring the
                // callback keeps the suggested role AND leaves the touched-flag armed.
                if (!value) return;
                setAllocationRoleTouched(true);
                setValue('allocationRole', value as AllocationRole);
              }}
            >
              <SelectTrigger id="allocationRole">
                {/* Explicit children: the suggestion effect writes this value while the
                    content is unmounted, and Radix's SelectValue has no item text to map
                    it to — it rendered an empty trigger for every suggested role. */}
                <SelectValue>
                  {ALLOCATION_ROLE_OPTIONS.find((o) => o.value === (watchAllocationRole ?? 'tradable'))?.label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {ALLOCATION_ROLE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {ALLOCATION_ROLE_OPTIONS.find((o) => o.value === (watchAllocationRole ?? 'tradable'))
                ?.description}
            </p>
          </div>
          )}

          {/* Intestatari (owner, 2026-10-17; lib/utils/assetOwnership.ts): whose this asset is,
              by QUOTA, among the members of Impostazioni › Famiglia — one row per member, the LAST
              row the rest, computed («In comune», or the last member with «Nessuna quota in
              comune»); the Panoramica's and Patrimonio's «Intestatari» tile and the Strumenti
              filter read it. Nothing typed and no rest member is «in comune», the absence of both
              fields. Not shown for a pension fund (its «Membro famiglia» IS its owner) nor for a
              loan that finances a property (it follows the property's quotas). */}
          {selectedType !== 'pensionFund' && (settings?.familyMembers ?? []).length > 0 && (
            <div id="ownerShares" tabIndex={-1} className="space-y-3 rounded-lg border p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="space-y-0.5">
                <Label>Intestatari</Label>
                <p className="text-xs text-muted-foreground">
                  A chi appartiene, in percentuale o in quote: le quote per persona in Panoramica e Patrimonio sommano gli asset
                  per intestatario, quelle in comune a parte. L&apos;ultima riga è il resto, calcolato.
                </p>
              </div>
              {selectedType === 'loan' && watchFinancedAssetId && watchFinancedAssetId !== '__none__' ? (
                <p className="text-xs text-muted-foreground">Un mutuo segue le quote dell&apos;immobile che finanzia.</p>
              ) : (
                <OwnerSharesRows
                  control={control}
                  setValue={setValue}
                  members={settings?.familyMembers ?? []}
                  restMemberId={watchOwnerMemberId ?? '__none__'}
                  unitOf={{ type: selectedType, subCategory: selectedSubCategory || undefined, currency: watchCurrency }}
                  errorMessage={errors.ownerShares?.message ?? (errors.ownerShares as { root?: { message?: string } } | undefined)?.root?.message}
                />
              )}
            </div>
          )}

          {/* autoUpdatePrice — hidden for cash/realestate (they don't use market prices) */}
          {newAsset_showAutoUpdate && (
          <div className="space-y-2 rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="autoUpdatePrice">Aggiornamento automatico del prezzo</Label>
                <p className="text-xs text-muted-foreground">
                  Indica se il prezzo deve essere aggiornato automaticamente da {priceSource}
                </p>
              </div>
              <Switch
                id="autoUpdatePrice"
                checked={watchAutoUpdatePrice}
                onCheckedChange={(checked) => setValue('autoUpdatePrice', checked)}
              />
            </div>
          </div>
          )}

          {/* Composizione — only shown for ETF */}
          {newAsset_showComposition && (
          <div className="space-y-2 rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="isComposite">Asset composto</Label>
                <p className="text-xs text-muted-foreground">
                  {compositionTakesLeverage
                    ? 'Un fondo su più classi, anche a leva: es. 90 Azioni e 60 Obbligazioni'
                    : 'Es. fondo pensione con mix di azioni e obbligazioni'}
                </p>
              </div>
              <Switch
                id="isComposite"
                checked={watchIsComposite}
                onCheckedChange={(checked) => setValue('isComposite', checked)}
              />
            </div>

            {isComposite && (
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <Label>{compositionTakesLeverage ? 'Esposizione per 100 € investiti' : 'Composizione percentuale'}</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addCompositionEntry}
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Aggiungi
                  </Button>
                </div>

                {composition.map((comp, index) => {
                  const subCategoriesForAssetClass = getAvailableSubCategoriesForAssetClass(comp.assetClass);
                  const hasSubCategories = subCategoriesForAssetClass.length > 0;

                  return (
                    // Each entry: asset class + % + delete on row 1; subcategory (full width) on row 2 if present.
                    // Two-call pattern for onValueChange was a stale-closure bug — batch both fields in one setComposition.
                    <div key={index} className="space-y-2">
                      <div className="grid grid-cols-[1fr_5rem_auto] gap-2 items-center">
                        <Select
                          value={comp.assetClass}
                          onValueChange={(value) => {
                            // Single setComposition call to avoid stale-closure overwrite
                            const updated = [...composition];
                            updated[index] = { ...updated[index], assetClass: value as AssetClass, subCategory: undefined };
                            setComposition(updated);
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Classe Asset" />
                          </SelectTrigger>
                          <SelectContent>
                            {assetClasses.map((ac) => (
                              <SelectItem key={ac.value} value={ac.value}>
                                {ac.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          max={compositionTakesLeverage ? 1000 : 100}
                          placeholder="%"
                          aria-label={`Percentuale della gamba ${index + 1}`}
                          value={comp.percentage || ''}
                          onChange={(e) =>
                            updateCompositionEntry(
                              index,
                              'percentage',
                              parseFloat(e.target.value) || 0
                            )
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="shrink-0"
                          onClick={() => removeCompositionEntry(index)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      {hasSubCategories && (
                        <Select
                          value={comp.subCategory || NO_SUB_CATEGORY_VALUE}
                          onValueChange={(value) =>
                            updateCompositionEntry(index, 'subCategory', value === NO_SUB_CATEGORY_VALUE ? undefined : value)
                          }
                        >
                          <SelectTrigger aria-label={`Sottocategoria della gamba ${index + 1}`}>
                            <SelectValue placeholder="Sottocategoria" />
                          </SelectTrigger>
                          <SelectContent>
                            {/* A leg may carry none — and a chosen one can be cleared (2026-12-07). */}
                            <SelectItem value={NO_SUB_CATEGORY_VALUE}>Nessuna</SelectItem>
                            {subCategoriesForAssetClass.map((cat) => (
                              <SelectItem key={cat} value={cat}>
                                {cat}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  );
                })}

                {composition.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Totale: {formatPercentageIt(compositionTotal)}{' '}
                    {!compositionTakesLeverage
                      ? '(deve essere 100%)'
                      : compositionTotal > 100.01
                        ? `→ leva ${formatNumberIt(compositionTotal / 100, 2)}×: in Allocazione ogni gamba conta per la sua esposizione.`
                        : '(100% = nessuna leva; oltre, la somma è la leva del fondo)'}
                  </p>
                )}
              </div>
            )}
          </div>
          )}

          {/* Prestito: the TAN its instalments are split on and the property it finances
              (types/assets.ts → LOAN_ASSET_TYPE). The debt itself is the «Debito residuo» field above. */}
          {isLoan && (
            <div className="space-y-4 rounded-lg border p-4">
              <div className="space-y-2">
                <Label htmlFor="debtInterestRate">
                  TAN (%) <span className="text-muted-foreground font-normal">(opzionale)</span>
                </Label>
                <Input
                  id="debtInterestRate"
                  type="number"
                  step="any"
                  min="0"
                  {...register('debtInterestRate', { valueAsNumber: true })}
                  placeholder="es. 3,2"
                />
                {errors.debtInterestRate && (
                  <p className="text-sm text-destructive">{errors.debtInterestRate.message}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Ogni rata «Debiti» collegata a questo prestito riduce il debito della sola quota capitale
                  (rata − debito × TAN / 12). Senza TAN, l&apos;intera rata riduce il debito. Un&apos;estinzione anticipata
                  va tutta in capitale.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="financedAssetId">
                  Immobile finanziato <span className="text-muted-foreground font-normal">(opzionale)</span>
                </Label>
                <Select value={watchFinancedAssetId || '__none__'} onValueChange={(value) => setValue('financedAssetId', value)}>
                  <SelectTrigger id="financedAssetId">
                    <SelectValue placeholder="Nessun immobile" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Nessun immobile (prestito personale)</SelectItem>
                    {financeableProperties.map((property) => (
                      <SelectItem key={property.id} value={property.id}>
                        {property.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Un mutuo sta nella classe Immobili accanto alla casa, che resta al suo valore lordo; un prestito
                  personale è liquidità negativa, come una carta di credito.
                </p>
              </div>
            </div>
          )}

          {/* Primary Residence - solo per immobili */}
          {selectedType === 'realestate' && selectedAssetClass === 'realestate' && (
            <div className="space-y-2 rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="isPrimaryResidence">Casa di abitazione</Label>
                  <p className="text-xs text-muted-foreground">
                    L&apos;immobile in cui vivi. Determina solo il net worth usato per il calcolo FIRE,
                    che può escluderlo (lo decidi nelle impostazioni FIRE): non tocca il
                    ribilanciamento, che dipende dal flag qui sopra.
                  </p>
                </div>
                <Switch
                  id="isPrimaryResidence"
                  checked={watchIsPrimaryResidence}
                  onCheckedChange={(checked) => setValue('isPrimaryResidence', checked)}
                />
              </div>
            </div>
          )}

          {/* Dettagli Cedole - only for bond assets in bonds class */}
          {selectedType === 'bond' && selectedAssetClass === 'bonds' && (
            <div className="space-y-2 rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="showBondDetails">Dettagli cedole</Label>
                  <p className="text-xs text-muted-foreground">
                    Configura il piano cedolare per generare automaticamente la prossima cedola
                  </p>
                </div>
                <Switch
                  id="showBondDetails"
                  checked={showBondDetails}
                  onCheckedChange={(checked) => {
                    setShowBondDetails(checked);
                    if (!checked) {
                      setValue('bondCouponRate', undefined);
                      setValue('bondCouponFrequency', undefined);
                      setValue('bondIssueDate', undefined);
                      setValue('bondMaturityDate', undefined);
                      setValue('bondNominalValue', undefined);
                      setValue('bondMinimumLot', DEFAULT_BOND_MINIMUM_LOT);
                      setValue('bondLotStep', undefined);
                      setValue('bondCouponRateSchedule', []);
                      setValue('bondFinalPremiumRate', undefined);
                      setValue('bondFinalPremiumQuantity', undefined);
                      setValue('bondInflationIndexation', NO_INFLATION_INDEXATION);
                      setValue('bondIndexationCoefficient', undefined);
                      setShowStepUp(false);
                    }
                  }}
                />
              </div>

              {showBondDetails && (
                <div className="mt-4 space-y-4">
                  {/* Inflation mechanism (BTP Italia vs BTP€i): changes the coupon-rate semantics below
                      and, for a BTP€i, the euro value of every Borsa Italiana quote (issue #341). */}
                  <div className="space-y-3 rounded-md border border-dashed p-3">
                    <div className="space-y-2">
                      <Label htmlFor="bondInflationIndexation">Indicizzazione all&apos;inflazione</Label>
                      <Select
                        value={watchBondInflationIndexation ?? NO_INFLATION_INDEXATION}
                        // The coefficient field is left alone on a switch: the builder and the price
                        // basis ignore it unless the mechanism is `euro`, and clearing it lost the
                        // value on a switch-and-back (owner's tour, 2026-09-11).
                        onValueChange={(value) =>
                          setValue('bondInflationIndexation', value as BondInflationIndexation | typeof NO_INFLATION_INDEXATION)
                        }
                      >
                        <SelectTrigger id="bondInflationIndexation" aria-label="Indicizzazione all'inflazione">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_INFLATION_INDEXATION}>Nessuna (tasso fisso o step-up)</SelectItem>
                          <SelectItem value="italia">BTP Italia — inflazione italiana FOI, pagata con la cedola</SelectItem>
                          <SelectItem value="euro">BTP€i — inflazione europea HICP, accumulata nel coefficiente</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        {watchBondInflationIndexation === 'italia'
                          ? "Cedola = tasso fisso minimo garantito + inflazione FOI del periodo, capitale rimborsato alla pari. Il tasso d'inflazione annunciato si inserisce dalla tab Dividendi prima di ogni stacco."
                          : isEuroIndexed
                            ? 'Cedola = tasso reale × coefficiente di indicizzazione alla data di stacco; la rivalutazione del capitale si accumula nel coefficiente e si incassa a scadenza. Il coefficiente alla data di stacco si inserisce dalla tab Dividendi.'
                            : 'Per un BTP Italia o un BTP€i scegli il meccanismo: cambia come si calcola la cedola e, per il BTP€i, quanto vale in euro la quotazione.'}
                      </p>
                    </div>
                    {isEuroIndexed && (
                      <div className="space-y-2">
                        <Label htmlFor="bondIndexationCoefficient">Coefficiente di indicizzazione di oggi</Label>
                        <Input
                          id="bondIndexationCoefficient"
                          type="number"
                          step="0.00001"
                          min="0"
                          inputMode="decimal"
                          {...register('bondIndexationCoefficient', { valueAsNumber: true })}
                          placeholder="es. 1.23456"
                        />
                        {errors.bondIndexationCoefficient && (
                          <p className="text-sm text-destructive">{errors.bondIndexationCoefficient.message}</p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          Dalla tabella giornaliera del MEF o dal contratto della banca. Moltiplica la quotazione di Borsa
                          Italiana (che è reale) per dare il valore in euro; vale anche per il prezzo di acquisto inserito
                          qui — se il coefficiente del giorno d&apos;acquisto era diverso, correggi l&apos;operazione dal
                          Registro. Senza coefficiente il valore resta al nominale reale (coefficiente 1).
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="bondCouponRate">
                        {watchBondInflationIndexation === 'italia'
                          ? 'Tasso Fisso Minimo Garantito (% annuo)'
                          : isEuroIndexed
                            ? 'Tasso Reale Annuo (%)'
                            : 'Tasso Cedolare Annuo (%) — 0 per uno zero coupon'}
                      </Label>
                      <Input
                        id="bondCouponRate"
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        {...register('bondCouponRate', { valueAsNumber: true })}
                        placeholder="es. 4.00"
                      />
                      {errors.bondCouponRate && (
                        <p className="text-sm text-destructive">{errors.bondCouponRate.message}</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="bondCouponFrequency">Periodicità delle cedole</Label>
                      <Select
                        value={watchBondCouponFrequency || ''}
                        onValueChange={(value) => setValue('bondCouponFrequency', value as CouponFrequency)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleziona periodicità" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="monthly">Mensile (12/anno)</SelectItem>
                          <SelectItem value="quarterly">Trimestrale (4/anno)</SelectItem>
                          <SelectItem value="semiannual">Semestrale (2/anno)</SelectItem>
                          <SelectItem value="annual">Annuale (1/anno)</SelectItem>
                          <SelectItem value="maturity">Unica a scadenza (BTP Valore Insieme)</SelectItem>
                        </SelectContent>
                      </Select>
                      {watchBondCouponFrequency === 'maturity' && (
                        <p className="text-xs text-muted-foreground">
                          Una sola cedola, pagata col rimborso: il tasso annuo si capitalizza per tutta la durata, come
                          per il BTP Valore Insieme.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="bondIssueDate">Data di emissione</Label>
                      <Input
                        id="bondIssueDate"
                        type="date"
                        {...register('bondIssueDate')}
                      />
                      {errors.bondIssueDate && (
                        <p className="text-sm text-destructive">{errors.bondIssueDate.message}</p>
                      )}
                      <p className="text-xs text-muted-foreground">Ancora del calendario cedolare</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="bondMaturityDate">Data di rimborso</Label>
                      <Input
                        id="bondMaturityDate"
                        type="date"
                        {...register('bondMaturityDate')}
                      />
                      {errors.bondMaturityDate && (
                        <p className="text-sm text-destructive">{errors.bondMaturityDate.message}</p>
                      )}
                      <p className="text-xs text-muted-foreground">Nessuna cedola oltre questa data</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bondNominalValue">
                      Valore nominale per unità ({watchCurrency}){' '}
                      <span className="text-muted-foreground/70 font-normal">(opzionale, 1 se vuoto)</span>
                    </Label>
                    <Input
                      id="bondNominalValue"
                      type="number"
                      step="0.01"
                      min="0"
                      {...register('bondNominalValue', { valueAsNumber: true })}
                      placeholder="es. 1000"
                    />
                    {errors.bondNominalValue && (
                      <p className="text-sm text-destructive">{errors.bondNominalValue.message}</p>
                    )}
                    <CouponPreview
                      control={control}
                      couponFrequency={watchBondCouponFrequency}
                      inflationIndexation={watchBondInflationIndexation}
                      isEuroIndexed={isEuroIndexed}
                      currency={watchCurrency}
                    />
                  </div>

                  {/* The lot (2026-11-23): what a bank trades at least and the step of every order (lib/utils/bondLot.ts) */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {(['bondMinimumLot', 'bondLotStep'] as const).map((name) => (
                        <div key={name} className="space-y-2">
                          <Label htmlFor={name}>
                            {name === 'bondMinimumLot' ? 'Taglio minimo' : 'Multipli di'} ({watchCurrency})
                            {name === 'bondLotStep' && <span className="text-muted-foreground/70 font-normal">(opzionale)</span>}
                          </Label>
                          <Input
                            id={name}
                            type="number"
                            step="any"
                            min="0"
                            {...register(name, { valueAsNumber: true })}
                            placeholder={name === 'bondMinimumLot' ? '1000' : 'come il taglio minimo'}
                          />
                          {errors[name] && <p className="text-sm text-destructive">{errors[name].message}</p>}
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Il nominale minimo che si può comprare e il passo di ogni ordine: 1.000 e 1.000 per i titoli di
                      Stato. Il piano di accumulo compra solo quantità che li rispettano.
                    </p>
                  </div>

                  {/* Step-Up Coupon Rate Schedule — not for a single coupon at maturity, which has one rate */}
                  {watchBondCouponFrequency !== 'maturity' && (
                  <div className="space-y-3 rounded-md border border-dashed p-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="showStepUp"
                        checked={showStepUp}
                        onChange={(e) => {
                          setShowStepUp(e.target.checked);
                          if (!e.target.checked) {
                            setValue('bondCouponRateSchedule', []);
                          }
                        }}
                        className="h-4 w-4 rounded"
                      />
                      <Label htmlFor="showStepUp" className="cursor-pointer font-normal">
                        Tasso variabile (step-up)
                      </Label>
                    </div>
                    {showStepUp && (
                      <div className="space-y-2">
                        <p className="text-xs text-muted-foreground">
                          Il tasso base sopra è usato come fallback se nessuna fascia corrisponde.
                        </p>
                        {tierFields.map((field, index) => (
                          // On mobile: 2-col grid → 4 children flow as 2 rows (Anno da|Anno a / Tasso|Delete).
                          // At sm+: custom 4-col template restores single-row layout.
                          <div key={field.id} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] items-end">
                            <div className="space-y-1">
                              {index === 0 && <Label className="text-xs">Anno da</Label>}
                              <Input
                                type="number"
                                min="1"
                                step="1"
                                placeholder="1"
                                {...register(`bondCouponRateSchedule.${index}.yearFrom`, { valueAsNumber: true })}
                              />
                            </div>
                            <div className="space-y-1">
                              {index === 0 && <Label className="text-xs">Anno a</Label>}
                              <Input
                                type="number"
                                min="1"
                                step="1"
                                placeholder="2"
                                {...register(`bondCouponRateSchedule.${index}.yearTo`, { valueAsNumber: true })}
                              />
                            </div>
                            <div className="space-y-1">
                              {index === 0 && <Label className="text-xs">Tasso (%)</Label>}
                              <Input
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                placeholder="2.50"
                                {...register(`bondCouponRateSchedule.${index}.rate`, { valueAsNumber: true })}
                              />
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeTier(index)}
                              className={`self-end ${index === 0 ? 'sm:mt-5' : ''}`}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => appendTier({ yearFrom: 1, yearTo: 2, rate: 0 })}
                          disabled={tierFields.length >= 5}
                          className="w-full"
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Aggiungi fascia {tierFields.length >= 5 && '(max 5)'}
                        </Button>
                      </div>
                    )}
                  </div>
                  )}

                  {/* Premio Finale */}
                  <div className="space-y-2">
                    <Label htmlFor="bondFinalPremiumRate">
                      Premio finale a scadenza (%){' '}
                      <span className="text-muted-foreground/70 font-normal">(opzionale)</span>
                    </Label>
                    <Input
                      id="bondFinalPremiumRate"
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      {...register('bondFinalPremiumRate', { valueAsNumber: true })}
                      placeholder="es. 0.80"
                    />
                    {errors.bondFinalPremiumRate && (
                      <p className="text-sm text-destructive">{errors.bondFinalPremiumRate.message}</p>
                    )}
                    <FinalPremiumPreview control={control} currency={watchCurrency} />
                  </div>

                  {/* A new bond has no field: the position that opens is entitled whole */}
                  {asset && asset.quantity > 0 && (
                    <PremiumQuantityField
                      control={control}
                      registration={register('bondFinalPremiumQuantity', { valueAsNumber: true })}
                      error={errors.bondFinalPremiumQuantity?.message}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Cost Basis Tracking — hidden for cash/realestate (no capital gains) and for ledger
              types (PMC is derived from the trade ledger: read-only on edit, set by the opening
              buy on create). */}
          {newAsset_showCostBasis && !isLedgerEdit && !isLedgerCreate && (
          <div className="space-y-2 rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="showCostBasis">Prezzo di carico (PMC)</Label>
                <p className="text-xs text-muted-foreground">
                  Abilita il calcolo di plusvalenze non realizzate e tasse stimate
                </p>
              </div>
              <Switch
                id="showCostBasis"
                checked={showCostBasis}
                onCheckedChange={(checked) => {
                  setShowCostBasis(checked);
                  if (!checked) {
                    setValue('averageCost', undefined);
                    setValue('taxRate', undefined);
                  }
                }}
              />
            </div>

            {showCostBasis && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Label htmlFor="averageCost">
                        {isBondPctMode
                          ? 'Prezzo di Carico (quotazione Borsa Italiana)'
                          : `Costo Medio per Azione (${watchCurrency})`}
                      </Label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCostCalculator((prev) => !prev);
                          if (!showCostCalculator) {
                            setBrokerEntries([{ qty: '', price: '' }]);
                          }
                        }}
                        className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                        Calcola PMC
                      </button>
                    </div>
                    <Input
                      id="averageCost"
                      type="number"
                      step="any"
                      min="0"
                      {...register('averageCost', { valueAsNumber: true })}
                      placeholder={isBondPctMode ? 'es. 100 (acquistato a 100 su Borsa Italiana)' : 'es. 85.1234'}
                    />
                    {errors.averageCost && (
                      <p className="text-sm text-destructive">{errors.averageCost.message}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {isBondPctMode
                        ? 'Inserire il prezzo di acquisto come riportato su Borsa Italiana (per 100€ di nominale).'
                        : 'Il costo medio di acquisto per singola azione/unità'}
                    </p>
                    {isBondPctMode && (
                      <BondPurchasePricePreview control={control} knownCoefficient={knownCoefficient} isEuroIndexed={isEuroIndexed} />
                    )}

                  </div>
                  {renderTaxRateField()}
                </div>

                {/* Inline multi-broker PMC calculator — full width, outside the 2-col grid */}
                {showCostCalculator && (
                  <div className="rounded-md border bg-muted/30 p-4 space-y-3">
                    <p className="text-sm font-medium">Calcola il costo medio ponderato da più broker</p>

                    <div className="space-y-2">
                      {brokerEntries.map((entry, idx) => (
                        // Flex outer keeps delete button inline at all widths.
                        // Inner grid-cols-2 gives both inputs equal space on any screen size.
                        <div key={idx} className="flex gap-2 items-center">
                          <div className="grid grid-cols-2 gap-2 flex-1">
                            <Input
                              type="number"
                              step="0.0001"
                              min="0"
                              placeholder="Quantità"
                              value={entry.qty}
                              onChange={(e) => {
                                const updated = [...brokerEntries];
                                updated[idx] = { ...updated[idx], qty: e.target.value };
                                setBrokerEntries(updated);
                              }}
                            />
                            <Input
                              type="number"
                              step="0.0001"
                              min="0"
                              placeholder={isBondPctMode ? 'Prezzo BI' : `Prezzo (${watchCurrency})`}
                              value={entry.price}
                              onChange={(e) => {
                                const updated = [...brokerEntries];
                                updated[idx] = { ...updated[idx], price: e.target.value };
                                setBrokerEntries(updated);
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setBrokerEntries(brokerEntries.filter((_, i) => i !== idx))}
                            className={`shrink-0 text-muted-foreground hover:text-destructive transition-colors ${brokerEntries.length <= 1 ? 'invisible' : ''}`}
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setBrokerEntries([...brokerEntries, { qty: '', price: '' }])}
                        className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                      >
                        <Plus className="h-3 w-3" />
                        Aggiungi broker
                      </button>

                      {(() => {
                        const avg = calcWeightedAvg();
                        if (avg === null) {
                          return <span className="text-xs text-muted-foreground">Inserisci almeno una riga valida</span>;
                        }
                        return (
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-semibold">
                              PMC: {avg.toLocaleString('it-IT', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
                              {isBondPctMode ? '' : ` ${watchCurrency}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setValue('averageCost', parseFloat(avg.toFixed(4)));
                                setShowCostCalculator(false);
                              }}
                              className="text-sm bg-primary text-primary-foreground rounded px-3 py-1 hover:opacity-90"
                            >
                              Usa
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          {/* TER — only shown for ETF, commodity and crypto (all can be ETC wrappers) */}
          {newAsset_showTER && (
          <div className="space-y-2 rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="showTER">TER (Total Expense Ratio)</Label>
                <p className="text-xs text-muted-foreground">
                  Costi annuali di gestione del fondo (es. ETF, fondi comuni)
                </p>
              </div>
              <Switch
                id="showTER"
                checked={showTER}
                onCheckedChange={(checked) => {
                  setShowTER(checked);
                  if (!checked) {
                    setValue('totalExpenseRatio', undefined);
                  }
                }}
              />
            </div>

            {showTER && (
              <div className="mt-4 space-y-2">
                <Label htmlFor="totalExpenseRatio">TER (%)</Label>
                <Input
                  id="totalExpenseRatio"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  {...register('totalExpenseRatio', { valueAsNumber: true })}
                  placeholder="es. 0.20"
                />
                {errors.totalExpenseRatio && (
                  <p className="text-sm text-destructive">{errors.totalExpenseRatio.message}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Percentuale annuale dei costi di gestione (es. 0.20 per 0.20%)
                </p>
              </div>
            )}
          </div>
          )}

          {/* Leva — ETF a leva / compositi. Empty = 1 (nessuna leva). */}
          {newAsset_showLeverage && !isComposite && (
          <div className="space-y-2 rounded-lg border p-4">
            <Label htmlFor="leverageRatio">Leva</Label>
            <div className="relative max-w-[160px]">
              <Input
                id="leverageRatio"
                type="number"
                step="0.01"
                min="1"
                max="10"
                placeholder="1"
                className="pr-7 font-mono tabular-nums"
                {...register('leverageRatio', { valueAsNumber: true })}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-sm text-muted-foreground">
                ×
              </span>
            </div>
            {errors.leverageRatio && (
              <p className="text-sm text-destructive">{errors.leverageRatio.message}</p>
            )}
            <p className="text-xs text-muted-foreground">
              Solo per ETF a leva su UNA classe (es. 2 = 2×): moltiplica l&apos;esposizione in
              Allocazione. Lascia vuoto per un ETF normale; un fondo su più classi si scrive
              come «Asset composto».
            </p>
          </div>
          )}

          {/* Stamp duty exemption (imposta di bollo) */}
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div className="space-y-0.5">
              <Label htmlFor="stampDutyExempt">Esente da imposta di bollo</Label>
              <p className="text-xs text-muted-foreground">
                Se attivo, questo asset non viene incluso nel calcolo dell&apos;imposta di bollo (es. fondi pensione, immobili)
              </p>
            </div>
            <Switch
              id="stampDutyExempt"
              checked={!!watchStampDutyExempt}
              onCheckedChange={(checked) => setValue('stampDutyExempt', checked)}
            />
          </div>

          {shouldUpdatePrice(selectedType, selectedSubCategory) && (
            <div className="space-y-2">
              <Label htmlFor="manualPrice">Prezzo manuale (opzionale)</Label>
              {/* `step="any"`: on edit the field is prefilled with the stored price back-converted to a
                  Borsa Italiana quote, which carries five decimals (97,38726) — a fixed step made the
                  browser's native validation refuse the form's own value (found 2026-09-11). */}
              <Input
                id="manualPrice"
                type="number"
                step="any"
                {...register('manualPrice', { valueAsNumber: true })}
                placeholder={
                  isBondPctMode
                    ? 'es. 104.20 (% del nominale, lascia vuoto per auto-recupero)'
                    : `Lascia vuoto per recupero automatico da ${priceSource}`
                }
              />
              {errors.manualPrice && (
                <p className="text-sm text-destructive">{errors.manualPrice.message}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {isBondPctMode ? (
                  <>
                    Inserire come % del nominale, come su Borsa Italiana (es. 104.20 →{' '}
                    <BondQuoteInEuro control={control} knownCoefficient={knownCoefficient} quote={104.2} /> € per unità con il
                    nominale indicato sotto{isEuroIndexed ? ' e il coefficiente di indicizzazione' : ''}). Lascia vuoto per recupero
                    automatico da {priceSource}.
                  </>
                ) : (
                  `Se inserisci un prezzo manuale, questo verrà utilizzato al posto del recupero automatico da ${priceSource}.`
                )}
              </p>
            </div>
          )}

          {/* color-mix() on --primary so the info box tracks the active theme colour. */}
          {(selectedType === 'realestate' || selectedType === 'pensionFund' || isLoan || selectedSubCategory === 'Private Equity' || shouldUpdatePrice(selectedType, selectedSubCategory)) && (
          <div className="rounded-lg bg-[color-mix(in_oklch,var(--primary)_8%,transparent)] border border-[color-mix(in_oklch,var(--primary)_20%,transparent)] p-3">
            <p className="text-sm text-foreground">
              <strong>Nota:</strong>
              {selectedType === 'realestate' && ' Per immobili, il prezzo deve essere aggiornato manualmente; un mutuo è un prestito a parte, collegato all’immobile.'}
              {isLoan && ' Il debito residuo scende con le rate «Debiti» collegate a questo prestito dal form spesa, e con un’estinzione anticipata.'}
              {selectedType === 'pensionFund' && " Per i fondi pensione, il valore va aggiornato manualmente quando arriva l'estratto conto: i versamenti registrati da Previdenza si sommano da soli."}
              {selectedSubCategory === 'Private Equity' && ' Per Private Equity, il prezzo deve essere aggiornato manualmente.'}
              {shouldUpdatePrice(selectedType, selectedSubCategory) && ` Puoi inserire un prezzo manuale nel campo apposito, oppure il prezzo verrà recuperato automaticamente da ${priceSource}. In caso di errore nel recupero automatico, potrai sempre impostare il prezzo manualmente.`}
            </p>
          </div>
          )}

          </div>
        </form>
        )}
    </ResponsiveModal>
  );
}

'use client';

/**
 * TransactionDialog — register / edit one trade in the asset ledger (Registro operazioni asset).
 *
 * Phase C UI over the Fase B Admin API. Three operation types share one form:
 *   - Compra  (buy)        → adds units at a price; optional fees + cash settlement.
 *   - Vendi   (sell)       → removes units; shows an ESTIMATED realized P&L preview run through the
 *                            SAME pure engine the server uses (Cross-Component Metric Consistency).
 *   - Rettifica (adjustment) → absolute reset of quantity + PMC (splits, corrections). No fees, no
 *                            settlement, no realized P&L.
 *
 * Correctness notes:
 *   - `priceEur` is server-resolved. On a foreign instrument (2026-11-23) the form previews it with
 *     the SAME pure rule the server applies (`resolveTradeFx`) on the ECB rate the server will read
 *     (`useFxRate`), or on the broker's euro total when the owner types it; the fee is typed in the
 *     instrument's currency. The authoritative figures come back in the mutation response.
 *   - The success toast fires AFTER the request resolves (toast-after-reconcile rule).
 *   - Bond quotes go through the SAME `resolveBondPrice` rule AssetDialog and the price cron use
 *     (`lib/utils/bondPricing.ts`) — never a re-implementation. A BTP€i's quote is real, so the
 *     form asks for the indexation coefficient at the trade date and the trade remembers it.
 *   - Baseline trades are locked to quantity/PMC/note edits; the type selector is
 *     disabled in edit mode (changing a trade's type is a delete+recreate, kept out of v1).
 *   - The date has ONE floor, the asset's own baseline (a migrated asset), and the future as the
 *     only ceiling: any past purchase is recorded with its real date (2026-09-13). A date in a
 *     past month turns the settlement clause into a warning — the balance moves today, not then.
 */

import type { AssetTransactionMutationResult } from '@/lib/services/assetTransactionService';
import { useEffect, useId, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { motion, useReducedMotion } from 'framer-motion';
import { toast } from 'sonner';
import Link from 'next/link';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { useSettings } from '@/lib/hooks/useSettings';
import { useExpenseCategories } from '@/lib/hooks/useExpenses';
import { expenseFeeCategoryLabel, normalizeExpenseFee, resolveExpenseFeeCategory } from '@/lib/utils/expenseFee';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import { useAssets } from '@/lib/hooks/useAssets';
import {
  useAssetTransactions,
  useCreateAssetTransaction,
  useUpdateAssetTransaction,
} from '@/lib/hooks/useAssetTransactions';
import {
  replayTransactions,
  replayTransactionsWithEffects,
  LedgerValidationError,
} from '@/lib/utils/assetTransactionUtils';
import {
  isBondQuotedInPercent,
  resolveBondPrice,
  toBorsaItalianaQuote,
  type BondQuoteBasis,
} from '@/lib/utils/bondPricing';
import { describeLotWarning, lotRuleOf } from '@/lib/utils/bondLot';
import { describePremiumWarning } from '@/lib/utils/bondPremium';
import { latestIndexationCoefficient, resolveInflationIndexation } from '@/lib/utils/couponUtils';
import { formatItalianDate, getItalyDateIso } from '@/lib/utils/dateHelpers';
import { useFxRate } from '@/lib/hooks/useFxRate';
import {
  describeTotalOff,
  formatFxPair,
  resolveTradeFx,
  TradeFxError,
  type EcbRate,
  type TradeFxInput,
  type TradeFxResolution,
} from '@/lib/utils/tradeFx';
import { toastAnnouncedDividends } from '@/components/assets/announcedDividendsToast';
import { toastPremium } from '@/components/assets/premiumToast';
import type { OpenedPositionParams } from '@/lib/services/couponScheduling';

import { cachedFormatCurrencyEUR, formatCurrency } from '@/lib/utils/formatters';
import {
  describeModalStatus,
  describeSettlementTiming,
  describeTradeIntent,
  describeWithheldTaxField,
  describeWriteError,
  describeTradeFeeField,
  TRADE_FEE_NEEDS_CATEGORY,
  TRADE_FEE_NOT_WRITTEN,
  type ModalStatus,
} from '@/lib/utils/dialogNarrative';
import { prefillWithheldTax, resolveWithheldTaxToSend } from '@/lib/utils/saleTax';
import { roundToCents } from '@/lib/utils/cents';
import { ACCRUED_LABELS } from '@/lib/utils/accruedRows';
import { ResponsiveModal } from '@/components/ui/responsive-modal';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { Asset } from '@/types/assets';
import type {
  AssetTransaction,
  AssetTransactionFormData,
  AssetTransactionType,
  AssetTransactionUpdateData,
} from '@/types/assetTransactions';
import { COSTUME_FRAME_RADIUS_CLASS } from '@/lib/constants/themeCostume';

// Sentinel for "no settlement account" — a Radix Select item value can never be the empty string.
const NO_SETTLEMENT = '__none__';

const TYPE_OPTIONS: { key: AssetTransactionType; label: string }[] = [
  { key: 'buy', label: 'Compra' },
  { key: 'sell', label: 'Vendi' },
  { key: 'adjustment', label: 'Rettifica' },
];

const transactionSchema = z.object({
  type: z.enum(['buy', 'sell', 'adjustment']),
  date: z.string(),
  // Numeric fields validated in the submit handler (per-type rules), kept permissive here so an
  // empty <input type="number"> (NaN) does not throw a raw zod error before the handler runs —
  // mirrors AssetDialog's `.or(z.nan())` convention.
  quantity: z.number().optional().or(z.nan()),
  pricePerUnit: z.number().optional().or(z.nan()),
  fees: z.number().min(0, 'Le commissioni non possono essere negative').optional().or(z.nan()),
  // A foreign instrument only (2026-11-23): the fee in its currency and the broker's euro total.
  feesNative: z.number().min(0, 'Le commissioni non possono essere negative').optional().or(z.nan()),
  settledTotalEur: z.number().positive('Il totale deve essere maggiore di zero').optional().or(z.nan()),
  linkedCashAssetId: z.string(),
  // Sell only: the tax the broker withheld, prefilled with the estimate (lib/utils/saleTax.ts).
  withheldTaxEur: z.number().min(0, 'Le tasse non possono essere negative').optional().or(z.nan()),
  // A bond in euro, buy or sell (2026-12-01): the accrued interest of the statement, net.
  accruedInterestEur: z.number().min(0, 'Il rateo non può essere negativo').optional().or(z.nan()),
  // BTP€i only: the indexation coefficient at the trade date (the quote is real, the euro is not).
  indexationCoefficient: z.number().positive('Il coefficiente deve essere positivo').optional().or(z.nan()),
  note: z.string().max(500, 'Massimo 500 caratteri').optional(),
});

type TransactionFormValues = z.infer<typeof transactionSchema>;

interface TransactionDialogProps {
  open: boolean;
  onClose: () => void;
  asset: Asset;
  /** Present = edit mode (same field-visibility logic as create). */
  transaction?: AssetTransaction | null;
  /**
   * Opens a new trade already filled in (the PAC's «Registra», the Assistente's trade card). Ignored in
   * edit mode. `pricePerUnit` is the form's own price field (a bond's quote in percent); `fees` is in the
   * instrument's currency — the euro field or, on a foreign instrument, the native one.
   */
  prefill?: {
    type: 'buy' | 'sell';
    quantity: number;
    linkedCashAssetId?: string;
    note?: string;
    date?: Date;
    pricePerUnit?: number;
    fees?: number;
    settledTotalEur?: number;
    withheldTaxEur?: number;
    /** Absent: the latest known. Null: the form asks for it (a redemption wants the maturity day's). */
    indexationCoefficient?: number | null;
    /** A line under the trade's figures: what the opener filled in, and what stays out of it. */
    hint?: string;
  };
  /** Where the focus goes back at close, for an opener that never held it (the Assistente's card). */
  returnFocusTo?: React.RefObject<HTMLElement | null>;
  /** Called once a NEW trade is saved: the server's result, the form data and the stored EUR unit price (the PAC links its line with them). */
  onCreated?: (result: AssetTransactionMutationResult, data: AssetTransactionFormData, priceEur: number) => void;
}

/**
 * The coupon of a bond bought from 0, its module loaded on demand: the coupon math stays out of
 * Patrimonio's first load (perf:budget). Module-level because the React Compiler cannot lower an
 * `import()` inside a component.
 */
async function scheduleCouponsForOpenedPositionLazily(params: OpenedPositionParams): Promise<void> {
  const { scheduleCouponsForOpenedPosition } = await import('@/lib/services/couponScheduling');
  await scheduleCouponsForOpenedPosition(params);
}

type AccruedModule = typeof import('@/lib/utils/accruedInterest');

/**
 * A bond's accrued interest, its module loaded on demand (2026-12-02): the proposal's coupon math
 * stays out of Patrimonio's first load (perf:budget). Module-level for the same reason as above.
 */
function loadAccruedModule(): Promise<AccruedModule> {
  return import('@/lib/utils/accruedInterest');
}

/** The preview of a foreign trade's euro side: the server's own rule, or why it cannot be read yet. */
type FxPreview =
  | { kind: 'resolved'; resolution: TradeFxResolution }
  | { kind: 'error'; code: TradeFxError['code']; ecbRate?: number };

/**
 * `resolveTradeFx` without the throw. Module-level so the component's memo wraps a plain call: the
 * React Compiler cannot lower conditionals inside a try block.
 */
function previewTradeFx(input: TradeFxInput): FxPreview {
  try {
    return { kind: 'resolved', resolution: resolveTradeFx(input) };
  } catch (error) {
    if (error instanceof TradeFxError) return { kind: 'error', code: error.code, ecbRate: error.ecbRate };
    throw error;
  }
}

/** A typed number, or undefined for an empty or non-positive field. */
function positiveOrUndefined(value: number | undefined): number | undefined {
  return value !== undefined && !isNaN(value) && value > 0 ? value : undefined;
}

/**
 * The sale's marginal realized P&L and its own taxable gain. Module-level so the component's
 * try/catch wraps a plain call: the React Compiler cannot lower `?.`/`??` inside a try block.
 */
function previewSaleEffect(
  base: AssetTransaction[],
  draft: AssetTransaction
): { value: number; taxableGain: number } {
  const replayed = replayTransactionsWithEffects([...base, draft]);
  const without = replayTransactions(base).realizedPnlEur;
  // The tax base is the draft's own effect: the fiscal gain, both fees deducted (2026-11-12).
  const taxableGain = replayed.effects.find((effect) => effect.transactionId === draft.id)?.taxableGainEur ?? 0;
  return { value: replayed.state.realizedPnlEur - without, taxableGain };
}

export function TransactionDialog({ open, onClose, asset, transaction, prefill, onCreated, returnFocusTo }: TransactionDialogProps) {
  const { ownerId } = useActiveAccount();
  const isDemo = useDemoMode();
  const reducedMotion = useReducedMotion();
  const layoutId = useId();
  const isEdit = !!transaction;
  // Primitives, not the `prefill` object: a parent re-render must never re-reset a form the reader is typing in.
  const {
    type: prefillType,
    quantity: prefillQuantity,
    linkedCashAssetId: prefillCash,
    note: prefillNote,
    pricePerUnit: prefillPrice,
    fees: prefillFees,
    settledTotalEur: prefillTotal,
    withheldTaxEur: prefillTax,
    indexationCoefficient: prefillCoefficient,
    hint: prefillHint,
  } = prefill ?? {};
  // The day as the form's own field holds it (the edit path's conversion).
  const prefillDateIso = prefill?.date ? getItalyDateIso(prefill.date) : undefined;
  const isBaseline = transaction?.isBaseline === true;

  const { data: allAssets = [] } = useAssets(ownerId);
  const { data: existingTransactions = [] } = useAssetTransactions(ownerId, asset.id, {
    enabled: open,
  });

  const createMutation = useCreateAssetTransaction(ownerId || '');
  const updateMutation = useUpdateAssetTransaction(ownerId || '');

  // Where a NEW fee lands (2026-11-12): the fee category of Impostazioni › Spese. Without one a
  // trade that carries no fee yet takes none — the server would write no row — and the field links
  // to the setting instead. A fee already saved stays editable: its row (or its legacy figure) is there.
  const settingsQuery = useSettings(ownerId, { enabled: open });
  const categoriesQuery = useExpenseCategories(ownerId, { enabled: open });
  const feeReading = settingsQuery.isLoading || categoriesQuery.isLoading;
  const feeCategory = feeReading ? undefined : resolveExpenseFeeCategory(categoriesQuery.data ?? [], settingsQuery.data);
  const storedFee = normalizeExpenseFee(transaction?.fees);
  const feeHint = describeTradeFeeField({
    reading: feeReading,
    categoryLabel: feeCategory ? expenseFeeCategoryLabel(feeCategory) : null,
    hasRow: !!transaction?.feeExpenseId,
    legacyFee: !!transaction && !transaction.feeExpenseId && storedFee !== null,
  });
  /** The success toast, with the decision-44 sentence when the fee's row could not be written. */
  const withFeeOutcome = (text: string, feeRow: string | undefined) =>
    feeRow === 'refused' ? `${text} · ${TRADE_FEE_NOT_WRITTEN}` : text;
  // The modal's reading IS the status line, so a failure lands there and not in a paragraph of
  // its own at the bottom of the form (DESIGN.md → The Status-Is-The-Reading Rule).
  const [status, setStatus] = useState<ModalStatus>({ phase: 'idle' });
  // True once the owner has typed in «Tasse trattenute»: from then on the estimate stops driving it.
  const [isTaxTyped, setIsTaxTyped] = useState(false);
  // The same for the rateo: the proposal fills the field until the owner types in it.
  const [isAccruedTyped, setIsAccruedTyped] = useState(false);

  // Cash accounts eligible as a settlement target: in euro only (2026-11-23) — the app counts a
  // foreign account's balance as euro, so a trade could never move it by the right figure.
  const cashAssets = useMemo(
    () => allAssets.filter((a) => a.type === 'cash' && a.assetClass === 'cash' && isEuroAccount(a)),
    [allAssets]
  );
  // An old trade settled on a foreign account keeps it until the owner picks another: the server
  // checks the currency only when the account changes (owner, 2026-11-23).
  const storedForeignAccount = useMemo(() => {
    const storedId = transaction?.linkedCashAssetId;
    if (!storedId) return undefined;
    const account = allAssets.find((a) => a.id === storedId);
    return account && !isEuroAccount(account) ? account : undefined;
  }, [allAssets, transaction]);

  // Bond % of par ↔ EUR conversion (same rule as AssetDialog and the price cron): a bond with an
  // ISIN, the nominal defaulting to 1 € per unit. A BTP€i also scales by its coefficient.
  const isBondWithIsin = isBondQuotedInPercent(asset);
  const bondNominal = asset.bondDetails?.nominalValue;
  const isBondPctMode = isBondWithIsin;
  const isEuroIndexed = !!asset.bondDetails && resolveInflationIndexation(asset.bondDetails) === 'euro';
  // The coefficient the form proposes: the trade's own on edit, else the latest one known today.
  const knownCoefficient = useMemo(
    () =>
      isEuroIndexed
        ? (transaction?.indexationCoefficient ?? latestIndexationCoefficient(asset.bondDetails?.indexationCoefficients, new Date()) ?? undefined)
        : undefined,
    [isEuroIndexed, transaction, asset.bondDetails]
  );

  // The Italian day (2026-12-02): in UTC, between midnight and 1 or 2 in the morning «today» was yesterday.
  const todayIso = useMemo(() => getItalyDateIso(new Date()), []);
  // The only floor a trade date has is the asset's OWN opening position (a migrated asset; the
  // replay refuses anything before it). An asset without a baseline accepts any past date, so a
  // purchase made years before the ledger existed is recorded with its real date (2026-09-13).
  const ownBaseline = useMemo(
    () => existingTransactions.find((t) => t.isBaseline === true),
    [existingTransactions]
  );
  const minDateIso = ownBaseline ? getItalyDateIso(ownBaseline.date) : undefined;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      type: 'buy',
      date: todayIso,
      quantity: undefined,
      pricePerUnit: undefined,
      fees: undefined,
      feesNative: undefined,
      settledTotalEur: undefined,
      linkedCashAssetId: NO_SETTLEMENT,
      withheldTaxEur: undefined,
      accruedInterestEur: undefined,
      indexationCoefficient: undefined,
      note: '',
    },
  });

  const type = useWatch({ control, name: 'type' });
  const date = useWatch({ control, name: 'date' });
  const quantity = useWatch({ control, name: 'quantity' });
  const pricePerUnit = useWatch({ control, name: 'pricePerUnit' });
  const fees = useWatch({ control, name: 'fees' });
  const feesNative = useWatch({ control, name: 'feesNative' });
  const settledTotalEur = useWatch({ control, name: 'settledTotalEur' });
  const linkedCashAssetId = useWatch({ control, name: 'linkedCashAssetId' });
  const withheldTaxEur = useWatch({ control, name: 'withheldTaxEur' });
  const accruedInterestEur = useWatch({ control, name: 'accruedInterestEur' });
  const indexationCoefficient = useWatch({ control, name: 'indexationCoefficient' });
  // The scaling of the typed quote, live: nominal per unit and (BTP€i) the typed coefficient.
  const quoteBasis = useMemo<BondQuoteBasis>(
    () => ({
      nominalValue: bondNominal,
      indexationCoefficient:
        isEuroIndexed && indexationCoefficient !== undefined && !isNaN(indexationCoefficient)
          ? indexationCoefficient
          : undefined,
    }),
    [bondNominal, isEuroIndexed, indexationCoefficient]
  );

  // The status line belongs to one opening over one trade: it goes back to idle during render
  // when that subject changes (React's "adjusting state when a prop changes") — the same
  // moments the reset effect below fires — never from the effect itself
  // (`react-hooks/set-state-in-effect`).
  const [statusSubject, setStatusSubject] = useState<{
    open: boolean;
    transaction: AssetTransaction | null | undefined;
    isBondPctMode: boolean;
    bondNominal: number | undefined;
  } | null>(null);
  if (
    !statusSubject ||
    statusSubject.open !== open ||
    statusSubject.transaction !== transaction ||
    statusSubject.isBondPctMode !== isBondPctMode ||
    statusSubject.bondNominal !== bondNominal
  ) {
    setStatusSubject({ open, transaction, isBondPctMode, bondNominal });
    if (open) {
      setStatus({ phase: 'idle' });
      setIsTaxTyped(false);
      setIsAccruedTyped(false);
    }
  }

  // Reset on open (Dialog Form Reset Pattern): include `open` in deps + `if (!open) return`, and
  // enumerate EVERY field in the new-record branch so stale values never carry across opens.
  // The instrument's currency as the broker quotes it: a legacy `GBp` is typed in pounds, as the
  // server's conversion already assumes.
  const currency = asset.currency === 'GBp' ? 'GBP' : (asset.currency || 'EUR').toUpperCase();
  const isEur = currency === 'EUR';

  useEffect(() => {
    if (!open) return;
    if (transaction) {
      // Back-convert the stored euro to the quote the user typed, with the coefficient the trade
      // remembers (or the latest known, for a trade saved before the field existed).
      const toBI = (eurVal: number) =>
        isBondPctMode
          ? toBorsaItalianaQuote(eurVal, { nominalValue: bondNominal, indexationCoefficient: knownCoefficient })
          : eurVal;
      reset({
        type: transaction.type,
        date: getItalyDateIso(transaction.date),
        quantity: transaction.quantity,
        pricePerUnit: toBI(transaction.pricePerUnit),
        fees: transaction.fees,
        feesNative: transaction.feesNative,
        settledTotalEur: transaction.settledTotalEur,
        linkedCashAssetId: transaction.linkedCashAssetId ?? NO_SETTLEMENT,
        withheldTaxEur: transaction.withheldTaxEur,
        accruedInterestEur: transaction.accruedInterestEur,
        indexationCoefficient: knownCoefficient,
        note: transaction.note ?? '',
      });
    } else {
      reset({
        type: prefillType ?? 'buy',
        date: prefillDateIso ?? todayIso,
        quantity: prefillQuantity,
        pricePerUnit: prefillPrice,
        fees: isEur ? prefillFees : undefined,
        feesNative: isEur ? undefined : prefillFees,
        settledTotalEur: isEur ? undefined : prefillTotal,
        linkedCashAssetId: prefillCash ?? NO_SETTLEMENT,
        withheldTaxEur: prefillTax,
        accruedInterestEur: undefined,
        indexationCoefficient: prefillCoefficient === undefined ? knownCoefficient : (prefillCoefficient ?? undefined),
        note: prefillNote ?? '',
      });
    }
  }, [open, transaction, prefillType, prefillQuantity, prefillCash, prefillNote, prefillDateIso, prefillPrice, prefillFees, prefillTotal, prefillTax, prefillCoefficient, isEur, reset, todayIso, isBondPctMode, bondNominal, knownCoefficient]);

  const isAdjustment = type === 'adjustment';
  const heldQuantity = asset.quantity;
  // A bond's lot warns and never blocks (owner, 2026-11-23); in an edit the held quantity already counts this trade.
  const lotWarning = isEdit ? null : describeLotWarning({ type, quantity, heldQuantity, rule: lotRuleOf(asset), currency: asset.currency });
  // Nor does its final premium (owner, 2026-11-23): what a sale gives up, or that a purchase earns none.
  const premiumWarning = isEdit ? null : describePremiumWarning({ type, quantity, heldQuantity, asset, currency: asset.currency, tradeDayIso: date || todayIso });

  // Native price the engine sees (bond BI quote → EUR-per-unit; everything else passthrough).
  const resolvedPricePerUnit = useMemo(() => {
    if (pricePerUnit === undefined || isNaN(pricePerUnit)) return undefined;
    return resolveBondPrice(pricePerUnit, quoteBasis, isBondWithIsin);
  }, [pricePerUnit, quoteBasis, isBondWithIsin]);

  // The two foreign fields: a buy or a sale on a foreign instrument, never an adjustment or a baseline.
  const showsForeignFields = !isEur && !isAdjustment && !isBaseline;
  // A fee saved in euro before 2026-11-23 lives inside a euro total typed alone (owner, 2026-11-23):
  // it stays until the owner writes it in the currency.
  const legacyFeeEur = !isEur && transaction && transaction.feesNative === undefined ? storedFee : null;
  const typedFeesNative = positiveOrUndefined(feesNative);
  const typedTotal = positiveOrUndefined(settledTotalEur);
  const keepsLegacyFee = legacyFeeEur !== null && typedFeesNative === undefined;

  // The ECB rate the server will read for this day (the server reads it for every foreign trade).
  const fxRateQuery = useFxRate(open && !isEur ? currency : undefined, date || undefined);
  const ecb: EcbRate | null = fxRateQuery.data ?? null;

  const hasQuantity = quantity !== undefined && !isNaN(quantity) && quantity > 0;
  const fxPreview = useMemo((): FxPreview | null => {
    if (isEur || resolvedPricePerUnit === undefined || !hasQuantity) return null;
    if (type === 'adjustment' || isBaseline) {
      // A position reset converts its price at the day's rate, nothing else.
      if (!ecb) return { kind: 'error', code: 'no-rate' };
      return {
        kind: 'resolved',
        resolution: { priceEur: resolvedPricePerUnit * ecb.rate, feesEur: 0, fxRate: ecb.rate, fxSource: ecb.isLatest ? 'ecb-latest' : 'ecb' },
      };
    }
    return previewTradeFx({
      type,
      quantity,
      pricePerUnit: resolvedPricePerUnit,
      feesNative: typedFeesNative ?? 0,
      legacyFeesEur: keepsLegacyFee ? (legacyFeeEur ?? undefined) : undefined,
      settledTotalEur: typedTotal,
      ecb,
    });
  }, [isEur, resolvedPricePerUnit, hasQuantity, type, isBaseline, ecb, quantity, typedFeesNative, keepsLegacyFee, legacyFeeEur, typedTotal]);
  const fxResolution = fxPreview?.kind === 'resolved' ? fxPreview.resolution : null;
  const isStatementTotal = fxResolution?.fxSource === 'statement';
  const totalOffMessage =
    showsForeignFields && fxPreview?.kind === 'error' && fxPreview.code === 'total-off' && fxPreview.ecbRate !== undefined
      ? describeTotalOff(currency, fxPreview.ecbRate)
      : null;

  // The euro side the summary and the sale's P&L read: the typed figures on EUR, the resolution on a foreign one.
  // A bond's accrued interest (2026-12-01): a buy or a sale of a bond in euro, never a baseline.
  const showsAccrued = asset.type === 'bond' && isEur && !isAdjustment && !isBaseline;
  const accruedEur = showsAccrued ? (positiveOrUndefined(accruedInterestEur) ?? 0) : 0;
  const [accruedModule, setAccruedModule] = useState<AccruedModule | null>(null);
  useEffect(() => {
    if (!open || !showsAccrued || accruedModule) return;
    let live = true;
    void loadAccruedModule().then((loaded) => {
      if (live) setAccruedModule(loaded);
    });
    return () => {
      live = false;
    };
  }, [open, showsAccrued, accruedModule]);
  // On create the proposal follows quantity and date; an edit shows what the trade stores.
  const accruedProposal = useMemo(
    () =>
      accruedModule && !isEdit && showsAccrued && hasQuantity && date
        ? accruedModule.proposeAccruedInterest(asset, quantity, date)
        : null,
    [accruedModule, isEdit, showsAccrued, hasQuantity, date, asset, quantity]
  );
  useEffect(() => {
    if (!open || isEdit || !showsAccrued || isAccruedTyped || !accruedModule) return;
    setValue('accruedInterestEur', accruedProposal?.amount);
    // `type`: buy ↔ sell empties the field and the proposal is the same object, so without it the
    // field stayed empty under its «Proposto: …» line (2026-12-02).
  }, [open, isEdit, showsAccrued, isAccruedTyped, accruedModule, accruedProposal, type, setValue]);
  const accruedPastMonth = accruedModule && accruedEur > 0 && date ? accruedModule.describeAccruedPastMonth(date, todayIso) : null;

  const priceEurPreview = isEur ? resolvedPricePerUnit : fxResolution?.priceEur;
  const feesEur = isEur ? (fees && !isNaN(fees) && fees > 0 ? fees : 0) : (fxResolution?.feesEur ?? 0);

  const summary = useMemo(() => {
    if (priceEurPreview === undefined || !hasQuantity) return null;
    const gross = quantity * priceEurPreview;
    if (type === 'buy') return { totalEur: gross + feesEur + accruedEur };
    if (type === 'sell') return { totalEur: gross - feesEur + accruedEur };
    return { totalEur: gross }; // adjustment: new position value at the new PMC
  }, [priceEurPreview, hasQuantity, quantity, feesEur, accruedEur, type]);

  // The line naming the rate the preview used, or why there is none yet.
  const fxLine = useMemo((): string | null => {
    if (isEur || !fxPreview) return null;
    if (fxPreview.kind === 'error') {
      if (fxPreview.code !== 'no-rate') return null;
      return fxRateQuery.isLoading ? 'Leggo il cambio…' : 'Cambio non disponibile: il totale si calcola al salvataggio.';
    }
    const { fxRate, fxSource } = fxPreview.resolution;
    const pair = formatFxPair(currency, fxRate);
    if (fxSource === 'statement') return `Cambio dal tuo totale: ${pair}`;
    const estimated = summary ? ` · totale stimato ${cachedFormatCurrencyEUR(summary.totalEur)}` : '';
    if (fxSource === 'ecb') return `Cambio BCE del ${formatItalianDate(`${date}T12:00:00`)}: ${pair}${estimated}`;
    return `Cambio BCE più recente, quello del giorno non è disponibile: ${pair}${estimated}`;
  }, [isEur, fxPreview, fxRateQuery.isLoading, currency, summary, date]);

  // Estimated realized P&L for a sell: replay the SAME engine on the prospective sequence and take
  // the marginal realized versus the current sequence (delta of cumulative realized). Reuses the one
  // engine so the preview always agrees with the server figure (up to the estimated FX).
  const realizedPreview = useMemo((): { value: number; taxableGain: number } | { error: string } | null => {
    if (type !== 'sell') return null;
    if (resolvedPricePerUnit === undefined || priceEurPreview === undefined || !hasQuantity) {
      return null;
    }
    const priceEur = priceEurPreview;
    const draft: AssetTransaction = {
      id: transaction?.id ?? '__draft__',
      userId: ownerId || '',
      assetId: asset.id,
      type: 'sell',
      date: new Date(),
      quantity,
      pricePerUnit: resolvedPricePerUnit,
      priceEur,
      fees: feesEur > 0 ? feesEur : undefined,
      isBaseline: false,
      createdAt: transaction?.createdAt ?? new Date(),
      updatedAt: new Date(),
    };
    // Exclude the edited trade so an edit re-prices against the rest of the history.
    const base = existingTransactions.filter((t) => t.id !== transaction?.id);
    try {
      return previewSaleEffect(base, draft);
    } catch (error) {
      if (error instanceof LedgerValidationError) return { error: error.userMessage };
      return { error: 'Sequenza non valida.' };
    }
  }, [type, resolvedPricePerUnit, priceEurPreview, hasQuantity, quantity, feesEur, asset, existingTransactions, transaction, ownerId]);

  // «Tasse trattenute» on a NEW sale follows the estimate until the owner types in it: the gain
  // moves with quantity, price and fees, and a prefill frozen at the first keystroke would be the
  // estimate of another trade. An edit never prefills — it shows what the trade stores, and an old
  // sale with no tax stays empty, or re-saving it would lower its account today.
  const estimatedTax = prefillWithheldTax(
    realizedPreview && 'value' in realizedPreview ? realizedPreview.taxableGain : null,
    asset.taxRate
  );
  useEffect(() => {
    // A tax the opener prefilled is the owner's word (the Assistente's card): the estimate does not overwrite it.
    if (!open || isEdit || type !== 'sell' || isTaxTyped || prefillTax !== undefined) return;
    setValue('withheldTaxEur', estimatedTax);
  }, [open, isEdit, type, isTaxTyped, prefillTax, estimatedTax, setValue]);

  const taxEur = type === 'sell' && withheldTaxEur !== undefined && !isNaN(withheldTaxEur) && withheldTaxEur > 0 ? withheldTaxEur : 0;
  const hasSettlement = linkedCashAssetId !== NO_SETTLEMENT;

  // A new trade never settles on a foreign account: a prefill naming one (Accumulo's «Questo mese»)
  // falls back to no account once the accounts are known. An edit keeps its stored one (owner, 2026-11-23).
  const prefilledForeignAccount =
    !isEdit && hasSettlement && allAssets.some((a) => a.id === linkedCashAssetId && a.type === 'cash' && !isEuroAccount(a));
  useEffect(() => {
    if (open && prefilledForeignAccount) setValue('linkedCashAssetId', NO_SETTLEMENT);
  }, [open, prefilledForeignAccount, setValue]);
  // An old sale credited its account gross: typing a tax now takes it out of the account TODAY.
  const isLegacySettledSell = isEdit && transaction?.type === 'sell' && !!transaction.linkedCashAssetId && transaction.withheldTaxEur === undefined;

  const onSubmit = async (data: TransactionFormValues) => {
    if (isDemo || !ownerId) return;

    if (!data.date) {
      setStatus({ phase: 'error', message: 'Serve una data per registrare l’operazione.' });
      return;
    }
    const qty = data.quantity;
    if (qty === undefined || isNaN(qty) || qty < 0) {
      setStatus({ phase: 'error', message: 'La quantità non è un numero valido.' });
      return;
    }
    if (data.type !== 'adjustment' && qty <= 0) {
      setStatus({ phase: 'error', message: 'La quantità deve essere maggiore di zero.' });
      return;
    }
    const rawPrice = data.pricePerUnit;
    if (rawPrice === undefined || isNaN(rawPrice) || rawPrice < 0) {
      setStatus({ phase: 'error', message: 'Il prezzo non è un numero valido.' });
      return;
    }

    if (isEuroIndexed && (data.indexationCoefficient === undefined || isNaN(data.indexationCoefficient) || data.indexationCoefficient <= 0)) {
      setStatus({ phase: 'error', message: 'Serve il coefficiente di indicizzazione alla data dell’operazione.' });
      return;
    }

    const taxValue =
      data.type === 'sell' && !isBaseline
        ? resolveWithheldTaxToSend({ fieldValue: data.withheldTaxEur, storedTax: transaction?.withheldTaxEur })
        : undefined;
    if (taxValue !== undefined && summary && taxValue > summary.totalEur) {
      setStatus({ phase: 'error', message: 'Le tasse trattenute superano il ricavato della vendita.' });
      return;
    }

    if (totalOffMessage) {
      setStatus({ phase: 'error', message: totalOffMessage });
      return;
    }

    setStatus({ phase: 'submitting' });
    const submitBasis: BondQuoteBasis = {
      nominalValue: bondNominal,
      indexationCoefficient: isEuroIndexed ? data.indexationCoefficient : undefined,
    };
    const price = resolveBondPrice(rawPrice, submitBasis, isBondWithIsin);
    const coefficientValue = isEuroIndexed ? data.indexationCoefficient : undefined;
    const settlement =
      data.linkedCashAssetId && data.linkedCashAssetId !== NO_SETTLEMENT
        ? data.linkedCashAssetId
        : undefined;
    const noteValue = data.note?.trim() ? data.note.trim() : undefined;
    const feeValue = data.fees && !isNaN(data.fees) && data.fees > 0 ? data.fees : undefined;
    // The fee and the settlement of a buy or a sale: in euro on a EUR instrument; on a foreign one the
    // native fee and the broker's euro total, and NO euro fee — the server converts it (2026-11-23).
    const feesNativeValue = positiveOrUndefined(data.feesNative);
    const totalValue = positiveOrUndefined(data.settledTotalEur);
    // The rateo: sent when above zero; an edit that empties a stored one sends null; else absent.
    const accruedValue = showsAccrued ? positiveOrUndefined(data.accruedInterestEur) : undefined;
    const createAccruedFields: Partial<AssetTransactionFormData> =
      accruedValue !== undefined ? { accruedInterestEur: accruedValue } : {};
    const editAccruedFields: Partial<AssetTransactionUpdateData> =
      accruedValue !== undefined
        ? { accruedInterestEur: accruedValue }
        : showsAccrued && (transaction?.accruedInterestEur ?? 0) > 0
          ? { accruedInterestEur: null }
          : {};
    const createFeeFields: Partial<AssetTransactionFormData> = isEur
      ? { fees: feeValue }
      : { feesNative: feesNativeValue, settledTotalEur: totalValue };
    // An edit: a field the owner cleared is sent as null (the server deletes it), one never filled is
    // left out; a legacy euro fee left alone travels in neither key.
    const editFeeFields: Partial<AssetTransactionUpdateData> = isEur
      ? { fees: feeValue }
      : {
          ...(feesNativeValue !== undefined
            ? { feesNative: feesNativeValue }
            : transaction?.feesNative !== undefined
              ? { feesNative: null }
              : {}),
          ...(totalValue !== undefined
            ? { settledTotalEur: totalValue }
            : transaction?.settledTotalEur !== undefined
              ? { settledTotalEur: null }
              : {}),
        };

    // Never fails the trade: a rejected request is logged and named in a toast.
    const scheduleOpenedPositionCoupons = async (quantityAfter: number) => {
      const opened = { asset, quantityBefore: asset.quantity, quantityAfter, userId: ownerId };
      try {
        await scheduleCouponsForOpenedPositionLazily(opened);
      } catch (error) {
        console.error('Coupon scheduling after the purchase failed:', error);
        toast.warning('Operazione registrata, ma la cedola automatica non è stata programmata.');
      }
    };

    // A nested function so the try below wraps ONE await: the React Compiler cannot lower
    // conditionals inside a try block.
    const persist = async () => {
      if (transaction) {
        // Edit. Baseline trades accept only quantity/pricePerUnit/note (server enforces it too).
        const updates: AssetTransactionUpdateData = isBaseline
          ? { quantity: qty, pricePerUnit: price, indexationCoefficient: coefficientValue, note: noteValue }
          : {
              date: new Date(data.date),
              quantity: qty,
              pricePerUnit: price,
              indexationCoefficient: coefficientValue,
              ...(data.type === 'adjustment' ? {} : { ...editFeeFields, ...editAccruedFields, linkedCashAssetId: settlement }),
              ...(taxValue !== undefined ? { withheldTaxEur: taxValue } : {}),
              note: noteValue,
            };
        // The version the form was drawn from: a trade changed since (another tab) is refused, 409.
        const result = await updateMutation.mutateAsync({
          transactionId: transaction.id,
          updates,
          expectedUpdatedAt: transaction.updatedAt,
        });
        toast.success(
          withFeeOutcome(
            result.realizedPnlEur !== undefined
              ? `Operazione aggiornata · P&L realizzato ${formatSignedEur(result.realizedPnlEur)}`
              : 'Operazione aggiornata',
            result.feeRow
          )
        );
        toastAnnouncedDividends(result.announcedDividends);
        toastPremium(result.premium, { op: 'update', wasOrIsTrade: transaction.type !== 'adjustment' || data.type !== 'adjustment', asset });
      } else {
        const formData: AssetTransactionFormData = {
          assetId: asset.id,
          type: data.type,
          date: new Date(data.date),
          quantity: qty,
          pricePerUnit: price,
          indexationCoefficient: coefficientValue,
          ...(data.type === 'adjustment' ? {} : { ...createFeeFields, ...createAccruedFields, linkedCashAssetId: settlement }),
          ...(taxValue !== undefined ? { withheldTaxEur: taxValue } : {}),
          note: noteValue,
        };
        const result = await createMutation.mutateAsync(formData);
        // The server's euro price, not a preview: the PAC's line records what the trade stored.
        onCreated?.(result, formData, result.priceEur);
        toast.success(
          withFeeOutcome(
            result.realizedPnlEur !== undefined
              ? `Operazione registrata · P&L realizzato ${formatSignedEur(result.realizedPnlEur)}`
              : 'Operazione registrata',
            result.feeRow
          )
        );
        toastAnnouncedDividends(result.announcedDividends);
        toastPremium(result.premium, { op: 'create', wasOrIsTrade: formData.type !== 'adjustment', asset });
        // A bond bought from 0 has no pending coupon and the cron would not reseed it: schedule it now.
        if (formData.type === 'buy' && asset.bondDetails) await scheduleOpenedPositionCoupons(result.derived.quantity);
      }
      onClose();
    };

    try {
      await persist();
    } catch (error) {
      // A 422 body carries the server's own Italian, marked user-facing by the service; anything
      // else is translated rather than shown, so an SDK string never reaches the reader.
      setStatus({ phase: 'error', message: describeWriteError(error) });
    }
  };

  const priceLabel = isBondPctMode
    ? 'Prezzo (quotazione Borsa Italiana)'
    : isAdjustment
      ? `Nuovo PMC (${currency})`
      : `Prezzo per unità (${currency})`;

  const submitting = createMutation.isPending || updateMutation.isPending;
  const formId = 'transaction-form';

  // The reading: what this operation does while idle, what is happening while it saves, and why
  // it failed if it did. One sentence, in the one place the reader is already looking.
  const reading = describeModalStatus(submitting ? { phase: 'submitting' } : status, {
    idle: describeTradeIntent({
      type,
      isBaseline,
      hasSettlement,
      isDemo,
    }),
    submitting:
      type === 'sell'
        ? 'Sto registrando la vendita e aggiornando la posizione.'
        : 'Sto registrando l’operazione e aggiornando la posizione.',
  });

  const footer = (
    <>
      <Button type="button" variant="outline" onClick={onClose}>
        Annulla
      </Button>
      <Button
        type="submit"
        form={formId}
        disabled={isDemo || submitting || totalOffMessage !== null}
        aria-label={isDemo ? 'Non disponibile in modalità demo' : undefined}
      >
        {submitting ? 'Salvataggio...' : isEdit ? 'Salva modifiche' : 'Registra operazione'}
      </Button>
    </>
  );

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      eyebrow={`Registro operazioni · ${asset.name}`}
      title={isEdit ? 'Modifica operazione' : 'Registra operazione'}
      reading={reading}
      width="md"
      footer={footer}
      returnFocusTo={returnFocusTo}
    >
      <form id={formId} autoComplete="off" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Type selector — segmented pill (DESIGN.md Variant B). Disabled in edit; locked for baseline. */}
        <div
          role="radiogroup"
          aria-label="Tipo di operazione"
          className={cn(
            'flex items-center gap-1 rounded-lg bg-muted p-1',
            isEdit && 'opacity-60'
          )}
        >
          {TYPE_OPTIONS.map((option) => {
            const isActive = type === option.key;
            return (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={isActive}
                disabled={isEdit}
                onClick={() => {
                  // A buy's rateo is no sale's: the field empties, and the proposal starts again.
                  if (option.key !== type) {
                    setValue('accruedInterestEur', undefined);
                    setIsAccruedTyped(false);
                  }
                  setValue('type', option.key);
                }}
                className={cn(
                  'relative flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed',
                  isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId={`trade-type-pill-${layoutId}`}
                    className="absolute inset-0 rounded-md bg-background shadow-sm"
                    transition={
                      reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 35 }
                    }
                  />
                )}
                <span className="relative z-10">{option.label}</span>
              </button>
            );
          })}
        </div>

        {isBaseline && (
          <p className="text-xs text-muted-foreground">
            Posizione iniziale: puoi modificarne solo quantità, prezzo e nota.
          </p>
        )}

        {/* Data — hidden for baseline (its date is locked to the migration day). */}
        {!isBaseline && (
          <div className="space-y-2">
            <Label htmlFor="trade-date">Data</Label>
            <Input
              id="trade-date"
              type="date"
              min={minDateIso}
              max={todayIso}
              {...register('date')}
            />
            {ownBaseline && (
              <p className="text-xs text-muted-foreground">
                Le operazioni di questo asset partono dalla posizione iniziale del{' '}
                {formatItDate(ownBaseline.date)}.
              </p>
            )}
          </div>
        )}

        {/* Quantità */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="trade-quantity">
              {isAdjustment ? 'Nuova quantità' : 'Quantità'}
            </Label>
            {type === 'sell' && heldQuantity > 0 && (
              <button
                type="button"
                onClick={() => setValue('quantity', heldQuantity)}
                className="text-xs font-medium text-primary hover:text-primary/80 transition-colors"
              >
                Vendi tutto ({formatQty(heldQuantity)})
              </button>
            )}
          </div>
          <Input
            id="trade-quantity"
            type="number"
            step="0.00000001"
            min="0"
            placeholder={isAdjustment ? 'es. 10' : 'es. 5'}
            {...register('quantity', { valueAsNumber: true })}
          />
          {type === 'sell' && (
            <p className="text-xs text-muted-foreground">
              Quantità posseduta: {formatQty(heldQuantity)}
            </p>
          )}
          {errors.quantity && <p className="text-sm text-destructive">{errors.quantity.message}</p>}
          {lotWarning && (
            <p role="status" className="text-sm text-warning-foreground">
              {lotWarning}
            </p>
          )}
          {prefillHint && !isEdit && type === prefillType && <p className="text-xs text-muted-foreground">{prefillHint}</p>}
          {premiumWarning && (
            <p role="status" className="text-sm text-warning-foreground">
              {premiumWarning}
            </p>
          )}
        </div>

        {/* Prezzo / Nuovo PMC */}
        <div className="space-y-2">
          <Label htmlFor="trade-price">{priceLabel}</Label>
          {/* `step="any"`: an edit prefills the stored euro back-converted to a quote (five decimals,
              more after a BTP€i's coefficient); a fixed step would refuse the form's own value. */}
          <Input
            id="trade-price"
            type="number"
            step="any"
            min="0"
            placeholder={isBondPctMode ? 'es. 100 (quotazione Borsa Italiana)' : 'es. 85.1234'}
            {...register('pricePerUnit', { valueAsNumber: true })}
          />
          {isBondPctMode && resolvedPricePerUnit !== undefined && (
            <p className="text-xs font-medium text-primary">
              ≈ {formatCurrency(resolvedPricePerUnit)} per unità
            </p>
          )}
          {errors.pricePerUnit && (
            <p className="text-sm text-destructive">{errors.pricePerUnit.message}</p>
          )}
        </div>

        {/* BTP€i: the quote is real — the euro paid is quote × coefficient at the trade date. */}
        {isEuroIndexed && (
          <div className="space-y-2">
            <Label htmlFor="trade-indexation-coefficient">Coefficiente di indicizzazione alla data</Label>
            <Input
              id="trade-indexation-coefficient"
              type="number"
              step="0.00001"
              min="0"
              inputMode="decimal"
              placeholder="es. 1.23456"
              {...register('indexationCoefficient', { valueAsNumber: true })}
            />
            <p className="text-xs text-muted-foreground">
              Dal contratto della banca o dalla tabella giornaliera del MEF per il giorno dell&apos;operazione.
            </p>
            {errors.indexationCoefficient && (
              <p className="text-sm text-destructive">{errors.indexationCoefficient.message}</p>
            )}
          </div>
        )}

        {/* Commissioni + Conto di regolamento — buy/sell only, and never for a baseline (its editable
            fields are limited to quantity/PMC/note). */}
        {!isAdjustment && !isBaseline && (
          <>
            <div className="space-y-2">
              <Label htmlFor="trade-fees">{isEur ? 'Commissioni (€)' : `Commissioni (${currency})`}</Label>
              <Input
                key={isEur ? 'fees' : 'feesNative'}
                id="trade-fees"
                type="number"
                step="0.01"
                min="0"
                placeholder="es. 1.00"
                disabled={storedFee === null && !feeCategory}
                aria-describedby="trade-fees-hint"
                {...register(isEur ? 'fees' : 'feesNative', { valueAsNumber: true })}
              />
              {errors.fees && <p className="text-sm text-destructive">{errors.fees.message}</p>}
              {errors.feesNative && <p className="text-sm text-destructive">{errors.feesNative.message}</p>}
              <p id="trade-fees-hint" className="text-xs text-muted-foreground">
                {keepsLegacyFee && legacyFeeEur !== null
                  ? `Commissione registrata in euro: ${cachedFormatCurrencyEUR(legacyFeeEur)}. Resta così finché non la scrivi in ${currency}.`
                  : feeHint ?? (
                  <>
                    {TRADE_FEE_NEEDS_CATEGORY}{' '}
                    <Link href="/dashboard/settings?tab=spese" className="underline underline-offset-2 hover:text-foreground">
                      Impostazioni › Spese
                    </Link>
                    .
                  </>
                )}
              </p>
            </div>

            {showsAccrued && (
              <div className="space-y-2">
                <Label htmlFor="trade-accrued">
                  {ACCRUED_LABELS[type === 'sell' ? 'sell' : 'buy']} (€){' '}
                  <span className="font-normal text-muted-foreground">(opzionale)</span>
                </Label>
                <Input
                  id="trade-accrued"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  placeholder="es. 10.00"
                  aria-describedby="trade-accrued-hint"
                  {...register('accruedInterestEur', { valueAsNumber: true, onChange: () => setIsAccruedTyped(true) })}
                />
                {errors.accruedInterestEur && (
                  <p className="text-sm text-destructive">{errors.accruedInterestEur.message}</p>
                )}
                <p id="trade-accrued-hint" className="text-xs text-muted-foreground">
                  {accruedModule && accruedProposal && !isAccruedTyped
                    ? accruedModule.describeAccruedProposal(accruedProposal)
                    : "Scrivi il rateo dell'estratto, se c'è."}
                </p>
                {accruedPastMonth && <p className="text-xs text-muted-foreground">{accruedPastMonth}</p>}
              </div>
            )}

            {showsForeignFields && (
              <div className="space-y-2">
                <Label htmlFor="trade-settled-total">
                  {type === 'sell' ? 'Totale accreditato in euro' : 'Totale addebitato in euro'}{' '}
                  <span className="font-normal text-muted-foreground">(opzionale)</span>
                </Label>
                <Input
                  id="trade-settled-total"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  placeholder="es. 500.00"
                  aria-describedby="trade-settled-total-hint"
                  aria-invalid={totalOffMessage !== null || undefined}
                  {...register('settledTotalEur', { valueAsNumber: true })}
                />
                {totalOffMessage && <p className="text-sm text-destructive">{totalOffMessage}</p>}
                {errors.settledTotalEur && (
                  <p className="text-sm text-destructive">{errors.settledTotalEur.message}</p>
                )}
                <p id="trade-settled-total-hint" className="text-xs text-muted-foreground">
                  {keepsLegacyFee && legacyFeeEur !== null
                    ? `Dall'estratto del broker: comprende la commissione di ${cachedFormatCurrencyEUR(legacyFeeEur)} già registrata.`
                    : type === 'sell'
                      ? "Dall'estratto del broker, al netto della commissione e prima delle tasse trattenute. Se lo lasci vuoto uso il cambio BCE del giorno."
                      : "Dall'estratto del broker, commissione inclusa. Se lo lasci vuoto uso il cambio BCE del giorno."}
                </p>
              </div>
            )}

            {type === 'sell' && (
              <div className="space-y-2">
                <Label htmlFor="trade-withheld-tax">
                  Tasse trattenute (€){' '}
                  <span className="font-normal text-muted-foreground">(opzionale)</span>
                </Label>
                <Input
                  id="trade-withheld-tax"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  placeholder="es. 26.00"
                  {...register('withheldTaxEur', { valueAsNumber: true, onChange: () => setIsTaxTyped(true) })}
                />
                <p className="text-xs text-muted-foreground">
                  {describeWithheldTaxField({ isEdit, isLegacySettledSell, hasEstimate: estimatedTax !== undefined, isTyped: isTaxTyped })}
                </p>
                {errors.withheldTaxEur && (
                  <p className="text-sm text-destructive">{errors.withheldTaxEur.message}</p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="trade-settlement">Conto di regolamento</Label>
              <Select
                value={linkedCashAssetId ?? NO_SETTLEMENT}
                onValueChange={(value) => setValue('linkedCashAssetId', value)}
              >
                <SelectTrigger id="trade-settlement" aria-label="Conto di regolamento">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {storedForeignAccount && linkedCashAssetId === storedForeignAccount.id && (
                    <SelectItem value={storedForeignAccount.id} className="text-muted-foreground">
                      {storedForeignAccount.name} (in {storedForeignAccount.currency.toUpperCase()}, non più selezionabile)
                    </SelectItem>
                  )}
                  <SelectItem value={NO_SETTLEMENT}>Nessuno</SelectItem>
                  {cashAssets.map((cash) => (
                    <SelectItem key={cash.id} value={cash.id}>
                      {cash.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {describeSettlementTiming(date ?? '', todayIso)}
              </p>
            </div>
          </>
        )}

        {isAdjustment && (
          <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
            Imposta la posizione da questa data: per split, correzioni o strumenti valorizzati a
            versamento. Nessuna plusvalenza realizzata.
          </p>
        )}

        {/* Note */}
        <div className="space-y-2">
          <Label htmlFor="trade-note">Note</Label>
          <Textarea
            id="trade-note"
            rows={2}
            placeholder="Facoltativo"
            {...register('note')}
          />
          {errors.note && <p className="text-sm text-destructive">{errors.note.message}</p>}
        </div>

        {/* What the save will do — a sub-tile on the muted surface, at the tile's cadence. */}
        {(summary || fxLine) && (
          <div className={cn('space-y-1 bg-muted p-3.5', COSTUME_FRAME_RADIUS_CLASS)}>
            <p className={TILE_SUB_EYEBROW_CLASS}>Cosa succede al salvataggio</p>
            {fxLine && <p className="pt-1.5 text-xs text-muted-foreground">{fxLine}</p>}
            {summary && (
              <div className="flex items-baseline justify-between gap-3 pt-1.5 text-sm">
                <span className="text-muted-foreground">
                  {isEur || isStatementTotal ? 'Totale' : 'Totale stimato'}
                </span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {cachedFormatCurrencyEUR(summary.totalEur)}
                </span>
              </div>
            )}
            {type === 'sell' && realizedPreview && 'value' in realizedPreview && (
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground">P&L realizzato stimato</span>
                <span
                  className={cn(
                    'font-mono font-semibold tabular-nums',
                    realizedPreview.value > 0
                      ? 'text-positive'
                      : realizedPreview.value < 0
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                  )}
                >
                  {formatSignedEur(realizedPreview.value)}
                </span>
              </div>
            )}
            {type === 'sell' && taxEur > 0 && (
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Tasse trattenute</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {cachedFormatCurrencyEUR(-taxEur)}
                </span>
              </div>
            )}
            {type === 'sell' && hasSettlement && summary && (
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground">
                  {isEur || isStatementTotal ? 'Accredito sul conto' : 'Accredito sul conto stimato'}
                </span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {cachedFormatCurrencyEUR(roundToCents(summary.totalEur - taxEur))}
                </span>
              </div>
            )}
            {type === 'sell' && realizedPreview && 'error' in realizedPreview && (
              <p className="text-xs text-destructive">{realizedPreview.error}</p>
            )}
          </div>
        )}
      </form>
    </ResponsiveModal>
  );
}

// ── Local formatting helpers ────────────────────────────────────────────────

/** A cash account the ledger may settle on: one in euro (a missing currency reads as euro). */
function isEuroAccount(account: Asset): boolean {
  return (account.currency || 'EUR').toUpperCase() === 'EUR';
}

/** Signed EUR, e.g. "+1.234,56 €" / "−89,00 €" — sign always explicit for P&L figures. */
function formatSignedEur(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${cachedFormatCurrencyEUR(value)}`;
}

/** Compact quantity display (up to 8 decimals for crypto, trailing zeros trimmed). */
function formatQty(value: number): string {
  return value.toLocaleString('it-IT', { maximumFractionDigits: 8 });
}

/** DD/MM/YYYY of the Italian calendar day (a baseline is dated to start-of-day Italy), without pulling date-fns into this module. */
function formatItDate(date: Date): string {
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Rome',
  }).format(date);
}

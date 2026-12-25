'use client';

/**
 * What the page holds for a proposed row to be read against (2026-11): the categories, the cash
 * accounts, the properties and the loans, the fees' category, the cost centres and the household, the
 * ledger's instruments and whether the ledger was started (2026-11-30), every asset and the family
 * members for an asset card (2026-12-01) — from the reads the expense form makes and the ledger's
 * meta, from the keys every page shares, so a visit after Cashflow opens with nothing to wait for.
 *
 * The page enables the reads in Registra only (the one mode in which a proposal card renders) and
 * provides them to the cards, which sit under ReactMarkdown and cannot take props. The same reads
 * give the companion tile its summary before any message is sent, through the builder the server
 * uses (lib/utils/assistantRegisterContext.ts) with no rows and no month.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAssets } from '@/lib/hooks/useAssets';
import { fetchFreshLedgerMeta, useAssetLedgerMeta } from '@/lib/hooks/useAssetLedgerMeta';
import { useCostCenters } from '@/lib/hooks/useCostCenters';
import { useExpenseCategories } from '@/lib/hooks/useExpenses';
import { useSettings } from '@/lib/hooks/useSettings';
import { calculateAssetValue } from '@/lib/services/assetService';
import { buildAssistantRegisterContext, summarizeRegisterContext } from '@/lib/utils/assistantRegisterContext';
import { resolveExpenseFeeCategory } from '@/lib/utils/expenseFee';
import type { AssetProposalRefs } from '@/lib/utils/assetProposal';
import type { ExpenseProposalRefs } from '@/lib/utils/expenseProposal';
import { isRepayableDebt } from '@/lib/utils/mortgageRepayment';
import { isTransferableProperty } from '@/lib/utils/propertyTransfer';
import type { TradeProposalRefs } from '@/lib/utils/tradeProposal';
import { isLedgerAssetType } from '@/types/assetTransactions';
import { isCashAccount, type Asset, type FamilyMember } from '@/types/assets';
import type { AssistantRegisterSummary } from '@/types/assistant';
import type { CostCenter } from '@/types/costCenters';
import type { ExpenseCategory } from '@/types/expenses';

const EMPTY_CATEGORIES: ExpenseCategory[] = [];
const EMPTY_ASSETS: Asset[] = [];
const EMPTY_COST_CENTERS: CostCenter[] = [];
const EMPTY_MEMBERS: FamilyMember[] = [];

/** Without a provider nothing was read: no instrument, the ledger not yet answered. */
export const EMPTY_TRADE_REFS: TradeProposalRefs = { instruments: EMPTY_ASSETS, cashAssets: EMPTY_ASSETS, ledgerReady: null };
/** Without a provider nothing was read: no asset, no member. */
export const EMPTY_ASSET_REFS: AssetProposalRefs = { assets: EMPTY_ASSETS, members: EMPTY_MEMBERS };

export interface RegisterReads {
  refs: ExpenseProposalRefs;
  /** What a trade card reads: the ledger's instruments, the cash accounts, whether the ledger was started (2026-11-30). */
  trade: TradeProposalRefs;
  /** What an account, property, pension fund or loan card reads: every asset and the household (2026-12-01). */
  asset: AssetProposalRefs;
  /** Any of the five reads (the ledger's meta included) failed: a card cannot check its ids, so it writes nothing. */
  readFailed: boolean;
  /** Rereads what failed: a page reload would drop the composer and the cards' unsaved fields. */
  retry: () => void;
  loading: boolean;
  /** The companion tile's summary, computed here; null until the reads have answered. */
  summary: AssistantRegisterSummary | null;
}

export function useRegisterReads(ownerId: string | undefined, enabled: boolean): RegisterReads {
  const categoriesQuery = useExpenseCategories(ownerId, { enabled });
  const assetsQuery = useAssets(ownerId, { enabled });
  const settingsQuery = useSettings(ownerId, { enabled });
  const costCentersQuery = useCostCenters(ownerId, { enabled });
  // The hook has no `enabled` option: no owner, no read.
  const metaQuery = useAssetLedgerMeta(enabled ? ownerId : undefined);
  const queryClient = useQueryClient();

  // A `null` meta may come from the restored cache while the ledger was started on another device: it is
  // asked once more of the server, and only then read as «not started».
  const freshAskedFor = useRef<string | null>(null);
  const [freshNullFor, setFreshNullFor] = useState<string | null>(null);
  const metaIsNull = metaQuery.data === null;
  const metaFailed = metaQuery.isError;
  useEffect(() => {
    if (!enabled || !ownerId || !metaIsNull || freshAskedFor.current === ownerId || metaFailed) return;
    freshAskedFor.current = ownerId;
    fetchFreshLedgerMeta(queryClient, ownerId)
      .then((meta) => { if (meta === null) setFreshNullFor(ownerId); })
      // A failed ask is forgotten and made again once a reread clears the error («Riprova», or the network back):
      // that reread may return the same `null`, which changes none of the other inputs.
      .catch(() => { freshAskedFor.current = null; });
  }, [enabled, ownerId, metaIsNull, queryClient, metaFailed]);

  const categories = categoriesQuery.data ?? EMPTY_CATEGORIES;
  const assets = assetsQuery.data ?? EMPTY_ASSETS;
  const settings = settingsQuery.data ?? null;
  const costCenters = costCentersQuery.data ?? EMPTY_COST_CENTERS;

  const readFailed = categoriesQuery.isError || assetsQuery.isError || settingsQuery.isError || costCentersQuery.isError || metaQuery.isError;
  // Pending, not only fetching: offline a retried read is paused, and empty lists would pass the duplicate check.
  const loading = enabled && [categoriesQuery, assetsQuery, settingsQuery, costCentersQuery].some((query) => query.isPending && !query.isError);
  const answered = categoriesQuery.data !== undefined && assetsQuery.data !== undefined && settingsQuery.data !== undefined;

  // «Today» is the mount's: the summary prints no date, and a render must not read the clock.
  const [now] = useState(() => new Date());
  const context = buildAssistantRegisterContext({
    now,
    categories,
    assets,
    settings,
    costCenters,
    ledgerReady: metaQuery.data != null,
    recentExpenses: null,
    month: null,
    assetValueOf: calculateAssetValue,
  });

  // The expense form's own lists: the properties a transfer may touch, the loans an instalment may repay, the fees' category.
  const refs: ExpenseProposalRefs = {
    categories,
    cashAssets: assets.filter(isCashAccount),
    properties: assets.filter(isTransferableProperty),
    costCenters,
    members: settings?.familyMembers ?? EMPTY_MEMBERS,
    defaults: context.defaults,
    loans: assets.filter(isRepayableDebt),
    feeCategory: resolveExpenseFeeCategory(categories, settings),
    settings: {
      costCentersEnabled: settings?.costCentersEnabled === true,
      expenseSplitEnabled: settings?.expenseSplitEnabled === true,
    },
  };

  const cashAssets = refs.cashAssets;
  const trade: TradeProposalRefs = {
    instruments: assets.filter((asset) => isLedgerAssetType(asset.type)),
    cashAssets,
    ledgerReady:
      metaQuery.data === undefined ? null
        : metaQuery.data !== null ? true
          : freshNullFor === ownerId ? false : null,
  };

  // Every asset, whatever its type (the duplicate check and the properties a loan may finance), and the household.
  const asset: AssetProposalRefs = { assets, members: refs.members };

  const retry = () => {
    for (const query of [categoriesQuery, assetsQuery, settingsQuery, costCentersQuery, metaQuery]) {
      if (query.isError) void query.refetch();
    }
  };

  return { refs, trade, asset, readFailed, retry, loading, summary: answered ? summarizeRegisterContext(context) : null };
}

type RegisterRefsValue = ExpenseProposalRefs & {
  trade: TradeProposalRefs;
  asset: AssetProposalRefs;
  readFailed: boolean;
  /** The reads have not answered yet: a card waits, its buttons off. */
  readsLoading: boolean;
  retryReads: () => void;
  /** Sends a message in the open conversation (a card that answers in prose). */
  submitAnswer: (text: string) => Promise<void>;
};

const RegisterRefsContext = createContext<RegisterRefsValue>({
  categories: EMPTY_CATEGORIES,
  cashAssets: EMPTY_ASSETS,
  properties: EMPTY_ASSETS,
  costCenters: EMPTY_COST_CENTERS,
  members: EMPTY_MEMBERS,
  defaults: { debitId: null, creditId: null },
  loans: EMPTY_ASSETS,
  feeCategory: null,
  settings: { costCentersEnabled: false, expenseSplitEnabled: false },
  trade: EMPTY_TRADE_REFS,
  asset: EMPTY_ASSET_REFS,
  // Without a provider nothing was read: a card must not write on empty lists.
  readFailed: true,
  readsLoading: false,
  retryReads: () => {},
  submitAnswer: async () => {},
});

interface RegisterRefsProviderProps {
  refs: ExpenseProposalRefs;
  trade: TradeProposalRefs;
  asset: AssetProposalRefs;
  readFailed: boolean;
  readsLoading?: boolean;
  retryReads?: () => void;
  submitAnswer: (text: string) => Promise<void>;
  children: ReactNode;
}

export function RegisterRefsProvider({ refs, trade, asset, readFailed, readsLoading = false, retryReads = () => {}, submitAnswer, children }: RegisterRefsProviderProps) {
  const value: RegisterRefsValue = { ...refs, trade, asset, readFailed, readsLoading, retryReads, submitAnswer };
  return <RegisterRefsContext.Provider value={value}>{children}</RegisterRefsContext.Provider>;
}

export function useRegisterRefs(): RegisterRefsValue {
  return useContext(RegisterRefsContext);
}

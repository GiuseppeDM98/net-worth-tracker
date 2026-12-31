'use client';

/**
 * The confirmation half of the ```trade-proposal protocol (Assistente › Registra, 2026-11-30; doc/guide/assistente-registra.md § Operazioni sui titoli).
 *
 * The model proposes a purchase or a sale of an instrument; nothing is written until the user
 * presses «Conferma», and then the BROWSER writes it through the services the asset forms use —
 * `createAsset` (a new instrument, EMPTY, as the asset form creates it since 2026-11-25) and
 * `createAssetTransaction` (the trade, the server deriving the position, the fee's row, the
 * account's move and the announced dividends). A bond goes through the app's own two forms,
 * prefilled: its price is a quote, and the forms know the nominal and the coupons.
 *
 * Once, even after a reload: the outcome is recorded on the message (`proposals["trade:N"]`), as the
 * expense card does (ExpenseProposalCard.tsx), and the state line comes from
 * `describeProposalCardState` (lib/utils/proposalCardState.ts).
 *
 * Loaded on demand (`lazyComponent` in AssistantStreamingResponse.tsx): the card and what it
 * imports stay out of the page's first load. It wears the AI accent like every generated card.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { lazyComponent } from '@/components/ui/lazy-component';
import { ErrorNotice } from '@/components/ui/error-notice';
import { TILE_EYEBROW_CLASS } from '@/components/ui/tile';
import { toastAnnouncedDividends } from '@/components/assets/announcedDividendsToast';
import { patchMessageProposal, useMessageId } from '@/components/assistant/MessageIdContext';
import { useMessageQuestions } from '@/components/assistant/MessageQuestionsContext';
import { useRegisterRefs } from '@/components/assistant/RegisterRefsContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { AI_GENERATED_EYEBROW_CLASS, AI_GENERATED_SURFACE_CLASS } from '@/lib/constants/aiAccent';
import { COSTUME_FRAME_RADIUS_CLASS, COSTUME_GENERATED_FILL_CLASS } from '@/lib/constants/themeCostume';
import { invalidateTradeCaches } from '@/lib/hooks/useAssetTransactions';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import { useFxRate } from '@/lib/hooks/useFxRate';
import { queryKeys } from '@/lib/query/queryKeys';
import { createAsset } from '@/lib/services/assetService';
import { createAssetTransaction, type AssetTransactionMutationResult } from '@/lib/services/assetTransactionService';
import { getAssetDisplayTicker } from '@/lib/utils/assetDisplay';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import { roundToCents } from '@/lib/utils/cents';
import { isListedCurrency } from '@/lib/constants/currencies';
import { formatItalianDate, getItalyDateIso } from '@/lib/utils/dateHelpers';
import { describeWriteError, PROPOSAL_STATE_NOT_SAVED, TRADE_FEE_NOT_WRITTEN } from '@/lib/utils/dialogNarrative';
import { PROPOSAL_ACCOUNT_NOT_FOUND_LABEL, PROPOSAL_NO_ACCOUNT_LABEL, proposalKey } from '@/lib/utils/expenseProposal';
import { formatCurrency } from '@/lib/utils/formatters';
import { cardEnterVariants } from '@/lib/utils/motionVariants';
import { describeProposalCardState } from '@/lib/utils/proposalCardState';
import { describeReadFailure } from '@/lib/utils/statesNarrative';
import { describeTotalOff, describeTradeFx, resolveTradeFx, TradeFxError, type EcbRate } from '@/lib/utils/tradeFx';
import {
  parseTradeProposal,
  resolveTradeProposal,
  TRADE_TYPE_LABELS,
  TRADE_READS_WAIT_LINE,
  TRADE_WAIT_LINE,
  type ResolvedTradeProposal,
  type TickerQuote,
  type TradeProposal,
} from '@/lib/utils/tradeProposal';
import { cn } from '@/lib/utils';
import type { Asset } from '@/types/assets';
import type { AssistantProposalState } from '@/types/assistant';

// The two forms of the bond route: heavy, and the rare path — loaded when the card opens one.
const LazyTransactionDialog = lazyComponent(() => import('@/components/assets/TransactionDialog').then((m) => m.TransactionDialog));
const LazyAssetDialog = lazyComponent(() => import('@/components/assets/AssetDialog').then((m) => m.AssetDialog));

export const TRADE_WRITTEN_LINE = 'registrata';
export const TRADE_FX_LOADING_LINE = 'Leggo il cambio…';
export const TRADE_FX_MISSING_LINE = 'Cambio non disponibile: il totale si calcola al salvataggio.';
export const TRADE_BOND_FORM_NOTE = "Un'obbligazione si completa nel modulo: il prezzo è la quotazione";

/** What the quote service says of ONE ticker: a failed request reads as «no quote». */
async function fetchTickerQuote(ticker: string): Promise<TickerQuote> {
  try {
    const response = await authenticatedFetch(`/api/prices/quote?ticker=${encodeURIComponent(ticker)}`);
    if (!response.ok) return { status: 'missing' };
    const body = (await response.json()) as { price?: number; currency?: string; currentPriceEur?: number };
    if (!(typeof body.price === 'number' && body.price > 0)) return { status: 'missing' };
    return { status: 'found', price: body.price, currency: body.currency ?? 'EUR', priceEur: body.currentPriceEur };
  } catch {
    return { status: 'missing' };
  }
}

/**
 * The write, module-level (the React Compiler: no branch inside the card's `try`). Copied from the
 * rule (2026-11-30, doc/guide/assistente-registra.md § Operazioni sui titoli): the instrument first when it is new — kept in `created` for a retry, so a
 * failed purchase never creates it twice — then the ONE trade.
 */
async function writeTradeProposal(
  ownerId: string,
  resolved: ResolvedTradeProposal,
  created: { assetId?: string }
): Promise<{ result: AssetTransactionMutationResult; writtenIds: string[] }> {
  if (!resolved.trade) throw new Error('form route');
  let assetId = resolved.asset?.id ?? created.assetId;
  if (!assetId) {
    if (!resolved.create) throw new Error('nothing to create');
    assetId = await createAsset(ownerId, resolved.create);
    // Kept for the retry: a failed purchase must not create the instrument twice.
    created.assetId = assetId;
  }
  const result = await createAssetTransaction(ownerId, { ...resolved.trade, assetId });
  // The instrument is this card's when it created it, at this attempt or at the one before.
  return { result, writtenIds: created.assetId ? [result.transactionId, created.assetId] : [result.transactionId] };
}

/** The success toast: the created instrument named, the fee's missing category as the form says it. */
function describeTradeToast(createdInstrument: boolean, feeRow: AssetTransactionMutationResult['feeRow']): string {
  const text = createdInstrument ? 'Strumento creato e acquisto registrato' : 'Operazione registrata';
  return feeRow === 'refused' ? `${text} · ${TRADE_FEE_NOT_WRITTEN}` : text;
}

/** The error line: an instrument already created says so, and the button becomes «Riprova». */
function describeTradeWriteError(createdAssetId: string | undefined, error: unknown): string {
  const message = describeWriteError(error);
  return createdAssetId ? `Strumento creato, ma l'acquisto non è stato registrato: ${message}` : message;
}

/** Saves the outcome on the message; a failure after a successful write is a toast, never an error state. */
async function saveOutcome(args: { ownerId: string; threadId: string; messageId: string; key: string; state: Omit<AssistantProposalState, 'at'> }): Promise<void> {
  const saved = await patchMessageProposal(args);
  if (!saved && args.state.status === 'written') toast.error(PROPOSAL_STATE_NOT_SAVED);
}

interface TradeFxPreview {
  /** The rate line, or the wait, or the missing rate. */
  line: string | null;
  /** «≈ 1.234,56 €»; null without a rate. */
  eur: string | null;
  /** A euro total that does not agree with the day's rate: it blocks. */
  problem: string | null;
}

/**
 * The euro preview of a foreign trade (doc/guide/registro-operazioni.md § A trade in a foreign currency): the rate the server will use and the euro it makes. A
 * preview only — the server decides. Module-level: a `try` with branches inside a render is not
 * lowered by the React Compiler.
 */
function previewTradeFx(
  p: TradeProposal,
  resolved: ResolvedTradeProposal,
  fx: { loading: boolean; rate: EcbRate | null }
): TradeFxPreview {
  const none: TradeFxPreview = { line: null, eur: null, problem: null };
  // A refused currency (outside the list) has no preview, not even «Cambio non disponibile»: only the refusal.
  if (resolved.route !== 'card' || resolved.currency === 'EUR' || !isListedCurrency(resolved.currency) || resolved.nativeTotal === null) return none;
  if (fx.loading) return { ...none, line: TRADE_FX_LOADING_LINE };
  const feesNative = p.fees ?? 0;
  try {
    const fxResolved = resolveTradeFx({
      type: p.kind,
      quantity: p.quantity,
      pricePerUnit: resolved.pricePerUnit,
      feesNative,
      settledTotalEur: p.settledTotalEur,
      ecb: fx.rate,
    });
    const titles = p.quantity * fxResolved.priceEur;
    const eur = p.settledTotalEur ?? roundToCents(p.kind === 'buy' ? titles + fxResolved.feesEur : titles - fxResolved.feesEur);
    return {
      line: describeTradeFx(resolved.currency, fxResolved.fxRate, fxResolved.fxSource, new Date(`${p.dateIso}T12:00:00`)),
      eur: `≈ ${formatCurrency(eur)}`,
      problem: null,
    };
  } catch (error) {
    if (error instanceof TradeFxError && error.code === 'total-off' && error.ecbRate !== undefined) {
      return { ...none, problem: describeTotalOff(resolved.currency, error.ecbRate) };
    }
    if (error instanceof TradeFxError && error.code === 'no-rate') return { ...none, line: TRADE_FX_MISSING_LINE };
    return none;
  }
}

// Grouped from the thousands: «5.000», not the four digits it-IT prints bare.
const quantityFormat = (value: number) => value.toLocaleString('it-IT', { maximumFractionDigits: 8, useGrouping: 'always' });
const priceFormat = (value: number) => value.toLocaleString('it-IT', { maximumFractionDigits: 4, useGrouping: 'always' });
const amountFormat = (value: number) => value.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });

interface TradeProposalCardProps {
  proposal: TradeProposal;
  /** The block's rank among the message's ```trade-proposal blocks: the card's key on the message. */
  index: number;
}

type OpenForm = 'none' | 'asset' | 'trade';

export function TradeProposalCard({ proposal, index }: TradeProposalCardProps) {
  const { ownerId } = useActiveAccount();
  const isDemo = useDemoMode();
  const queryClient = useQueryClient();
  const { trade: refs, readFailed, readsLoading, retryReads } = useRegisterRefs();
  const { messageId, threadId, proposals, recordProposal } = useMessageId();
  const { hasQuestionBlock } = useMessageQuestions();

  // «Today» is the mount's: a render never reads the clock.
  const [todayIso] = useState(() => getItalyDateIso());
  const [correctedPrice, setCorrectedPrice] = useState<number | null>(null);
  const [priceText, setPriceText] = useState('');
  const [createdAssetId, setCreatedAssetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState<OpenForm>('none');
  // The bond the asset form created: the trade form opens on it, now and at a later click.
  const [createdBond, setCreatedBond] = useState<Asset | null>(null);

  const createdRef = useRef<{ assetId?: string }>({});
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const stateLineRef = useRef<HTMLParagraphElement>(null);
  // Set by the click that closes the card: the focus follows the buttons to the line that replaced them.
  const focusLineRef = useRef(false);

  const key = proposalKey('trade', index);
  const card = { correctedPrice, createdAssetId };

  // The ticker is asked only of a NEW instrument the card would create — never a bond (the form has
  // its own price), never one already held, never in the demo (which writes nothing and asks nothing).
  const ticker = proposal.newInstrument?.ticker.toUpperCase() ?? '';
  const heldTwin = resolveTradeProposal(proposal, refs, { status: 'missing' }, todayIso, card).asset !== null;
  const quoteEnabled = Boolean(proposal.newInstrument) && proposal.newInstrument?.type !== 'bond' && !heldTwin && !isDemo;
  const quoteQuery = useQuery({
    queryKey: queryKeys.prices.quote(ticker),
    queryFn: () => fetchTickerQuote(ticker),
    enabled: quoteEnabled,
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
  const quote: TickerQuote | null = !quoteEnabled ? null : (quoteQuery.data ?? { status: 'loading' });

  const resolved = resolveTradeProposal(proposal, refs, quote, todayIso, card);
  // A refused currency (outside the list) asks no rate: the card says only the refusal.
  const fxQuery = useFxRate(resolved.route === 'card' && isListedCurrency(resolved.currency) ? resolved.currency : undefined, proposal.dateIso);
  const fx = previewTradeFx(proposal, resolved, { loading: fxQuery.isLoading, rate: fxQuery.data ?? null });

  // A failed or pending read makes every id look unknown: the notice or the wait says so, the problems would lie.
  const problems = readFailed || readsLoading ? [] : [...resolved.problems, ...(fx.problem ? [fx.problem] : [])];
  const pending = !isDemo && (resolved.pending || readsLoading);
  const confirmLabel = resolved.route === 'form' ? 'Completa nel modulo' : createdAssetId ? 'Riprova' : 'Conferma';
  const cardState = describeProposalCardState({
    saved: proposals[key],
    problems,
    pending,
    // «Controllo il ticker…» only while a quote is on its way; otherwise the page's reads.
    waitLine: quoteEnabled && quote?.status === 'loading' ? TRADE_WAIT_LINE : TRADE_READS_WAIT_LINE,
    writtenLine: TRADE_WRITTEN_LINE,
    confirmLabel,
    flags: { messageId, saving, readFailed, isDemo, hasQuestionBlock },
  });
  const closed = cardState.status !== 'open' && cardState.status !== 'saving';

  useEffect(() => {
    if (focusLineRef.current && closed) {
      focusLineRef.current = false;
      stateLineRef.current?.focus();
    }
  }, [closed]);

  const recordWritten = (writtenIds: string[]) => {
    if (!ownerId) return;
    const state = { status: 'written' as const, writtenIds };
    focusLineRef.current = true;
    recordProposal(key, state);
    void saveOutcome({ ownerId, threadId, messageId, key, state });
  };

  const confirm = async () => {
    if (!ownerId || !cardState.canConfirm) return;
    if (resolved.route === 'form') {
      // A bond already created by the asset form opens straight on the trade form.
      setOpenForm(resolved.asset || createdBond ? 'trade' : 'asset');
      return;
    }
    setSaving(true);
    setWriteError(null);
    try {
      const { result, writtenIds } = await writeTradeProposal(ownerId, resolved, createdRef.current);
      const state = { status: 'written' as const, writtenIds };
      focusLineRef.current = true;
      recordProposal(key, state);
      toast.success(describeTradeToast(writtenIds.length > 1, result.feeRow));
      toastAnnouncedDividends(result.announcedDividends);
      invalidateTradeCaches(queryClient, ownerId);
      await saveOutcome({ ownerId, threadId, messageId, key, state });
    } catch (error) {
      console.error('Error writing the proposed trade:', error);
      setWriteError(describeTradeWriteError(createdRef.current.assetId, error));
      // The empty instrument shows in Patrimonio («Mai comprato») and comes back in the card's list.
      queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
    }
    setCreatedAssetId(createdRef.current.assetId ?? null);
    setSaving(false);
  };

  const ignore = () => {
    if (!ownerId) return;
    const state = { status: 'ignored' as const };
    focusLineRef.current = true;
    recordProposal(key, state);
    void saveOutcome({ ownerId, threadId, messageId, key, state });
  };

  const onPriceChange = (text: string) => {
    setPriceText(text);
    const value = Number.parseFloat(text.replace(',', '.'));
    setCorrectedPrice(Number.isFinite(value) && value > 0 ? value : null);
  };

  const preloadForms = () => {
    if (resolved.route !== 'form') return;
    LazyTransactionDialog.preload().catch(() => {});
    if (!resolved.asset) LazyAssetDialog.preload().catch(() => {});
  };

  const fresh = proposal.newInstrument;
  const name = resolved.asset?.name ?? fresh?.name ?? '';
  const shownTicker = resolved.asset ? getAssetDisplayTicker(resolved.asset) : (fresh?.ticker.toUpperCase() ?? '');
  const isNewInstrument = (!resolved.asset && Boolean(fresh)) || resolved.createdHere;
  const typeLabel = fresh ? TRADE_TYPE_LABELS[fresh.type] : null;
  const fees = proposal.fees ?? 0;
  const tradeDate = new Date(`${proposal.dateIso}T12:00:00`);
  // A named account is never «nessun conto»: not found once the reads are in (as the expense card says), unsaid while they load.
  const accountLabel = resolved.account
    ? `«${resolved.account.name}»`
    : proposal.accountId
      ? readsLoading ? null : PROPOSAL_ACCOUNT_NOT_FOUND_LABEL
      : PROPOSAL_NO_ACCOUNT_LABEL;
  const tradeAsset = resolved.asset ?? createdBond;
  const prefill = {
    type: proposal.kind,
    quantity: proposal.quantity,
    date: tradeDate,
    pricePerUnit: proposal.pricePerUnit,
    fees: proposal.fees,
    settledTotalEur: proposal.settledTotalEur,
    withheldTaxEur: proposal.kind === 'sell' ? proposal.withheldTaxEur : undefined,
    linkedCashAssetId: resolved.account?.id,
    note: proposal.note,
  };
  const showPriceField = resolved.needsPrice && !closed;

  let lines: ReactNode;
  if (resolved.route === 'form') {
    lines = (
      <>
        <p className="mt-1 text-[13px] text-foreground">
          Nominale <span className="font-mono tabular-nums">{quantityFormat(proposal.quantity)} €</span> · quotazione{' '}
          <span className="font-mono tabular-nums">{priceFormat(proposal.pricePerUnit)}</span>
        </p>
        {fees > 0 && <p className="mt-1 text-[13px] text-foreground">Commissione {amountFormat(fees)} {resolved.currency}</p>}
      </>
    );
  } else {
    lines = (
      <>
        <p className="mt-1 text-[13px] text-foreground">
          <span className="font-mono tabular-nums">{quantityFormat(proposal.quantity)}</span> ×{' '}
          <span className="font-mono tabular-nums">{priceFormat(resolved.pricePerUnit)}</span> {resolved.currency}
        </p>
        {fees > 0 && <p className="mt-1 text-[13px] text-foreground">Commissione {amountFormat(fees)} {resolved.currency}</p>}
        {resolved.nativeTotal !== null && (
          <p className="mt-1 text-[13px] text-foreground">
            Totale <span className="font-mono tabular-nums">{amountFormat(resolved.nativeTotal)}</span> {resolved.currency}
          </p>
        )}
        {(fx.line || fx.eur) && (
          <p className="mt-1 text-[13px] text-muted-foreground">
            {[fx.line, fx.eur].filter(Boolean).join(' · ')}
          </p>
        )}
      </>
    );
  }

  return (
    <motion.div
      variants={cardEnterVariants}
      initial="enter"
      animate="center"
      data-generated
      data-proposal={key}
      className={cn('my-3 min-w-0 border p-4', COSTUME_GENERATED_FILL_CLASS, COSTUME_FRAME_RADIUS_CLASS, AI_GENERATED_SURFACE_CLASS)}
    >
      <p className={cn(TILE_EYEBROW_CLASS, AI_GENERATED_EYEBROW_CLASS)}>L&apos;Assistente propone</p>

      <p className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold leading-snug text-foreground">
        <span className="min-w-0 break-words">
          {proposal.kind === 'buy' ? 'Acquisto' : 'Vendita'}
          {name && ` · ${name}`}
          {shownTicker && <span className="font-mono text-[13px] font-normal text-muted-foreground"> {shownTicker}</span>}
        </span>
        {isNewInstrument && typeLabel && (
          <span className="rounded-md border border-border px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
            Nuovo strumento · {typeLabel}
          </span>
        )}
      </p>

      {/* While the page reads, nothing computed on reads it does not hold yet: the wait line says it. */}
      {!(readsLoading && !closed) && (
        <>
          {lines}
          <p className="mt-1 text-[13px] text-foreground">
            {formatItalianDate(tradeDate)}
            {accountLabel && ` · ${accountLabel}`}
          </p>
        </>
      )}
      {proposal.note && <p className="mt-1 text-[13px] text-foreground">«{proposal.note}»</p>}
      {resolved.route === 'form' && <p className="mt-1 text-[13px] text-muted-foreground">{TRADE_BOND_FORM_NOTE}</p>}

      <p className="mt-2 text-[13px] leading-[1.45] text-muted-foreground">{proposal.reason}</p>

      {resolved.dropped.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-[13px] leading-[1.45] text-muted-foreground">
          {resolved.dropped.map((drop) => (
            <li key={drop}>{drop}</li>
          ))}
        </ul>
      )}
      {readFailed && cardState.status === 'open' && (
        <ErrorNotice
          compact
          live={false}
          className="mt-3 shadow-none!"
          onRetry={retryReads}
          notice={describeReadFailure({
            canRetry: true,
            subject: 'Registra',
            consequence: 'Strumenti e conti non sono stati letti: non puoi ancora confermare.',
          })}
        />
      )}
      {cardState.status === 'open' && cardState.line !== null && (
        <p className="mt-2 text-[13px] leading-[1.45] text-warning-foreground">{cardState.line}</p>
      )}
      {showPriceField && (
        <div className="mt-2 flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${key}-price`} className="text-[13px]">
            Prezzo per unità in {resolved.currency}
          </Label>
          <Input
            id={`${key}-price`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={priceText}
            onChange={(event) => onPriceChange(event.target.value)}
            className="h-11 max-w-[12rem] font-mono tabular-nums desktop:h-9"
          />
        </div>
      )}
      {writeError && (
        <p role="alert" className="mt-2 text-[13px] leading-[1.45] text-destructive">
          {writeError}
        </p>
      )}

      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
        {closed ? (
          <p
            ref={stateLineRef}
            tabIndex={-1}
            className={cn(
              'flex flex-wrap items-center gap-1.5 text-[13px] outline-none',
              cardState.status === 'written' ? 'font-medium text-positive' : 'text-muted-foreground',
            )}
          >
            {cardState.status === 'written' && <Check className="h-4 w-4" aria-hidden="true" />}
            <span>{cardState.line}</span>
            {cardState.status === 'written' && (
              <>
                <span aria-hidden="true">·</span>
                <Link href="/dashboard/assets" className="font-normal text-foreground underline underline-offset-2">
                  apri in Patrimonio
                </Link>
              </>
            )}
          </p>
        ) : (
          <>
            <Button
              ref={confirmButtonRef}
              size="sm"
              className="h-11 desktop:h-9"
              onClick={confirm}
              onMouseEnter={preloadForms}
              onFocus={preloadForms}
              disabled={!cardState.canConfirm || !ownerId}
              aria-label={isDemo ? `${cardState.confirmLabel} — non disponibile in modalità demo` : undefined}
            >
              {cardState.status === 'saving' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Registrazione…
                </>
              ) : (
                cardState.confirmLabel
              )}
            </Button>
            <Button variant="ghost" size="sm" className="h-11 desktop:h-9" onClick={ignore} disabled={!cardState.canIgnore}>
              Ignora
            </Button>
            {cardState.waitLine && <span className="text-[13px] text-muted-foreground">{cardState.waitLine}</span>}
          </>
        )}
      </div>

      {openForm === 'asset' && fresh && (
        <LazyAssetDialog
          fallback={null}
          open
          onClose={() => setOpenForm((current) => (current === 'asset' ? 'none' : current))}
          initialType="bond"
          createPrefill={{ name: fresh.name, ticker: fresh.ticker, isin: fresh.isin, currency: fresh.currency }}
          returnFocusTo={confirmButtonRef}
          onRegisterTrade={(created) => {
            setCreatedBond(created);
            setOpenForm('trade');
          }}
        />
      )}
      {openForm === 'trade' && tradeAsset && (
        <LazyTransactionDialog
          fallback={null}
          open
          onClose={() => setOpenForm('none')}
          asset={tradeAsset}
          prefill={prefill}
          returnFocusTo={confirmButtonRef}
          onCreated={(result) => {
            setOpenForm('none');
            recordWritten(createdBond ? [result.transactionId, createdBond.id] : [result.transactionId]);
          }}
        />
      )}
    </motion.div>
  );
}

/**
 * What `MarkdownPre` renders for a ```trade-proposal block: the card, or — when the block does not
 * parse — the code the model wrote, so the user still sees it.
 */
export function TradeProposalBlock({ source, index, codeBlock }: { source: string; index: number; codeBlock: ReactNode }) {
  const proposal = parseTradeProposal(source);
  if (!proposal) return <>{codeBlock}</>;
  return <TradeProposalCard proposal={proposal} index={index} />;
}

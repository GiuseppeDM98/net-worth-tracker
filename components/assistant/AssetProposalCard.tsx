'use client';

/**
 * The confirmation half of the ```asset-proposal protocol (Assistente › Registra, 2026-12-01;
 * doc/guide/assistente-registra.md § Conti, immobili, fondi pensione e prestiti).
 *
 * The model proposes an account, a property, a pension fund or a loan the user already has;
 * nothing is written until the user presses «Conferma», and then the BROWSER writes it through
 * `createAsset`, the asset form's own write, with the document the form writes for that type
 * (`resolveAssetProposal`, lib/utils/assetProposal.ts). A property told with its mortgage is ONE
 * card: the property first, then the loan linked to its id; a failed loan is retried alone.
 *
 * Once, even after a reload: the outcome is recorded on the message (`proposals["asset:N"]`) and
 * the state line comes from `describeProposalCardState` (lib/utils/proposalCardState.ts), as the
 * trade card does (TradeProposalCard.tsx).
 *
 * Loaded on demand (`lazyComponent` in AssistantStreamingResponse.tsx): the card and what it
 * imports stay out of the page's first load. It wears the AI accent like every generated card.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/error-notice';
import { TILE_EYEBROW_CLASS } from '@/components/ui/tile';
import { patchMessageProposal, useMessageId } from '@/components/assistant/MessageIdContext';
import { useMessageQuestions } from '@/components/assistant/MessageQuestionsContext';
import { useRegisterRefs } from '@/components/assistant/RegisterRefsContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { AI_GENERATED_EYEBROW_CLASS, AI_GENERATED_SURFACE_CLASS } from '@/lib/constants/aiAccent';
import { COSTUME_FRAME_RADIUS_CLASS, COSTUME_GENERATED_FILL_CLASS } from '@/lib/constants/themeCostume';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import { queryKeys } from '@/lib/query/queryKeys';
import { createAsset } from '@/lib/services/assetService';
import {
  assetProposalLoanFormData,
  parseAssetProposal,
  resolveAssetProposal,
  type AssetProposal,
  type ResolvedAssetProposal,
} from '@/lib/utils/assetProposal';
import { formatItalianDate } from '@/lib/utils/dateHelpers';
import { describeWriteError, PROPOSAL_STATE_NOT_SAVED } from '@/lib/utils/dialogNarrative';
import { proposalKey } from '@/lib/utils/expenseProposal';
import { cardEnterVariants } from '@/lib/utils/motionVariants';
import { describeProposalCardState } from '@/lib/utils/proposalCardState';
import { describeReadFailure } from '@/lib/utils/statesNarrative';
import { cn } from '@/lib/utils';
import type { AssistantProposalState } from '@/types/assistant';

export const ASSET_WRITTEN_LINE = 'creato';
export const ASSET_READS_WAIT_LINE = 'Leggo conti e immobili…';
export const PENSION_FUND_COMPARTO_LINE = 'Imposta il comparto in Patrimonio: finché manca, il fondo conta come azionario.';

/**
 * The write, module-level (the React Compiler: no branch inside the card's `try`). Copied from the
 * rule (2026-12-01, doc/guide/assistente-registra.md): the asset first — kept in `created` for a
 * retry, so a failed mortgage never creates the property twice — then the loan linked to it.
 */
async function writeAssetProposal(
  ownerId: string,
  resolved: ResolvedAssetProposal,
  created: { assetId?: string }
): Promise<string[]> {
  let assetId = resolved.existingPropertyId ?? created.assetId;
  if (!assetId) {
    assetId = await createAsset(ownerId, resolved.create);
    // Kept for the retry: a failed mortgage must not create the property twice.
    created.assetId = assetId;
  }
  if (!resolved.mortgage) return [assetId];
  const { name, residualDebt, ratePct } = resolved.mortgage;
  const loanId = await createAsset(ownerId, assetProposalLoanFormData(name, residualDebt, ratePct, assetId));
  // The property is among the written ids only when this card created it.
  return created.assetId ? [created.assetId, loanId] : [loanId];
}

/** The success toast: what was created, the property and its mortgage named together. */
function describeAssetToast(resolved: ResolvedAssetProposal): string {
  if (resolved.mortgage && resolved.existingPropertyId) return 'Mutuo creato';
  if (resolved.mortgage) return 'Immobile e mutuo creati';
  return `${resolved.labels.kind} creato`;
}

/** The error line: a property already created says so, and the button becomes «Riprova». */
function describeAssetWriteError(createdAssetId: string | undefined, error: unknown): string {
  const message = describeWriteError(error);
  return createdAssetId ? `Immobile creato, ma il mutuo non è stato creato: ${message}` : message;
}

/** Saves the outcome on the message; a failure after a successful write is a toast, never an error state. */
async function saveOutcome(args: { ownerId: string; threadId: string; messageId: string; key: string; state: Omit<AssistantProposalState, 'at'> }): Promise<void> {
  const saved = await patchMessageProposal(args);
  if (!saved && args.state.status === 'written') toast.error(PROPOSAL_STATE_NOT_SAVED);
}

// Grouped from the thousands, as the trade card prints: «2.500,00 €», not the four digits it-IT prints bare.
const euro = (value: number) => `${value.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })} €`;
const ratePct = (value: number) => `${value.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

/** The lines of each type, the asset form's words (§ 4.5 of the rule). */
function describeAssetLines(p: AssetProposal, resolved: ResolvedAssetProposal): string[] {
  const { labels } = resolved;
  const lines: string[] = [];
  if (p.kind === 'realestate' && p.isPrimaryResidence) lines.push('Abitazione principale');
  if (p.kind === 'loan') {
    if (p.ratePct !== undefined && p.ratePct > 0) lines.push(`TAN ${ratePct(p.ratePct)}`);
    // A property named but not found is a problem of the card, never a personal loan (collaudo 2026-12-01).
    if (labels.property) lines.push(`Finanzia ${labels.property}`);
    else if (!p.financedPropertyId) lines.push('Prestito personale');
  }
  if (p.kind === 'pensionFund') {
    const provider = p.provider?.trim();
    if (provider) lines.push(provider);
    if (labels.member) lines.push(`Di ${labels.member}`);
    if (p.unlockDateIso) lines.push(`Riscattabile dal ${formatItalianDate(p.unlockDateIso)}`);
  } else if (labels.member) {
    lines.push(`Intestato a ${labels.member}`);
  }
  return lines;
}

interface AssetProposalCardProps {
  proposal: AssetProposal;
  /** The block's rank among the message's ```asset-proposal blocks: the card's key on the message. */
  index: number;
}

export function AssetProposalCard({ proposal, index }: AssetProposalCardProps) {
  const { ownerId } = useActiveAccount();
  const isDemo = useDemoMode();
  const queryClient = useQueryClient();
  const { asset: refs, readFailed, readsLoading, retryReads } = useRegisterRefs();
  const { messageId, threadId, proposals, recordProposal } = useMessageId();
  const { hasQuestionBlock } = useMessageQuestions();

  const [createdAssetId, setCreatedAssetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);

  const createdRef = useRef<{ assetId?: string }>({});
  const stateLineRef = useRef<HTMLParagraphElement>(null);
  // Set by the click that closes the card: the focus follows the buttons to the line that replaced them.
  const focusLineRef = useRef(false);

  const key = proposalKey('asset', index);
  const resolved = resolveAssetProposal(proposal, refs);

  // A failed or pending read makes every name look new: the notice or the wait says so, the problems would lie.
  const problems = readFailed || readsLoading ? [] : resolved.problems;
  // The duplicate check needs the page's reads (owner, 2026-12-01): «Conferma» waits for them.
  const pending = !isDemo && readsLoading;
  const cardState = describeProposalCardState({
    saved: proposals[key],
    problems,
    pending,
    waitLine: ASSET_READS_WAIT_LINE,
    writtenLine: ASSET_WRITTEN_LINE,
    confirmLabel: createdAssetId ? 'Riprova' : 'Conferma',
    flags: { messageId, saving, readFailed, isDemo, hasQuestionBlock },
  });
  const closed = cardState.status !== 'open' && cardState.status !== 'saving';

  useEffect(() => {
    if (focusLineRef.current && closed) {
      focusLineRef.current = false;
      stateLineRef.current?.focus();
    }
  }, [closed]);

  const confirm = async () => {
    if (!ownerId || !cardState.canConfirm) return;
    setSaving(true);
    setWriteError(null);
    try {
      const writtenIds = await writeAssetProposal(ownerId, resolved, createdRef.current);
      const state = { status: 'written' as const, writtenIds };
      focusLineRef.current = true;
      recordProposal(key, state);
      toast.success(describeAssetToast(resolved));
      queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.overview(ownerId) });
      await saveOutcome({ ownerId, threadId, messageId, key, state });
    } catch (error) {
      console.error('Error writing the proposed asset:', error);
      setWriteError(describeAssetWriteError(createdRef.current.assetId, error));
      // The created property shows in Patrimonio and comes back in the card's references.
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

  const typeLines = describeAssetLines(proposal, resolved);
  const mortgage = resolved.mortgage;
  let mortgageLine: ReactNode = null;
  if (mortgage) {
    mortgageLine = (
      <p className="mt-1 text-[13px] text-foreground">
        Mutuo «{mortgage.name}» · debito residuo <span className="font-mono tabular-nums">{euro(mortgage.residualDebt)}</span>
        {mortgage.ratePct !== undefined && mortgage.ratePct > 0 && <> · TAN {ratePct(mortgage.ratePct)}</>}
      </p>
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

      <p className="mt-1.5 min-w-0 break-words text-[15px] font-semibold leading-snug text-foreground">
        {resolved.labels.kind} · {proposal.name}
      </p>
      <p className="mt-1 text-[13px] text-foreground">
        {resolved.labels.amount} <span className="font-mono tabular-nums">{euro(proposal.amount)}</span>
      </p>
      {typeLines.map((line) => (
        <p key={line} className="mt-1 text-[13px] text-foreground">
          {line}
        </p>
      ))}
      {mortgageLine}

      <p className="mt-2 text-[13px] leading-[1.45] text-muted-foreground">{proposal.reason}</p>

      {!readsLoading && resolved.notes.length > 0 && !closed && (
        <ul className="mt-2 space-y-0.5 text-[13px] leading-[1.45] text-muted-foreground">
          {resolved.notes.map((note) => (
            <li key={note}>{note}</li>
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
            consequence: 'Conti e immobili non sono stati letti: non puoi ancora confermare.',
          })}
        />
      )}
      {cardState.status === 'open' && cardState.line !== null && (
        <p className="mt-2 text-[13px] leading-[1.45] text-warning-foreground">{cardState.line}</p>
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
              size="sm"
              className="h-11 desktop:h-9"
              onClick={confirm}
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
      {cardState.status === 'written' && proposal.kind === 'pensionFund' && (
        <p className="mt-2 text-[13px] leading-[1.45] text-muted-foreground">{PENSION_FUND_COMPARTO_LINE}</p>
      )}
    </motion.div>
  );
}

/**
 * What `MarkdownPre` renders for a ```asset-proposal block: the card, or — when the block does not
 * parse — the code the model wrote, so the user still sees it.
 */
export function AssetProposalBlock({ source, index, codeBlock }: { source: string; index: number; codeBlock: ReactNode }) {
  const proposal = parseAssetProposal(source);
  if (!proposal) return <>{codeBlock}</>;
  return <AssetProposalCard proposal={proposal} index={index} />;
}

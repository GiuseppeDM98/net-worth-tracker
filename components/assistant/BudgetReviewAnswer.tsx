'use client';

import { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { Button } from '@/components/ui/button';
import { MoneyField } from '@/components/ui/path-fields';
import { TILE_EYEBROW_CLASS } from '@/components/ui/tile';
import { patchMessageProposal, useMessageId } from '@/components/assistant/MessageIdContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { AI_GENERATED_EYEBROW_CLASS, AI_GENERATED_SURFACE_CLASS } from '@/lib/constants/aiAccent';
import { COSTUME_FRAME_RADIUS_CLASS, COSTUME_GENERATED_FILL_CLASS, COSTUME_PILL_RADIUS_CLASS } from '@/lib/constants/themeCostume';
import { budgetConfigQueryOptions, useBudgetConfigQuery } from '@/lib/hooks/useBudgetConfigQuery';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import { saveBudgetConfig } from '@/lib/services/budgetService';
import { applyBudgetReviewProposal, type BudgetReviewApplyResult, type BudgetReviewWrite } from '@/lib/utils/budgetReviewApply';
import { describeBudgetReviewCeiling, describeBudgetReviewRefusal, describeBudgetReviewWritten } from '@/lib/utils/budgetNarrative';
import { roundToCents } from '@/lib/utils/cents';
import { BUDGET_STATE_NOT_SAVED } from '@/lib/utils/dialogNarrative';
import { PROPOSAL_INTERRUPTED_LINE, proposalKey } from '@/lib/utils/expenseProposal';
import { cardEnterVariants } from '@/lib/utils/motionVariants';
import { cn } from '@/lib/utils';
import type { AssistantBudgetReview, AssistantBudgetReviewCard } from '@/types/assistant';

type CardWriteResult = BudgetReviewApplyResult;
type CardRefusal = Exclude<BudgetReviewApplyResult, { status: 'ok' }>;

function toWrite(card: AssistantBudgetReviewCard, amount: number, newItemId: string): BudgetReviewWrite {
  return card.kind === 'change'
    ? { kind: 'change', itemId: card.itemId, expectedAmount: card.currentAmount, amount }
    : { kind: 'new', categoryId: card.categoryId, categoryName: card.label, period: card.period, amount, newItemId };
}

/**
 * Re-reads the configuration (the document is replaced whole: a copy read earlier may be stale), applies the
 * one proposal, and saves every setting the document held. A refusal writes nothing.
 *
 * Module-level, as the goal card's write: a branch inside the card's try block is a value block the React
 * Compiler refuses (AGENTS.md § React Compiler and the hooks rules).
 */
async function writeBudgetReviewCard(queryClient: QueryClient, ownerId: string, write: BudgetReviewWrite): Promise<CardWriteResult> {
  const config = await queryClient.fetchQuery(budgetConfigQueryOptions(ownerId));
  const result = applyBudgetReviewProposal(config, write);
  if (result.status !== 'ok') return result;
  // Never reconciled: the applier returns the items as read plus the one change, so a category list still
  // loading cannot drop a budget.
  await saveBudgetConfig(ownerId, result.items, {
    overallMonthlyAmount: result.overallMonthlyAmount,
    alertsEnabled: config?.alertsEnabled,
    alertThresholds: config?.alertThresholds,
    reviewedYear: config?.reviewedYear,
  });
  await queryClient.invalidateQueries({ queryKey: queryKeys.budgetConfig.byOwner(ownerId) });
  return result;
}

// The cards of a page write one at a time: each save replaces the whole document, so the second card must
// re-read what the first one saved, never a copy read beside it.
let budgetWriteChain: Promise<unknown> = Promise.resolve();

function queueBudgetReviewWrite(queryClient: QueryClient, ownerId: string, write: BudgetReviewWrite): Promise<CardWriteResult> {
  const next = budgetWriteChain.then(() => writeBudgetReviewCard(queryClient, ownerId, write));
  budgetWriteChain = next.catch(() => undefined);
  return next;
}

const CARD_BUTTON_CLASS = 'h-11 desktop:h-9';

interface BudgetReviewProposalCardProps {
  card: AssistantBudgetReviewCard;
  /** The card's rank in the table: its outcome is stored under `budget:<index>`. */
  index: number;
}

/**
 * One proposal of the yearly budget review: «Conferma» writes it to `budgets/{ownerId}`, «Modifica» lets the
 * user type another amount first, «Ignora» sets it aside. The outcome is stored on the message (the goal
 * card's rule), so a reload shows what was written and never writes twice.
 *
 * Before any click the card previews the proposal against the LIVE configuration: a budget gone, an amount
 * changed, a category budgeted meanwhile, an allocation already over the «Tetto del mese» are said in place of
 * «Conferma»; a raise that needs a higher ceiling says so (the ceiling moves only as a consequence). The click
 * re-reads the document and decides again: a refusal met there stays until a later read no longer gives it.
 *
 * What the review proposes is the model's turn, so the card wears the AI accent (DESIGN → The AI-Accent Rule);
 * inside the message it is a muted sub-tile, never a card (The Conversation-Is-Content Rule).
 */
function BudgetReviewProposalCard({ card, index }: BudgetReviewProposalCardProps) {
  const { ownerId } = useActiveAccount();
  const isDemo = useDemoMode();
  const queryClient = useQueryClient();
  const { messageId, threadId, proposals, recordProposal } = useMessageId();
  const configQuery = useBudgetConfigQuery(ownerId);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<number | null>(null);
  // A refusal met at the click, with the read it was computed on: it holds only while that read is the one on screen.
  const [refused, setRefused] = useState<{ result: CardRefusal; at: number | undefined } | null>(null);

  const key = proposalKey('budget', index);
  const persisted = proposals[key];
  // A message that never received its server id has nowhere to save an outcome: no button (the goal card's rule).
  const interrupted = messageId.startsWith('local-');

  const amount = editing ? draft : card.target;
  // `data` is null when the owner has no budget document, which IS data; undefined (loading, a failed read) is no preview.
  const preview = persisted === undefined && configQuery.data !== undefined && amount !== null && amount > 0
    ? applyBudgetReviewProposal(configQuery.data, toWrite(card, amount, 'preview'))
    : null;
  const refusal = (refused && refused.at === configQuery.dataUpdatedAt ? refused.result : null) ?? (preview && preview.status !== 'ok' ? preview : null);
  const ceilingLine = !configQuery.isError && preview?.status === 'ok' && preview.raisedOverallTo !== null
    ? describeBudgetReviewCeiling(configQuery.data?.overallMonthlyAmount ?? 0, preview.raisedOverallTo)
    : null;
  const confirmDisabled = saving || isDemo || !ownerId || configQuery.data === undefined || configQuery.isError || amount === null || amount <= 0;

  // The branches of a finished write, outside the try block (React Compiler). `ownerId` comes as a parameter:
  // the guard of handleConfirm does not narrow it here.
  const settle = (result: CardWriteResult, written: number, write: BudgetReviewWrite, owner: string) => {
    if (result.status !== 'ok') {
      setRefused({ result, at: queryClient.getQueryState(queryKeys.budgetConfig.byOwner(owner))?.dataUpdatedAt });
      return;
    }
    const outcome = { status: 'written' as const, writtenIds: [write.kind === 'change' ? write.itemId : write.newItemId], amount: written };
    recordProposal(key, outcome);
    setEditing(false);
    toast.success(describeBudgetReviewWritten(card.kind, written, card.period));
    // The budget IS saved by now: a failed save of the outcome is said, never an error state.
    void patchMessageProposal({ ownerId: owner, threadId, messageId, key, state: outcome }).then((saved) => {
      if (saved === false) toast.error(BUDGET_STATE_NOT_SAVED);
    });
  };

  const handleConfirm = async () => {
    if (!ownerId || isDemo || amount === null || amount <= 0) return;
    const written = roundToCents(amount);
    const write = toWrite(card, written, crypto.randomUUID());
    setSaving(true);
    try {
      const result = await queueBudgetReviewWrite(queryClient, ownerId, write);
      settle(result, written, write, ownerId);
    } catch {
      toast.error('Impossibile salvare il budget');
    }
    setSaving(false);
  };

  const handleIgnore = () => {
    const outcome = { status: 'ignored' as const };
    recordProposal(key, outcome);
    if (ownerId) void patchMessageProposal({ ownerId, threadId, messageId, key, state: outcome });
  };

  const handleEdit = () => {
    if (editing) {
      setEditing(false);
      return;
    }
    setDraft(card.target);
    setEditing(true);
  };

  const chip = card.kind === 'new' ? 'Nuovo budget' : card.period === 'monthly' ? 'Mensile' : 'Annuale';
  const canAnswer = persisted === undefined && !interrupted;

  return (
    <motion.div
      variants={cardEnterVariants}
      initial="enter"
      animate="center"
      data-generated
      data-proposal={key}
      className={cn('my-3 border p-4', COSTUME_GENERATED_FILL_CLASS, COSTUME_FRAME_RADIUS_CLASS, AI_GENERATED_SURFACE_CLASS)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={cn(TILE_EYEBROW_CLASS, AI_GENERATED_EYEBROW_CLASS)}>L&apos;Assistente propone</p>
          <p className="mt-1 text-[15px] font-semibold leading-snug text-foreground">{card.label}</p>
        </div>
        <span className={cn('shrink-0 bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground', COSTUME_PILL_RADIUS_CLASS)}>{chip}</span>
      </div>

      <p className="mt-2 font-mono text-[13px] tabular-nums text-foreground">{card.move}</p>
      <p className="mt-2 text-[13px] leading-[1.45] text-foreground">{card.reason}</p>
      {card.comment && <p className="mt-1.5 text-[13px] leading-[1.45] text-muted-foreground">{card.comment}</p>}
      {ceilingLine && <p className="mt-2 text-[13px] leading-[1.45] text-foreground">{ceilingLine}</p>}

      {/* The field stays open under a refusal: the amount typed may be what is refused (a raise on an allocation
          already over the ceiling), and typing another one is the way out (2026-12-17). */}
      {editing && canAnswer && (
        <div className="mt-3 max-w-xs">
          <MoneyField
            id={`budget-review-${messageId}-${index}`}
            label={card.period === 'monthly' ? 'Nuovo importo al mese' : "Nuovo importo all'anno"}
            value={draft}
            onChange={setDraft}
            hint={draft === null || draft <= 0 ? 'Scrivi un importo maggiore di zero.' : null}
          />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {persisted?.status === 'written' ? (
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-positive">
            <Check className="h-4 w-4" aria-hidden="true" />
            {describeBudgetReviewWritten(card.kind, persisted.amount ?? card.target, card.period)}
          </span>
        ) : persisted?.status === 'ignored' ? (
          <span className="text-[13px] text-muted-foreground">Proposta ignorata</span>
        ) : interrupted ? (
          <span className="text-[13px] text-muted-foreground">{PROPOSAL_INTERRUPTED_LINE}</span>
        ) : refusal ? (
          <>
            <p className="w-full text-[13px] leading-[1.45] text-warning-foreground">{describeBudgetReviewRefusal(refusal, card.period)}</p>
            {editing && (
              <Button variant="outline" size="sm" className={CARD_BUTTON_CLASS} onClick={handleEdit}>
                Annulla
              </Button>
            )}
            <Button variant="ghost" size="sm" className={CARD_BUTTON_CLASS} onClick={handleIgnore}>
              <X className="h-4 w-4" aria-hidden="true" />
              Ignora
            </Button>
          </>
        ) : (
          <>
            {configQuery.isError && (
              <p className="w-full text-[13px] text-muted-foreground">
                I budget non sono stati letti.{' '}
                <button
                  type="button"
                  onClick={() => void configQuery.refetch()}
                  className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring desktop:min-h-0"
                >
                  Riprova
                </button>
              </p>
            )}
            <Button
              size="sm"
              className={CARD_BUTTON_CLASS}
              onClick={handleConfirm}
              disabled={confirmDisabled}
              aria-label={isDemo ? 'Conferma — non disponibile in modalità demo' : 'Conferma'}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Conferma
            </Button>
            <Button variant="outline" size="sm" className={CARD_BUTTON_CLASS} onClick={handleEdit} disabled={saving}>
              {editing ? 'Annulla' : 'Modifica'}
            </Button>
            <Button variant="ghost" size="sm" className={CARD_BUTTON_CLASS} onClick={handleIgnore} disabled={saving}>
              <X className="h-4 w-4" aria-hidden="true" />
              Ignora
            </Button>
          </>
        )}
      </div>
    </motion.div>
  );
}

/**
 * A yearly budget review as the Assistente stores it on its answer (`AssistantMessage.budgetReview`): the
 * verdict, one card per proposal in the table's order, the closing lines — all by code. It takes the place of
 * the answer's Markdown, which holds the same review as text (lib/utils/budgetReviewAnswer.ts).
 */
export function BudgetReviewAnswer({ table }: { table: AssistantBudgetReview }) {
  return (
    <div>
      <p className="text-sm leading-[1.55] text-foreground">{table.verdict}</p>
      {table.cards.map((card, index) => (
        <BudgetReviewProposalCard key={card.ref} card={card} index={index} />
      ))}
      {table.closing.map((line) => (
        <p key={line} className="mt-2 text-[13px] leading-[1.45] text-muted-foreground">
          {line}
        </p>
      ))}
    </div>
  );
}

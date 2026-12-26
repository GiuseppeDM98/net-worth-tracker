'use client';

import { Button } from '@/components/ui/button';
import { Calculator, CornerDownRight, Globe } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AssistantPromptRows, type PromptRow } from '@/components/assistant/AssistantPromptRows';
import { lazyComponent } from '@/components/ui/lazy-component';
import { Skeleton } from '@/components/ui/skeleton';
import { AssistantStreamingResponse } from '@/components/assistant/AssistantStreamingResponse';
import { Tile, TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import type { AssistantFollowUp } from '@/lib/utils/assistantAnswerTail';
import type { Narrative } from '@/lib/utils/narrative';
import type { AssistantMessage, AssistantProposalState } from '@/types/assistant';
import { COSTUME_FRAME_RADIUS_CLASS } from '@/lib/constants/themeCostume';
import { cn } from '@/lib/utils';

interface AssistantConversazioneTileProps {
  /** How the last answer was read, as the tile's aside («Analisi di ottobre 2026»); null on an empty chat. */
  periodLabel: string | null;
  /** The reading line — the chat's question while empty, the message count afterwards. */
  reading: Narrative;
  /** No messages and no thread selected: the suggestions take the body. */
  isEmpty: boolean;
  /** The four suggestions of an empty chat; null while the account's overview loads (four skeleton rows). */
  promptRows: PromptRow[] | null;
  onPromptSelect: (row: PromptRow) => void;
  renderedMessages: AssistantMessage[];
  loadingThreadDetail: boolean;
  /** A thread is selected but still empty → «no messages yet». */
  hasSelectedThread: boolean;
  /** Set when the open thread could not be read. */
  onRetryThread?: () => void;
  isStreaming: boolean;
  streamStatus: 'searching' | 'writing' | 'computing' | 'saving' | null;
  isInterrupted: boolean;
  streamingMessageId: string | undefined;
  followUps: AssistantFollowUp[];
  onRetry: () => void;
  /** The whole chip: the page reads its `action` (send, prefill, focus the composer). */
  onFollowUpSelect: (followUp: AssistantFollowUp) => void;
  /** Anchor for auto-scroll to the latest message — owned by the page (scroll effect). */
  conversationEndRef: React.RefObject<HTMLDivElement | null>;
  /** The open thread and the hook's recorder, handed to the message list for the cards' outcomes. */
  threadId: string | undefined;
  recordProposal: (messageId: string, threadId: string, key: string, state: Omit<AssistantProposalState, 'at'>) => void;
  /** The answer whose reading «cambia» changes, and what pressing it does (the page opens the chooser). */
  changeableMessageId: string | undefined;
  onChangeReading: (message: AssistantMessage, opener: HTMLElement) => void;
  /**
   * The yearly budget review's invite, above the suggestions of an empty chat: given by the page only inside the
   * window; the gate reads the configuration and draws the card, whose button sends at once.
   */
  reviewInvite?: { ownerId: string; todayIso: string; onStart: (year: number) => void };
}

// The invite's reading and card are a chunk of their own (2026-12-17): the empty chat asks for it only inside the
// window, so the rest of the year the page never loads the Budget's service and sentences.
const LazyBudgetReviewInviteGate = lazyComponent(() =>
  import('@/components/assistant/BudgetReviewInviteGate').then((m) => m.BudgetReviewInviteGate),
);

/**
 * What the server is doing beside writing — the web search, the tools' sums (2026-11-26) — as an
 * 11px chip in the aside, so a slow lookup does not read as a generic delay. Nothing else: the wait
 * itself speaks in the answer's place (`AssistantWaiting`, 2026-11-16).
 */
export function StreamStatusChip({
  isStreaming,
  streamStatus,
}: Pick<AssistantConversazioneTileProps, 'isStreaming' | 'streamStatus'>) {
  const prefersReducedMotion = useReducedMotion();
  if (!isStreaming || (streamStatus !== 'searching' && streamStatus !== 'computing')) return null;

  // The tools on the data (2026-11-26) say their own words and icon, never the web's.
  const label = streamStatus === 'computing' ? 'Faccio i conti sui tuoi dati…' : 'Sto cercando sul web…';
  const Icon = streamStatus === 'computing' ? Calculator : Globe;

  return (
    <motion.span
      key={label}
      role="status"
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
      className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-0.5 text-[11px] text-foreground"
    >
      <Icon
        className="h-3 w-3 motion-safe:animate-pulse"
        aria-hidden="true"
      />
      {label}
    </motion.span>
  );
}

/**
 * The conversation as a tile of the page — the content of the Assistente, at the tiles'
 * cadence: eyebrow, how the last answer was read and the streaming state as the aside, a reading
 * line, then the body. Empty, the body is four suggestions built from what the account holds
 * (the first is primary), under the yearly budget review's invite while the page gives one; with a
 * thread, the flat message list and the follow-ups as rows under a sub-eyebrow. Pure presentation —
 * every state is computed by the page and the streaming hook.
 */
export function AssistantConversazioneTile({
  periodLabel,
  reading,
  isEmpty,
  promptRows,
  onPromptSelect,
  renderedMessages,
  loadingThreadDetail,
  hasSelectedThread,
  onRetryThread,
  isStreaming,
  streamStatus,
  isInterrupted,
  streamingMessageId,
  followUps,
  onRetry,
  onFollowUpSelect,
  conversationEndRef,
  threadId,
  recordProposal,
  changeableMessageId,
  onChangeReading,
  reviewInvite,
}: AssistantConversazioneTileProps) {
  const aside = (
    <span className="inline-flex flex-wrap items-center gap-2">
      {periodLabel && <span>{periodLabel}</span>}
      <AnimatePresence>
        <StreamStatusChip isStreaming={isStreaming} streamStatus={streamStatus} />
      </AnimatePresence>
    </span>
  );

  return (
    <Tile eyebrow="Conversazione" aside={aside} reading={reading} className="flex-1" ariaLabel="Conversazione">
      {isEmpty ? (
        <div className="mt-3">
          {reviewInvite && (
            <LazyBudgetReviewInviteGate
              fallback={null}
              ownerId={reviewInvite.ownerId}
              todayIso={reviewInvite.todayIso}
              onStart={reviewInvite.onStart}
              disabled={isStreaming}
            />
          )}
          {promptRows ? (
            <AssistantPromptRows rows={promptRows} onSelect={onPromptSelect} disabled={isStreaming} ariaLabel="Domande suggerite" />
          ) : (
            // The overview is loading: four rows of the same height, so the suggestions never jump in.
            <div className="space-y-1" aria-hidden="true">
              {[0, 1, 2, 3].map((index) => <Skeleton key={index} className={cn('h-11', COSTUME_FRAME_RADIUS_CLASS)} />)}
            </div>
          )}
        </div>
      ) : loadingThreadDetail && renderedMessages.length === 0 ? (
        // Only a thread opened with nothing to show yet: a new conversation reads its saved thread
        // while the answer streams (the id arrives with `meta`), and the skeleton there was a flash
        // that mounted the messages again (owner, phase F of 2026-11-25).
        <div className="mt-4 space-y-2" role="status" aria-label="Caricamento conversazione">
          <Skeleton className={cn('ml-auto h-10 w-2/3', COSTUME_FRAME_RADIUS_CLASS)} />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-5/6" />
        </div>
      ) : renderedMessages.length === 0 && onRetryThread ? (
        // A thread that could not be read is not a thread with no messages.
        <div className="mt-3 flex flex-wrap items-center gap-3" role="alert">
          <p className="text-[13px] text-destructive">Non riesco a leggere questa conversazione.</p>
          <Button type="button" variant="outline" size="sm" className="max-desktop:h-11" onClick={onRetryThread}>
            Riprova
          </Button>
        </div>
      ) : renderedMessages.length === 0 && hasSelectedThread ? (
        <p className="mt-3 text-[13px] text-muted-foreground">Nessun messaggio ancora: scrivi la tua domanda qui sotto.</p>
      ) : (
        <div className="mt-4">
          <AssistantStreamingResponse
            messages={renderedMessages}
            isInterrupted={isInterrupted}
            onRetry={onRetry}
            streamingMessageId={streamingMessageId}
            streamStatus={streamStatus}
            threadId={threadId}
            recordProposal={recordProposal}
            changeableMessageId={changeableMessageId}
            onChangeReading={onChangeReading}
          />
          {followUps.length > 0 && (
            <div className="mt-4 border-t border-border pt-3">
              <p className={`${TILE_SUB_EYEBROW_CLASS} inline-flex items-center gap-1.5`}>
                <CornerDownRight className="h-3 w-3" aria-hidden="true" />
                Continua con
              </p>
              <div className="mt-1">
                <AssistantPromptRows
                  rows={followUps.map((followUp) => ({ id: followUp.id, label: followUp.label }))}
                  onSelect={(row) => {
                    const followUp = followUps.find((f) => f.id === row.id);
                    if (followUp) onFollowUpSelect(followUp);
                  }}
                  disabled={isStreaming}
                  ariaLabel="Continua con"
                />
              </div>
            </div>
          )}
        </div>
      )}
      {/* Anchor for auto-scroll to latest message; its scroll margin clears the sticky composer
          (and, on a phone in portrait, the bottom pill) when the page brings it into view. */}
      <div ref={conversationEndRef} className="scroll-mb-36 max-desktop:portrait:scroll-mb-46" />
    </Tile>
  );
}

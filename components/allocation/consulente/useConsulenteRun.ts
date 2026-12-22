'use client';

/**
 * The RUN as state started from a gesture (2026-10-20): «Avvia la ricerca» calls `start`, which
 * sends the route ONE request per stage (Vercel's Hobby plan stops a function at 300 s), reading each SSE
 * stream to its `done` before the next, and moves `state` stage by stage. Two parts since 2026-12-08:
 * the HEAD (diagnosis · strategy · instruments · instruments2 · review), where a stage that fails or is cut
 * is remembered as `resumeFrom` and «Riprova» (`retry`) restarts there, on the persisted document, never
 * from scratch; and the TAIL on the finished report (`runConsulenteTail`: the supervisor in two halves, the correction and
 * the second reading it may ask, the operating plan), which reads the document after every request to know
 * what is due and never fails the run.
 *
 * Not an effect, by lesson: a first cut started the stream in a `useEffect` with a ref guard,
 * and React's StrictMode (dev) mounted the effect twice — the guard kept the FIRST closure, whose
 * cleanup had already flagged it cancelled, so every event was dropped and the page stayed on
 * «Avvio il percorso» while the server finished the run. A request that spends minutes and money
 * belongs to the click that asked for it, never to a mount.
 */

import { useCallback, useRef, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import { forEachSseEvent } from '@/lib/utils/sseReader';
import { queryKeys } from '@/lib/query/queryKeys';
import { getAllocationAdvice } from '@/lib/services/allocationAdviceService';
import { nextTailStage } from '@/lib/utils/adviceSupervisor';
import { SUPERVISOR_STEP_CUT_AFTER_MS } from '@/lib/utils/adviceSupervisor';
import { RUN_REQUEST_CEILING_MS } from '@/lib/utils/allocationAdviceDocument';
import {
  ALLOCATION_ADVICE_CONDITIONAL_STAGES,
  ALLOCATION_ADVICE_HEAD_STAGES,
  type AllocationAdviceHeadStage,
  type AllocationAdviceInterview,
  type AllocationAdviceRunEvent,
  type AllocationAdviceRunStage,
  type AllocationAdviceStage,
  type AllocationAdviceTailStage,
} from '@/types/allocationAdvice';
import type { AllocationAdviceAnswers } from '@/lib/utils/allocationAdviceProposal';

/**
 * The interview rides with the answers (2026-11-08): «Riprova» on a failed diagnosis resends it.
 * `conditional`: the rows this run entered that not every run has — the reading's second half, the correction and the second
 * reading (2026-12-08); absent or empty, the screen lists the rows every run has. `failed`: the steps of the
 * tail that did not land — the run goes on past them, and their rows keep the mark (2026-12-08).
 */
export type ConsulenteRunState =
  | { kind: 'idle' }
  /** `stageStartedAt`: `Date.now()` when the run opened or the stage changed (the elapsed clock of the stage row, 2026-11-07). */
  | { kind: 'running'; answers: AllocationAdviceAnswers; interview: AllocationAdviceInterview | null; stage: AllocationAdviceStage | null; stageStartedAt: number; conditional?: readonly AllocationAdviceStage[]; failed?: readonly AllocationAdviceStage[] }
  | { kind: 'failed'; answers: AllocationAdviceAnswers; interview: AllocationAdviceInterview | null; error: string; retryable: boolean; resumeFrom: AllocationAdviceHeadStage }
  | { kind: 'done'; answers: AllocationAdviceAnswers; interview: AllocationAdviceInterview | null; conditional?: readonly AllocationAdviceStage[]; failed?: readonly AllocationAdviceStage[] };

/** The response's body, or the route's own sentence as a failure. */
async function openRunBody(response: Response): Promise<ReadableStream<Uint8Array>> {
  if (!response.ok || !response.body) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error ?? 'Impossibile avviare il percorso del Consulente');
  }
  return response.body;
}

const CUT_SHORT = 'La corsa si è interrotta prima della fine. Riprova: riparte dalla fase rimasta a metà.';

export type StageOutcome = { ok: true } | { ok: false; error: string; retryable: boolean };

/** One stage's request, read to its end: `done` to go on, `error` or a cut to stop there. */
export async function requestStage(
  ownerId: string,
  payload: { stage: AllocationAdviceRunStage; answers?: AllocationAdviceAnswers; request?: string; interview?: AllocationAdviceInterview | null },
  onStage: (stage: AllocationAdviceStage) => void
): Promise<StageOutcome> {
  const response = await authenticatedFetch('/api/allocation-advice/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: ownerId, ...payload }),
  });
  const body = await openRunBody(response);
  // The terminal event, read after the stream closes: a stream that ends without one is a
  // stage the platform cut — the document says where (the query rereads it).
  const outcome: { value: StageOutcome } = { value: { ok: false, error: CUT_SHORT, retryable: true } };
  await forEachSseEvent<AllocationAdviceRunEvent>(body, (event) => {
    if (event.type === 'stage') onStage(event.stage);
    if (event.type === 'done') outcome.value = { ok: true };
    if (event.type === 'error') outcome.value = { ok: false, error: event.error, retryable: event.retryable ?? true };
  });
  return outcome.value;
}

const TAIL_NOT_STARTED: Record<AllocationAdviceTailStage, string> = {
  supervisor: 'La lettura del supervisore non è partita.',
  supervisor2: 'La seconda parte della lettura del supervisore non è partita.',
  remedies: 'La verifica dei punti del supervisore non è partita.',
  correction: 'La correzione non è partita.',
  recheck: 'La seconda lettura del supervisore non è partita.',
  plan: 'Il piano operativo non è partito.',
};

/**
 * A request of the tail (2026-11-19, 2026-12-08), which never fails the run: an error event, a 429 or a
 * dropped stream all come back as an outcome — the report is the run's result, and each step's own row
 * tells what did not land. A module function, so the hooks hold no try/catch of their own.
 */
export async function requestTailQuietly(ownerId: string, stage: AllocationAdviceTailStage, onStage: (stage: AllocationAdviceStage) => void = () => {}): Promise<StageOutcome> {
  try {
    return await requestStage(ownerId, { stage }, onStage);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : TAIL_NOT_STARTED[stage], retryable: true };
  }
}

/** The operating plan alone: «Scrivi il piano operativo», and the plan a user's revision asks. */
export function requestPlanQuietly(ownerId: string, onStage: (stage: AllocationAdviceStage) => void): Promise<StageOutcome> {
  return requestTailQuietly(ownerId, 'plan', onStage);
}

export type TailStep = { stage: AllocationAdviceTailStage; outcome: StageOutcome };

/**
 * A request that came back without its end after this long was cut by the PLATFORM (the function's 300 s, less
 * what the network takes to say so); one that came back sooner lost its stream, and the server is still on it.
 */
const PLATFORM_CUT_AFTER_MS = RUN_REQUEST_CEILING_MS - 10_000;

/**
 * After a step the platform cut, how long from its request before the next one leaves: the server reads the
 * step as going until `SUPERVISOR_STEP_CUT_AFTER_MS` after it STARTED — a few seconds after the request left —
 * and refuses a plan beside it. Sent at once (2026-12-08) the plan was refused and never written.
 */
const AFTER_CUT_HOLD_MS = SUPERVISOR_STEP_CUT_AFTER_MS + 15_000;

/** Resolves when the clock passes `until`; read from the clock at every tick, so a tab put to sleep wakes on time. */
async function waitUntil(until: number): Promise<void> {
  while (Date.now() < until) await new Promise((resolve) => setTimeout(resolve, Math.min(1_000, Math.max(50, until - Date.now()))));
}

/**
 * The tail of a path on its finished report: after every request the document is read again from the store
 * and `nextTailStage` says what is due — the supervisor first when `supervise`, the correction and the
 * second reading only when a point calls them, the plan last. Nothing is asked twice in one chain, so a step
 * that failed never holds the next one back; a document that cannot be read ends the chain (the report page
 * offers each missing step with its own button). `onStage` fires when a request is SENT: the row lights
 * before the server's first event; `onOutcome` when it answered. A step whose stream dropped while the server
 * is still on it ends the chain there (`nextTailStage`): the page follows it as a step going elsewhere, and
 * offers what is left when it lands. After a step the PLATFORM cut, the next row lights and its request waits
 * out what the server still reads as a step going (`AFTER_CUT_HOLD_MS`). `supervise`: `true` asks a new
 * reading, `'unread'` only on a report nobody read (the run's), `false` none.
 * Resolves with what each request answered, in order; never rejects.
 */
export async function runConsulenteTail(args: {
  ownerId: string;
  queryClient: QueryClient;
  supervise: boolean | 'unread';
  onStage?: (stage: AllocationAdviceTailStage) => void;
  onOutcome?: (step: TailStep) => void;
}): Promise<TailStep[]> {
  const { ownerId, queryClient, supervise, onStage, onOutcome } = args;
  const asked: AllocationAdviceTailStage[] = [];
  const cut: AllocationAdviceTailStage[] = [];
  const steps: TailStep[] = [];
  let holdUntil = 0;
  for (;;) {
    // Fresh from the store, and into the cache: the page shows what the last request wrote.
    const document = await queryClient
      .fetchQuery({ queryKey: queryKeys.allocationAdvice.all(ownerId), queryFn: () => getAllocationAdvice(ownerId), staleTime: 0 })
      .catch(() => null);
    const next = document ? nextTailStage(document, asked, { supervise, now: Date.now(), cut }) : null;
    if (next === null) return steps;
    asked.push(next);
    onStage?.(next);
    await waitUntil(holdUntil);
    const sentAt = Date.now();
    const step: TailStep = { stage: next, outcome: await requestTailQuietly(ownerId, next) };
    if (!step.outcome.ok && Date.now() - sentAt >= PLATFORM_CUT_AFTER_MS) {
      cut.push(next);
      holdUntil = sentAt + AFTER_CUT_HOLD_MS;
    }
    steps.push(step);
    onOutcome?.(step);
  }
}

export function useConsulenteRun(ownerId: string, onFinished: () => void) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<ConsulenteRunState>({ kind: 'idle' });
  // One stream at a time: a second `start` while one runs is ignored.
  const inFlight = useRef(false);

  const start = useCallback(
    (answers: AllocationAdviceAnswers, from: AllocationAdviceHeadStage = 'diagnosis', interview: AllocationAdviceInterview | null = null) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setState({ kind: 'running', answers, interview, stage: from === 'diagnosis' ? null : from, stageStartedAt: Date.now() });

      // The stage in flight: a request that THROWS (a non-ok status, a stream the network drops) is
      // remembered by the stage it was in, never by the chain's start — «Riprova» does not re-pay a
      // stage the document already holds (2026-11-07).
      let reached: AllocationAdviceHeadStage = from;
      const run = async () => {
        // The rows this run entered that not every run has, in the order it met them.
        const conditional: AllocationAdviceStage[] = [];
        // The steps of the tail that did not land: the run goes on, their rows keep the mark.
        const failed: AllocationAdviceStage[] = [];
        const onStage = (reachedStage: AllocationAdviceStage) => {
          if (ALLOCATION_ADVICE_CONDITIONAL_STAGES.includes(reachedStage) && !conditional.includes(reachedStage)) conditional.push(reachedStage);
          setState({ kind: 'running', answers, interview, stage: reachedStage, stageStartedAt: Date.now(), conditional: [...conditional], failed: [...failed] });
        };
        for (const stage of ALLOCATION_ADVICE_HEAD_STAGES.slice(ALLOCATION_ADVICE_HEAD_STAGES.indexOf(from))) {
          reached = stage;
          // The first request creates the document: it alone carries the answers and the interview.
          const result = await requestStage(ownerId, stage === 'diagnosis' ? { stage, answers, interview } : { stage }, onStage);
          // The report's query rereads after every stage: a reload mid-run shows what landed.
          await queryClient.invalidateQueries({ queryKey: queryKeys.allocationAdvice.all(ownerId) });
          if (!result.ok) {
            setState({ kind: 'failed', answers, interview, error: result.error, retryable: result.retryable, resumeFrom: stage });
            return;
          }
        }
        // The report is there: whatever the tail's outcome, the run is done.
        await runConsulenteTail({ ownerId, queryClient, supervise: 'unread', onStage, onOutcome: (step) => void (step.outcome.ok || failed.push(step.stage)) });
        setState({ kind: 'done', answers, interview, conditional: [...conditional], failed: [...failed] });
        onFinished();
      };

      run()
        .catch((error: unknown) => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.allocationAdvice.all(ownerId) });
          setState({ kind: 'failed', answers, interview, error: error instanceof Error ? error.message : 'Impossibile avviare il percorso del Consulente', retryable: true, resumeFrom: reached });
        })
        .finally(() => {
          inFlight.current = false;
        });
    },
    [ownerId, onFinished, queryClient]
  );

  /** After a failure: the same answers and the same interview, from the stage that failed. */
  const retry = useCallback(() => {
    if (state.kind !== 'failed') return;
    start(state.answers, state.resumeFrom, state.interview);
  }, [state, start]);

  const reset = useCallback(() => setState({ kind: 'idle' }), []);

  return { state, start, retry, reset };
}

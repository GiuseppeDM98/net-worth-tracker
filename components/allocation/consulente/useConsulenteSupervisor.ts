'use client';

/**
 * The supervisor asked from the page «Il supervisore» (2026-12-08, doc/guide/consulente-supervisore.md): the tail
 * of a path on a report that is already there — `launch` opens it with a new reading (then its correction and
 * its second reading when the reading asks them, then the operating plan the corrected report lacks), `finish`
 * only asks what a closed tab left unasked. The chain is the run's own (`runConsulenteTail`): each next request
 * is decided from the document read back from the store, so the page follows it step by step.
 *
 * Started from the click, never from a mount; a second click while one is in flight sends nothing. No step ever
 * fails the report: a request that did not land leaves its sentence here (`failed`) — one that was not even sent
 * (a 429, the network) wrote nothing on the document.
 */

import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import type { AllocationAdviceTailStage } from '@/types/allocationAdvice';
import { runConsulenteTail } from './useConsulenteRun';

export type ConsulenteSupervisorState =
  | { kind: 'idle' }
  /** `stage` null until the first request is sent; `stageStartedAt` as in the run (the row's clock). */
  | { kind: 'running'; stage: AllocationAdviceTailStage | null; stageStartedAt: number; entered: readonly AllocationAdviceTailStage[] }
  | { kind: 'failed'; error: string };

export function useConsulenteSupervisor(ownerId: string) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<ConsulenteSupervisorState>({ kind: 'idle' });
  const inFlight = useRef(false);

  const start = useCallback(
    (supervise: boolean) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setState({ kind: 'running', stage: null, stageStartedAt: Date.now(), entered: [] });
      const onStage = (stage: AllocationAdviceTailStage) =>
        setState((current) => ({ kind: 'running', stage, stageStartedAt: Date.now(), entered: [...(current.kind === 'running' ? current.entered : []), stage] }));
      // `runConsulenteTail` never throws: a request that cannot be sent comes back as a failed step.
      void runConsulenteTail({ ownerId, queryClient, supervise, onStage })
        .then(async (steps) => {
          await queryClient.invalidateQueries({ queryKey: queryKeys.allocationAdvice.all(ownerId) }).catch(() => undefined);
          const missed = steps.find((step) => !step.outcome.ok);
          setState(missed && !missed.outcome.ok ? { kind: 'failed', error: missed.outcome.error } : { kind: 'idle' });
        })
        .catch((error: unknown) => setState({ kind: 'failed', error: error instanceof Error ? error.message : 'Impossibile far rileggere il report' }))
        .finally(() => {
          inFlight.current = false;
        });
    },
    [ownerId, queryClient]
  );

  const launch = useCallback(() => start(true), [start]);
  const finish = useCallback(() => start(false), [start]);

  return { state, launch, finish };
}

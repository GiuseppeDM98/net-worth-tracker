'use client';

/**
 * The Compravendita PATH: one question per screen, «Indietro» always, the draft on this browser —
 * every screen is the guided paths' card (`PathCard`, components/ui/path-card.tsx), so the reader learns
 * one shape; the controls are CompravenditaScreens.tsx. The last screen lists the plan in sentences and
 * «Conferma» runs it (lib/services/realEstateOperationService.ts); a confirmed run shows what it wrote.
 * «Ricomincia» (owner, 2026-10-21 tour) clears the draft from any screen.
 */

import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import type { Asset, FamilyMember } from '@/types/assets';
import { queryKeys } from '@/lib/query/queryKeys';
import {
  clearStoredDraft,
  initialAnswers,
  initialDraft,
  nextWaitsForExpenses,
  readStoredDraft,
  realEstateOperationReducer,
  screenNeedsExpenses,
  screenPosition,
  screensFor,
  writeStoredDraft,
  type RealEstateDraftContext,
} from '@/lib/utils/realEstateOperationDraft';
import { buildRealEstatePlan, figuresOf, propertyNameOf } from '@/lib/utils/realEstateOperationPlan';
import { describeDone, describeFutureRun, describePartialFailure, describePlanStep, describeScreenBlock, describeWriteErrorCause, firstScreenRefusal, screenCopy, type PlanNames } from '@/lib/utils/realEstateOperationNarrative';
import { executeRealEstatePlan, readAssetsFromServer } from '@/lib/services/realEstateOperationService';
import { PATH_BUTTON_CLASS, PathCard, PathDoneCard } from '@/components/ui/path-card';
import { Button } from '@/components/ui/button';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import { ScreenBody } from './CompravenditaScreens';
import { COSTUME_FRAME_RADIUS_CLASS } from '@/lib/constants/themeCostume';
import { cn } from '@/lib/utils';

/** `steps`: the writes as they were confirmed. The plan is recomputed on what the first ones moved, and would list others. */
type RunState = { kind: 'idle' } | { kind: 'running'; steps: string[] } | { kind: 'done'; message: string } | { kind: 'failed'; message: string; awayMessage: string; steps: string[] };

/** Long enough to be read whole: it names the step and the place to look. */
const FAILURE_TOAST_MS = 60_000;

/** The read before the writes gives up: a dead network the browser still calls online has no timeout of its own. */
export const RECHECK_TIMEOUT_MS = 15_000;

/** Its toast is closed by the next «Conferma»: «nulla è stato registrato» beside a run that succeeded would be false. */
const LEFT_TOAST_ID = 'compravendita-left';
const LEFT_BEFORE_WRITING = 'Compravendita: sei uscito prima che iniziassi a scrivere, nulla è stato registrato. Le risposte sono ancora nel percorso.';

interface CompravenditaWizardProps {
  ownerId: string;
  context: RealEstateDraftContext;
  familyMembers: readonly FamilyMember[];
  /** Whether this path holds a run, going or ended: the page keeps it on screen whatever the reads do. Stable per account. */
  onRunChange: (isHeld: boolean) => void;
}

export function CompravenditaWizard({ ownerId, context, familyMembers, onRunChange }: CompravenditaWizardProps) {
  const queryClient = useQueryClient();
  const storage = typeof window !== 'undefined' ? window.localStorage : null;
  const [draft, dispatch] = useReducer(realEstateOperationReducer, null, () => readStoredDraft(storage, ownerId) ?? initialDraft(initialAnswers(context)));
  const [run, setRun] = useState<RunState>({ kind: 'idle' });

  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => () => onRunChange(false), [onRunChange]);

  // Whoever follows the message to Patrimonio takes it along. After the effect above: at the unmount its cleanup has run.
  const awayMessage = run.kind === 'failed' ? run.awayMessage : null;
  useEffect(() => {
    if (awayMessage === null) return;
    return () => {
      if (!mountedRef.current) toast.error(awayMessage, { duration: FAILURE_TOAST_MS });
    };
  }, [awayMessage]);

  // The draft follows every change onto this browser, until «Conferma».
  useEffect(() => {
    if (run.kind !== 'idle') return;
    writeStoredDraft(storage, ownerId, draft);
  }, [storage, ownerId, draft, run.kind]);

  const { answers, screen } = draft;
  const accounts = useMemo(() => context.assets.filter((asset: Asset) => asset.type === 'cash' && asset.assetClass === 'cash'), [context.assets]);
  const propertyName = propertyNameOf(answers, context);
  const copy = screenCopy(screen, answers, figuresOf(answers, context).mortgageExcess);
  const position = screenPosition(draft, context);
  const block = describeScreenBlock(screen, answers, context);
  // The summary has no block of its own: it re-checks every screen of the run, so a restored draft or a house
  // moved in another tab cannot slip past a refusal (2026-11-12).
  const refusal = screen === 'riepilogo' ? firstScreenRefusal(screensFor(answers, context), answers, context) : null;
  const plan = useMemo(() => (screen === 'riepilogo' ? buildRealEstatePlan(answers, context) : null), [screen, answers, context]);
  // An event dated ahead: the summary says what waits for the day and what «Conferma» writes at once.
  const futureRun = plan ? describeFutureRun(plan, answers.eventDateIso, context.todayIso) : null;

  const names: PlanNames = {
    assetName: (id) => context.assets.find((asset) => asset.id === id)?.name ?? 'un conto',
    propertyName,
    costCenterName:
      answers.costCenter.mode === 'new' ? answers.costCenter.name.trim() || null : answers.costCenter.mode === 'existing' ? context.costCenters.find((center) => center.id === answers.costCenter.existingId)?.name ?? null : null,
  };

  const confirm = async () => {
    if (!plan) return;
    // Offline the writes wait without failing, and the draft below would already be gone.
    if (!navigator.onLine) {
      toast.error('Sei senza rete: nulla è stato scritto. Premi «Conferma» quando la rete torna.');
      return;
    }
    toast.dismiss(LEFT_TOAST_ID);
    const steps = plan.steps.map((step) => describePlanStep(step, names));
    // Running BEFORE the read below: a second click would start a second run.
    setRun({ kind: 'running', steps });
    onRunChange(true);
    // The list on screen can be old (a restored cache, a page left open), and a write on an asset that is gone fails.
    const hold = (message: string) => {
      toast.error(message);
      setRun({ kind: 'idle' });
      onRunChange(false);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const assets = await Promise.race([
      readAssetsFromServer(ownerId),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), RECHECK_TIMEOUT_MS);
      }),
    ]).catch(() => null);
    clearTimeout(timer);
    // Left while reading: nothing is written, the draft is still there, and whoever pressed «Conferma» is told.
    if (!mountedRef.current) {
      toast.error(LEFT_BEFORE_WRITING, { id: LEFT_TOAST_ID, duration: FAILURE_TOAST_MS });
      return;
    }
    if (assets === null) return hold('Non riesco a rileggere il patrimonio: nulla è stato scritto. Premi di nuovo «Conferma».');
    queryClient.setQueryData(queryKeys.assets.all(ownerId), assets);
    const current = { ...context, assets };
    const refused = firstScreenRefusal(screensFor(answers, current), answers, current);
    if (refused) return hold(`Nulla è stato scritto. ${refused}`);
    if (JSON.stringify(buildRealEstatePlan(answers, current).steps) !== JSON.stringify(plan.steps)) {
      return hold('Il patrimonio è cambiato: nulla è stato scritto. Rileggi il riepilogo e premi «Conferma».');
    }
    // Off this browser BEFORE the first write: the path left and opened again mid-run (another page, another account)
    // would offer «Conferma» over the steps already landed. A failure never gives it back: a step can have written a row
    // before failing, and count as not done.
    clearStoredDraft(storage, ownerId);
    const existing = plan.costCenterId && plan.costCenterId !== 'new' ? context.costCenters.find((center) => center.id === plan.costCenterId) ?? null : null;
    const result = await executeRealEstatePlan(ownerId, plan, context.categories, existing ? { id: existing.id, name: existing.name } : null);
    // Whatever landed, every reader of what the steps touch reads again.
    for (const key of [queryKeys.assets.all(ownerId), queryKeys.dashboard.overview(ownerId), queryKeys.expenses.all(ownerId), queryKeys.costCenters.all(ownerId)]) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
    if (result.failedAt === null) {
      const message = describeDone(answers, propertyName, result.total, context.todayIso);
      if (!mountedRef.current) toast.success(`Compravendita: ${message}`);
      setRun({ kind: 'done', message });
      return;
    }
    const stop = { done: result.done, total: result.total, failedStep: steps[result.failedAt], cause: describeWriteErrorCause(result.error) };
    const awayMessage = `Compravendita: ${describePartialFailure({ ...stop, isOnPage: false })}`;
    if (!mountedRef.current) toast.error(awayMessage, { duration: FAILURE_TOAST_MS });
    setRun({ kind: 'failed', message: describePartialFailure({ ...stop, isOnPage: true }), awayMessage, steps });
  };

  const restart = () => {
    clearStoredDraft(storage, ownerId);
    dispatch({ type: 'reset', draft: initialDraft(initialAnswers(context)) });
    setRun({ kind: 'idle' });
    onRunChange(false);
  };

  // A draft restored on a later screen: it cannot be drawn until the movements are in.
  if (screenNeedsExpenses(screen) && !context.expensesReady) {
    return <TileGridSkeleton cells={[{ span: 12, rows: 2 }]} />;
  }

  if (run.kind === 'done') {
    return (
      <PathDoneCard ariaLabel="Operazione registrata" headline={run.message} help="Ogni voce si modifica dalla sua pagina: la casa e i prestiti in Patrimonio, trasferimenti, spese e serie nel Cashflow.">
        <Button type="button" variant="outline" className={PATH_BUTTON_CLASS} onClick={restart}>
          Registra un altro evento
        </Button>
        <Button asChild variant="outline" className={PATH_BUTTON_CLASS}>
          <Link href="/dashboard/cashflow">Vai al Cashflow</Link>
        </Button>
        <Button asChild className={PATH_BUTTON_CLASS}>
          <Link href="/dashboard/assets">Vai a Patrimonio</Link>
        </Button>
      </PathDoneCard>
    );
  }

  const running = run.kind === 'running';
  const waitingForExpenses = nextWaitsForExpenses(screen, context);
  const listed = run.kind === 'idle' ? plan?.steps.map((step) => describePlanStep(step, names)) : run.steps;
  const statusText =
    run.kind === 'failed' ? run.message : block ?? refusal ?? (waitingForExpenses ? 'Sto leggendo i movimenti del conto: poi puoi andare avanti.' : null);
  const primary =
    screen === 'riepilogo'
      ? { label: running ? 'Registro…' : 'Conferma', onClick: () => void confirm(), disabled: running || run.kind === 'failed' || refusal !== null || !plan || plan.steps.length === 0 }
      : { label: waitingForExpenses ? 'Leggo i movimenti…' : 'Avanti', onClick: () => dispatch({ type: 'next', context }), disabled: block !== null || waitingForExpenses };

  return (
    <PathCard
      step={{ index: position.index, total: position.total, theme: copy.eyebrow }}
      question={copy.question}
      help={futureRun ? `${copy.help} ${futureRun}` : copy.help}
      back={{ onClick: () => dispatch({ type: 'back', context }), disabled: position.index === 0 || running }}
      restart={{ onConfirm: restart, disabled: running }}
      status={statusText ? { tone: run.kind === 'failed' ? 'failure' : 'warning', text: statusText } : null}
      primary={primary}
    >
      {screen === 'riepilogo' && listed ? (
        <ol className={cn('flex flex-col divide-y divide-border border border-border', COSTUME_FRAME_RADIUS_CLASS)} aria-label="Le scritture, in ordine">
          {listed.map((sentence, index) => (
            <li key={index} className="flex gap-3 px-4 py-3 text-[13px] leading-[1.5] text-foreground">
              <span className="w-5 shrink-0 font-mono text-muted-foreground">{index + 1}</span>
              <span>{sentence}</span>
            </li>
          ))}
        </ol>
      ) : (
        <ScreenBody screen={screen} answers={answers} dispatch={dispatch} context={context} accounts={accounts} familyMembers={familyMembers} propertyName={propertyName} />
      )}
    </PathCard>
  );
}

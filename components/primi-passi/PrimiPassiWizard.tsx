'use client';

/**
 * The first steps' path (2026-12-15, doc/guide/primi-passi.md): one `PathCard` per step, each opening the dialog
 * that already writes its answer — `AssetDialog`, `TransactionDialog`, `ExpenseDialog` — or saving the snapshot
 * with one press. The path writes nothing by itself and remembers nothing: which steps are done comes from the
 * overview payload, refreshed when a dialog closes, so a step moves only once its data exist.
 *
 * The screen is `chosen ?? passi.next`: a door pins its screen before opening, so the same screen reads «Fatto.»
 * with «Avanti» once the refreshed payload marks the step done; with nothing chosen the path stands on the first
 * step still open, or on the done card.
 */

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { useCreateSnapshot } from '@/lib/hooks/useSnapshots';
import { updateHallOfFame } from '@/lib/services/hallOfFameService';
import { getDefaultTargets } from '@/lib/services/assetAllocationService';
import { isLedgerAssetType } from '@/types/assetTransactions';
import { LOAN_ASSET_TYPE, type Asset, type AssetAllocationTarget } from '@/types/assets';
import type { PrimiPassi, PrimoPassoId, PrimoPassoState } from '@/lib/utils/primiPassi';
import {
  PRIMI_PASSI_DONE_HEADLINE,
  PRIMI_PASSI_DONE_HELP,
  PRIMI_PASSI_LATER,
  PRIMI_PASSI_LEDGER_WAIT,
  PRIMI_PASSI_SNAPSHOT_BLOCKED,
  PRIMI_PASSI_SNAPSHOT_FAILED,
  PRIMI_PASSI_SNAPSHOT_SAVING,
  PRIMI_PASSI_STARTING_TARGETS,
  PRIMI_PASSI_TITLE,
  PRIMO_PASSO_QUESTION,
  PRIMO_PASSO_THEME,
  describePrimoPassoDoor,
  describePrimoPassoHelp,
  usesStartingTargets,
} from '@/lib/utils/primiPassiNarrative';
import { lazyComponent } from '@/components/ui/lazy-component';
import { PATH_BUTTON_CLASS, PathCard, PathDoneCard, type PathCardProps } from '@/components/ui/path-card';
import { Button } from '@/components/ui/button';

// The three forms are chunks of their own, loaded when a door opens: none enters the route's first JavaScript
// (its ceiling in perf/budget.json holds it).
const AssetDialog = lazyComponent(() => import('@/components/assets/AssetDialog').then((module) => module.AssetDialog));
const TransactionDialog = lazyComponent(() => import('@/components/assets/TransactionDialog').then((module) => module.TransactionDialog));
const ExpenseDialog = lazyComponent(() => import('@/components/expenses/ExpenseDialog').then((module) => module.ExpenseDialog));

const ORDER: readonly PrimoPassoId[] = ['strumento', 'voce', 'snapshot'];

export interface PrimiPassiWizardProps {
  ownerId: string;
  passi: PrimiPassi;
  assets: Asset[];
  targets: AssetAllocationTarget | null;
  /** Read once by the page: the snapshot's help line says «stasera» or «domani sera» from it. */
  now: Date;
  /** The trade ledger's meta is being created: the instrument's door waits, or the create would skip the ledger. */
  ledgerSettling: boolean;
}

/**
 * «Mai comprato»: created empty, still at zero, not a loan — the most recent first. An instrument sold out, a
 * property whose purchase is dated ahead and a loan born at zero are never it.
 */
function findNeverBoughtAsset(assets: readonly Asset[]): Asset | null {
  const candidates = assets.filter((asset) => asset.createdEmpty === true && asset.quantity === 0 && asset.type !== LOAN_ASSET_TYPE);
  if (candidates.length === 0) return null;
  return [...candidates].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
}

export function PrimiPassiWizard({ ownerId, passi, assets, targets, now, ledgerSettling }: PrimiPassiWizardProps) {
  const queryClient = useQueryClient();
  const createSnapshotMutation = useCreateSnapshot(ownerId);
  const [chosen, setChosen] = useState<PrimoPassoId | null>(null);
  // `open` drives the animation, `mounted` the tree: unmounted in `onExitComplete`, as Patrimonio does.
  const [assetDialog, setAssetDialog] = useState<{ open: boolean; mounted: boolean; asset: Asset | null }>({ open: false, mounted: false, asset: null });
  const [tradeAsset, setTradeAsset] = useState<Asset | null>(null);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // The door every dialog hands the focus back to.
  const primaryRef = useRef<HTMLButtonElement | null>(null);

  const screen = chosen ?? passi.next;

  // Every dialog's close and the snapshot: the payload is read again and the steps follow it.
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all(ownerId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.expenses.categories(ownerId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.overview(ownerId) });
  };

  const saveSnapshot = async () => {
    setSaving(true);
    setFailed(false);
    try {
      await createSnapshotMutation.mutateAsync({});
      try {
        await updateHallOfFame(ownerId);
      } catch {
        /* non-critical, as on the Panoramica */
      }
      refresh();
      setChosen(null);
    } catch (error) {
      console.error('[PrimiPassi] Snapshot failed:', error);
      setFailed(true);
    }
    // After the try/catch rather than in a `finally`: keeps the component compilable by the React Compiler.
    setSaving(false);
  };

  const dialogs = (
    <>
      {assetDialog.mounted && (
        <AssetDialog
          fallback={null}
          open={assetDialog.open}
          asset={assetDialog.asset}
          onClose={() => {
            setAssetDialog((prev) => ({ ...prev, open: false }));
            refresh();
          }}
          onRegisterTrade={setTradeAsset}
          returnFocusTo={primaryRef}
          onExitComplete={() => setAssetDialog((prev) => (prev.open ? prev : { open: false, mounted: false, asset: null }))}
        />
      )}
      {tradeAsset && (
        <TransactionDialog
          fallback={null}
          open
          asset={tradeAsset}
          onClose={() => {
            setTradeAsset(null);
            refresh();
          }}
          returnFocusTo={primaryRef}
        />
      )}
      {expenseOpen && (
        <ExpenseDialog
          fallback={null}
          open
          onClose={() => {
            setExpenseOpen(false);
            refresh();
          }}
          returnFocusTo={primaryRef}
        />
      )}
    </>
  );

  if (screen === null) {
    const help = usesStartingTargets(targets, getDefaultTargets()) ? [PRIMI_PASSI_DONE_HELP, PRIMI_PASSI_STARTING_TARGETS] : [PRIMI_PASSI_DONE_HELP];
    return (
      <>
        <PathDoneCard ariaLabel={PRIMI_PASSI_TITLE} headline={PRIMI_PASSI_DONE_HEADLINE} help={help}>
          <Button asChild className={PATH_BUTTON_CLASS}>
            <Link href="/dashboard">Vai alla Panoramica</Link>
          </Button>
          <Button asChild variant="outline" className={PATH_BUTTON_CLASS}>
            <Link href="/dashboard/allocation">Apri Allocazione</Link>
          </Button>
        </PathDoneCard>
        {dialogs}
      </>
    );
  }

  const index = ORDER.indexOf(screen);
  const stored = passi.steps[index].state;
  const neverBought = screen === 'strumento' && stored === 'created-not-bought' ? findNeverBoughtAsset(assets) : null;
  // No such asset (the two reads disagree for a moment, or every instrument at zero was held once): creation.
  const state: PrimoPassoState = stored === 'created-not-bought' && !neverBought ? 'todo' : stored;
  const done = state === 'done';

  const goNext = () => setChosen(index < ORDER.length - 1 ? ORDER[index + 1] : null);

  const openDoor = () => {
    setChosen(screen);
    if (screen === 'strumento') {
      if (neverBought && isLedgerAssetType(neverBought.type)) setTradeAsset(neverBought);
      else setAssetDialog({ open: true, mounted: true, asset: neverBought });
    } else if (screen === 'voce') {
      setExpenseOpen(true);
    } else {
      void saveSnapshot();
    }
  };

  const status = resolveStatus(screen, state, { ledgerSettling, saving, failed });
  const doorDisabled = screen === 'strumento' ? ledgerSettling : screen === 'snapshot' ? state === 'after-instrument' || saving : false;
  const primary: PathCardProps['primary'] = done
    ? { label: 'Avanti', onClick: goNext, disabled: false, ref: primaryRef }
    : { label: describePrimoPassoDoor(screen, state), onClick: openDoor, disabled: doorDisabled, ref: primaryRef };

  return (
    <>
      <PathCard
        step={{ index, total: ORDER.length, theme: PRIMO_PASSO_THEME[screen] }}
        question={PRIMO_PASSO_QUESTION[screen]}
        help={describePrimoPassoHelp(screen, state, now, neverBought?.name ?? null)}
        back={{ onClick: () => setChosen(ORDER[index - 1]), disabled: index === 0 }}
        restart={{ onConfirm: () => setChosen(null), disabled: chosen === null }}
        status={status}
        primary={primary}
      >
        {!done && (
          <Button type="button" variant="ghost" className={`${PATH_BUTTON_CLASS} self-start text-muted-foreground`} onClick={goNext}>
            {PRIMI_PASSI_LATER}
          </Button>
        )}
      </PathCard>
      {dialogs}
    </>
  );
}

/** One status line at a time: the ledger's wait, the snapshot's block, its save and its failure. */
function resolveStatus(
  screen: PrimoPassoId,
  state: PrimoPassoState,
  { ledgerSettling, saving, failed }: { ledgerSettling: boolean; saving: boolean; failed: boolean },
): PathCardProps['status'] {
  if (state === 'done') return null;
  if (screen === 'strumento') return ledgerSettling ? { tone: 'warning', text: PRIMI_PASSI_LEDGER_WAIT } : null;
  if (screen !== 'snapshot') return null;
  if (state === 'after-instrument') return { tone: 'warning', text: PRIMI_PASSI_SNAPSHOT_BLOCKED };
  if (saving) return { tone: 'warning', text: PRIMI_PASSI_SNAPSHOT_SAVING };
  if (failed) return { tone: 'failure', text: PRIMI_PASSI_SNAPSHOT_FAILED };
  return null;
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useBudgetConfigQuery } from '@/lib/hooks/useBudgetConfigQuery';
import { queryKeys } from '@/lib/query/queryKeys';
import { saveBudgetConfig } from '@/lib/services/budgetService';
import { reconcileBudgetItems, validateBudgetAllocation, BudgetAllocationValidation } from '@/lib/utils/budgetUtils';
import { BudgetConfig, BudgetItem, DEFAULT_ALERT_THRESHOLDS } from '@/types/budget';
import { ExpenseCategory } from '@/types/expenses';

// Auto-save lifecycle:
//   idle     — nothing to persist
//   saving   — a debounced write is queued/in-flight
//   saved    — last write succeeded
//   invalid  — local edits exceed the overall budget; persistence is paused
//   error    — last write failed
export type BudgetSaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'error';

const AUTOSAVE_DELAY_MS = 800;

interface UseBudgetConfigArgs {
  userId: string;
  categories: ExpenseCategory[];
  // When true (demo mode), edits are not persisted.
  disabled?: boolean;
}

export interface UseBudgetConfigResult {
  loading: boolean;
  // The first read failed: nothing was seeded and nothing is ever saved (a save would erase the stored budgets).
  loadFailed: boolean;
  items: BudgetItem[];
  overallMonthlyAmount: number | undefined;
  alertsEnabled: boolean;
  alertThresholds: number[];
  // Read, never edited here; carried through every save.
  reviewedYear: number | undefined;
  validation: BudgetAllocationValidation;
  saveStatus: BudgetSaveStatus;
  upsertItem: (item: BudgetItem) => void;
  deleteItem: (id: string) => void;
  setOverall: (amount: number | undefined) => void;
  setAlertsEnabled: (enabled: boolean) => void;
  setAlertThresholds: (thresholds: number[]) => void;
}

/**
 * The Budget tab's form over the budget configuration, with debounced auto-save.
 *
 * The form OBSERVES `useBudgetConfigQuery` and is seeded during render from a read made after
 * its mount — never from a copy an earlier visit left in the cache, because every save replaces
 * the document whole. Budgets are opt-in: items are reconciled against the live categories
 * (drops orphans, refreshes names) but never auto-created. Every user edit schedules a single
 * debounced write; writes are paused while the allocation is invalid (category budgets exceed
 * the overall budget) so the UI can surface the error without persisting a bad state, and never
 * happen after a failed first read.
 */
export function useBudgetConfig({ userId, categories, disabled }: UseBudgetConfigArgs): UseBudgetConfigResult {
  const queryClient = useQueryClient();
  const query = useBudgetConfigQuery(userId);

  // The saved items as loaded; `items` below is this list reconciled against the live categories.
  const [savedItems, setSavedItems] = useState<BudgetItem[]>([]);
  const [overallMonthlyAmount, setOverallState] = useState<number | undefined>(undefined);
  const [alertsEnabled, setAlertsEnabledState] = useState(true);
  const [alertThresholds, setAlertThresholdsState] = useState<number[]>(DEFAULT_ALERT_THRESHOLDS);
  // Never edited here: read, and carried through every save (a full replace would erase it).
  const [reviewedYear, setReviewedYear] = useState<number | undefined>(undefined);

  // Every user edit bumps `editSeq`; a write records the sequence it persisted. The two together
  // replace the old dirty flag AND the status state: dirty = the latest edit is not the one
  // written, and the status is derived from them (nothing sets it inside an effect).
  const [editSeq, setEditSeq] = useState(0);
  const [lastWrite, setLastWrite] = useState<{ seq: number; status: 'saved' | 'error' } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isWritten = lastWrite?.seq === editSeq && lastWrite.status === 'saved';

  // The seed, settled during render (AGENTS.md § React Query: a form seeded from a document observes its hook).
  // Only a read made AFTER this mount counts: a copy left in the cache by an earlier visit never seeds a form
  // that replaces the document whole. A fresher read re-seeds only while no edit is waiting for its write.
  const stamp = query.isFetchedAfterMount && query.isSuccess ? query.dataUpdatedAt : 0;
  const [seed, setSeed] = useState<{ userId: string; stamp: number } | null>(null);
  const seededHere = seed !== null && seed.userId === userId;
  if (stamp !== 0 && (!seededHere || seed.stamp !== stamp)) {
    setSeed({ userId, stamp });
    if (!seededHere || editSeq === 0 || isWritten) {
      const config = query.data ?? null;
      // The raw saved items: the reconcile below runs once the categories are loaded, never here.
      setSavedItems(config ? config.items : []);
      setOverallState(config ? config.overallMonthlyAmount : undefined);
      setAlertsEnabledState(config?.alertsEnabled ?? true);
      setAlertThresholdsState(config?.alertThresholds ?? DEFAULT_ALERT_THRESHOLDS);
      setReviewedYear(config ? config.reviewedYear : undefined);
    }
  }
  const loading = !!userId && !seededHere && !query.isError;
  // The first read failed: nothing was seeded, so nothing may be saved (a save would replace the stored budgets
  // with an empty list). A failed RE-read after a seed changes nothing: the form keeps what it has.
  const loadFailed = !!userId && !seededHere && query.isError;

  // Reconcile against live categories once they are loaded: refresh denormalized names + kind
  // and drop genuine orphans. Gated on categories.length > 0 so an empty (still-loading)
  // categories list never wipes the saved budgets. Derived rather than written back, so it is
  // never an edit: orphan cleanup persists on the next real one, exactly as before. The saved
  // list is returned as is when nothing moved, so the auto-save below sees the same identity.
  const items = useMemo(() => {
    if (loading || categories.length === 0) return savedItems;
    const next = reconcileBudgetItems(categories, savedItems);
    return next.length === savedItems.length && next.every((it, i) => it === savedItems[i])
      ? savedItems
      : next;
  }, [categories, loading, savedItems]);

  const validation = useMemo(
    () => validateBudgetAllocation(items, overallMonthlyAmount),
    [items, overallMonthlyAmount]
  );

  const saveStatus: BudgetSaveStatus =
    loading || loadFailed || disabled || editSeq === 0
      ? 'idle'
      : lastWrite?.seq === editSeq
        ? lastWrite.status
        : validation.valid
          ? 'saving'
          : 'invalid';

  // Debounced auto-save, paused while the allocation is invalid. Keyed on `isWritten` and not on
  // `lastWrite`: a write landing while a newer edit is already queued must not restart its timer.
  useEffect(() => {
    if (loading || loadFailed || disabled || editSeq === 0 || isWritten || !validation.valid) return;
    const seqToWrite = editSeq;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      try {
        await saveBudgetConfig(userId, items, { overallMonthlyAmount, alertsEnabled, alertThresholds, reviewedYear });
        // The writer keeps its readers' key current without a second read.
        const written: BudgetConfig = { userId, items, overallMonthlyAmount, alertsEnabled, alertThresholds, reviewedYear, updatedAt: new Date() };
        queryClient.setQueryData(queryKeys.budgetConfig.byOwner(userId), written);
        setLastWrite({ seq: seqToWrite, status: 'saved' });
      } catch {
        setLastWrite({ seq: seqToWrite, status: 'error' });
        toast.error('Errore nel salvataggio del budget');
      }
    }, AUTOSAVE_DELAY_MS);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [
    items,
    overallMonthlyAmount,
    alertsEnabled,
    alertThresholds,
    reviewedYear,
    validation.valid,
    loading,
    loadFailed,
    disabled,
    userId,
    editSeq,
    isWritten,
    queryClient,
  ]);

  const markDirty = () => {
    setEditSeq((seq) => seq + 1);
  };

  return {
    loading,
    loadFailed,
    items,
    overallMonthlyAmount,
    alertsEnabled,
    alertThresholds,
    reviewedYear,
    validation,
    saveStatus,
    upsertItem: (item) => {
      markDirty();
      setSavedItems((prev) => {
        const idx = prev.findIndex((p) => p.id === item.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = item;
          return next;
        }
        return [...prev, item];
      });
    },
    deleteItem: (id) => {
      markDirty();
      setSavedItems((prev) => prev.filter((p) => p.id !== id));
    },
    setOverall: (amount) => {
      markDirty();
      setOverallState(amount);
    },
    setAlertsEnabled: (enabled) => {
      markDirty();
      setAlertsEnabledState(enabled);
    },
    setAlertThresholds: (thresholds) => {
      markDirty();
      setAlertThresholdsState(thresholds);
    },
  };
}

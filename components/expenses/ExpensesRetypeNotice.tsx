'use client';

/**
 * What re-typing a category's movements in block will move, said BEFORE the save (owner,
 * 2026-12-04): how many rows, how many euro on each account, what each loan goes back to owing.
 * The sentence is computed by the same plan the save commits (lib/utils/expenseRetype.ts), and the
 * save waits for it: a figure nobody has read yet cannot be accepted.
 *
 * Shared by the category's form (its type changes) and by the move of its movements to a category
 * of another type. The service is loaded when a type really changes, never with the dialogs.
 */

import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import type { RetypeSource } from '@/lib/services/expenseRetypeService';
import type { ExpenseType } from '@/types/expenses';

/** The service, loaded on demand. At module level: the React Compiler does not compile an `import()` in a component. */
export const loadExpensesRetype = () => import('@/lib/services/expenseRetypeService');

export interface RetypeNoticeState {
  /** The save must wait: the figures are being read, or could not be. */
  waiting: boolean;
  text: string | null;
  failed: boolean;
  retry: () => void;
}

/** `source` null = nothing to re-type, nothing read. */
export function useExpensesRetypeNotice(source: RetypeSource | null, newType: ExpenseType): RetypeNoticeState {
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ['expenses-retype', source?.userId, source?.categoryId, source?.subCategoryId, newType],
    queryFn: async () => {
      const { previewExpensesRetype } = await loadExpensesRetype();
      return previewExpensesRetype(source!, newType);
    },
    enabled: source !== null,
    // Balances move under it: never answered from a cache, not even the one of a minute ago.
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (source === null) return { waiting: false, text: null, failed: false, retry: () => {} };
  return {
    waiting: isFetching || data === undefined,
    text: isFetching ? null : (data ?? null),
    failed: isError && !isFetching,
    retry: () => void refetch(),
  };
}

export function ExpensesRetypeNotice({ notice, lead }: Readonly<{ notice: RetypeNoticeState; lead?: string }>) {
  return (
    <div role="status" className="rounded-lg border border-warning-border bg-warning p-3 text-sm text-warning-foreground">
      {lead && <p>{lead}</p>}
      {notice.failed ? (
        <p>
          Non riesco a leggere quanto si muove, e senza non si salva.{' '}
          <Button type="button" variant="link" className="h-auto p-0 text-warning-foreground underline" onClick={notice.retry}>
            Riprova
          </Button>
        </p>
      ) : (
        <p>{notice.text ?? 'Leggo quanti movimenti cambiano e quanto si muove sui conti…'}</p>
      )}
    </div>
  );
}

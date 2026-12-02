'use client';

import { Suspense, type Ref } from 'react';
import { Badge } from '@/components/ui/badge';
import { EXPENSE_BUDGET_EXCLUSION_CHIP } from '@/lib/utils/dialogNarrative';
import { cn } from '@/lib/utils';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { LAZY_CATEGORY_ICONS } from '@/components/expenses/IconPickerPopover';
import type { Expense } from '@/types/expenses';
import { EXPENSE_TYPE_DOT_CLASS as TYPE_DOT_CLASS } from '@/lib/constants/expenseTypeColors';

export interface CompactExpenseRowProps {
  expense: Expense;
  onSelect: (expense: Expense) => void;
  categoryIcon?: string;
  categoryColor?: string;
  /** The row is dated after today — listed, not yet happened. */
  scheduled?: boolean;
  /**
   * Whose row it is («Paolo», «Senza intestatario»), or null for a shared one — resolved by
   * the parent through `resolveOwnerLabel`, only with Divisione on.
   */
  ownerLabel?: string | null;
  /**
   * The row's button, for the one row the feed has to put the focus on — the row just saved on
   * a phone (`TransactionFeed.focusRowId`): the modal that saved it hands the focus back here.
   */
  buttonRef?: Ref<HTMLButtonElement>;
  /** The row a link landed on: it wears the focus ring, since a focus given by code after a click draws none. */
  marked?: boolean;
}

/**
 * Flat list row for mobile expense display (Trade Republic divide-y style).
 *
 * Tapping the row opens a detail bottom-sheet managed by the parent.
 *
 * A scheduled row (an instalment, a recurring occurrence dated ahead) takes an «In
 * calendario» chip and drops the sign colour on its amount: the sign tokens mean money
 * gained and money lost, and neither has happened yet. A row attributed to one person takes
 * that person's name as a chip; the shared default stays clean. `data-expense-id` names the
 * row for the feed's focus and for a spec; the row carried no id until 2026-10-12.
 */
export function CompactExpenseRow({
  expense,
  onSelect,
  categoryIcon,
  categoryColor,
  scheduled = false,
  ownerLabel = null,
  buttonRef,
  marked = false,
}: Readonly<CompactExpenseRowProps>) {
  const isIncome = expense.type === 'income';
  const isTransfer = expense.type === 'transfer';

  const subtitle = [expense.categoryName, expense.subCategoryName || null]
    .filter(Boolean)
    .join(' · ');

  const title = expense.notes?.trim() || expense.categoryName;

  // An income below zero is money paid (a bond's rateo, 2026-12-02): «−» and the loss colour.
  const paidIncome = isIncome && expense.amount < 0;
  const amountLabel = `${paidIncome ? '−' : isIncome ? '+' : ''}${cachedFormatCurrencyEUR(Math.abs(expense.amount))}`;

  return (
    <button
      ref={buttonRef}
      type="button"
      data-expense-id={expense.id}
      data-linked-row={marked ? 'true' : undefined}
      className={cn(
        'w-full flex items-center gap-3 text-left py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        marked && 'ring-2 ring-ring',
      )}
      onClick={() => onSelect(expense)}
      aria-label={`${title}, ${amountLabel}`}
    >
      {/* Category icon badge or type dot. The icon is a LOOKUP in the shared module-level
          map, never a call: a component obtained from a call during render is a new type
          every render to the React Compiler (`react-hooks/static-components`). */}
      {(() => {
        const CatIcon = categoryIcon ? LAZY_CATEGORY_ICONS[categoryIcon] : undefined;
        if (CatIcon) {
          return (
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: categoryColor ? `${categoryColor}20` : 'var(--muted)' }}
            >
              <Suspense fallback={<span className={cn('w-2 h-2 rounded-full', TYPE_DOT_CLASS[expense.type] ?? 'bg-muted-foreground')} />}>
                <CatIcon className="w-3.5 h-3.5" style={{ color: categoryColor || 'var(--muted-foreground)' }} aria-hidden="true" />
              </Suspense>
            </div>
          );
        }
        return (
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: categoryColor ? `${categoryColor}20` : 'var(--muted)' }}
          >
            <span className={cn('w-2 h-2 rounded-full flex-shrink-0', TYPE_DOT_CLASS[expense.type] ?? 'bg-muted-foreground')} />
          </div>
        );
      })()}

      {/* Title + badges + subtitle */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[14px] font-medium text-foreground truncate">{title}</span>
          {expense.isInstallment && expense.installmentNumber && expense.installmentTotal && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 flex-shrink-0 font-mono tabular-nums">
              {expense.installmentNumber}/{expense.installmentTotal}
            </Badge>
          )}
          {expense.isRecurring && !expense.isInstallment && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 flex-shrink-0">
              Ric.
            </Badge>
          )}
          {scheduled && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 flex-shrink-0 text-muted-foreground">
              In calendario
            </Badge>
          )}
          {ownerLabel && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 flex-shrink-0 text-muted-foreground">
              {ownerLabel}
            </Badge>
          )}
          {expense.excludeFromBudget && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 flex-shrink-0 text-muted-foreground">
              {EXPENSE_BUDGET_EXCLUSION_CHIP}
            </Badge>
          )}
        </div>
        <p className="text-[12px] text-muted-foreground truncate mt-0.5">{subtitle}</p>
      </div>

      {/* Amount — the sign tokens for income and spending, muted for a net-zero transfer
          and for anything that has not happened yet */}
      <span
        className={cn(
          'text-[14px] font-bold font-mono tabular-nums flex-shrink-0',
          scheduled || isTransfer
            ? 'text-muted-foreground'
            : isIncome && !paidIncome
              ? 'text-positive'
              : 'text-destructive',
        )}
      >
        {amountLabel}
      </span>
    </button>
  );
}

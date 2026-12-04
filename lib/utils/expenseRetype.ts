/**
 * Re-typing rows in BLOCK: a category whose type changes in Impostazioni, or whose movements move
 * to a category of another type. The rule is the expense form's, row by row (owner, 2026-12-04):
 * what a row had APPLIED to its account is given back and the new sign applied, what it had repaid
 * on a loan is given back and the link to the loan goes, a row still waiting for its date moves
 * nothing. Before, the batch changed `type` and the sign alone: the account kept the old sign and
 * the loan stayed lower by a repayment no row showed any more.
 *
 * One plan for both readers: the notice shown BEFORE the save and the write itself
 * (lib/services/expenseRetypeService.ts), so the figures announced are the figures moved.
 *
 * SDK-free: plain rows in, a plan out.
 */

import type { Expense, ExpenseType } from '@/types/expenses';
import { editBalanceEffects, netBalanceEffects, type BalanceEffect } from '@/lib/utils/cashSettlement';
import { needsSignFlip } from '@/lib/utils/expenseTypeTransition';
import { debtGivenBackBy } from '@/lib/utils/mortgageRepayment';
import { canTypeRecur } from '@/lib/utils/recurrenceDates';
import { formatCurrency } from '@/lib/utils/formatters';

export type RetypeRow = Pick<
  Expense,
  | 'id'
  | 'type'
  | 'amount'
  | 'date'
  | 'linkedCashAssetId'
  | 'transferCashAssetId'
  | 'debtAssetId'
  | 'debtPrincipalRepaid'
  | 'debtInterestPaid'
  | 'isDebtPayoff'
  | 'balancePending'
  | 'excludeFromBudget'
  | 'isRecurring'
  | 'recurringDay'
  | 'recurringFrequency'
>;

/** A field the new type does not carry: the service writes it as `deleteField()`. */
export const REMOVED = Symbol('removed');

export interface RetypePlan {
  /** The rows whose type really changes: one already on the new type is left alone. */
  changed: number;
  /** Per row id, the fields to write beside the category. */
  updates: Map<string, Record<string, unknown>>;
  /** Net euro per account, every row together. */
  accounts: BalanceEffect[];
  /** Principal given back to each loan. */
  loans: Map<string, number>;
}

/** The fields only a `debt` row carries. */
const DEBT_FIELDS = ['debtAssetId', 'isDebtPayoff', 'debtPrincipalRepaid', 'debtInterestPaid'] as const;

/**
 * What re-typing `rows` to `newType` does. The sign follows each ROW's type, never the category's:
 * a save that stopped halfway is repeated without flipping the rows it had already turned.
 * The caller has refused the transfer boundary (lib/utils/expenseTypeTransition.ts).
 */
export function planExpensesRetype(rows: RetypeRow[], newType: ExpenseType, now: Date): RetypePlan {
  const updates = new Map<string, Record<string, unknown>>();
  const effects: BalanceEffect[] = [];
  const unlinked: RetypeRow[] = [];

  for (const row of rows) {
    if (row.type === newType) continue;
    const amount = needsSignFlip(row.type, newType) ? -row.amount : row.amount;
    const update: Record<string, unknown> = { type: newType };
    if (amount !== row.amount) update.amount = amount;

    if (newType !== 'debt') {
      for (const field of DEBT_FIELDS) if (row[field] !== undefined) update[field] = REMOVED;
      unlinked.push(row);
    }
    // «Fuori dal budget» is a spending row's flag, and an income never recurs: the form drops both.
    if (newType === 'income' && row.excludeFromBudget !== undefined) update.excludeFromBudget = REMOVED;
    if (!canTypeRecur(newType) && row.isRecurring) {
      update.isRecurring = false;
      update.recurringDay = REMOVED;
      update.recurringFrequency = REMOVED;
    }

    const settlement = editBalanceEffects(
      row,
      { ...row, type: newType, amount, debtAssetId: newType === 'debt' ? row.debtAssetId : undefined },
      now,
    );
    effects.push(...settlement.effects);
    if (settlement.pending !== (row.balancePending === true)) update.balancePending = settlement.pending;
    updates.set(row.id, update);
  }

  return { changed: updates.size, updates, accounts: netBalanceEffects(effects), loans: debtGivenBackBy(unlinked) };
}

/** «Conto Prova +1.200,00 €»: one account and what it gains or loses. */
function signedEuro(value: number): string {
  return `${value > 0 ? '+' : '−'}${formatCurrency(Math.abs(value))}`;
}

const listed = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`);

/**
 * The notice before the save: how many rows change type, what each account gains or loses, what
 * each loan goes back to owing. An asset that no longer exists moves nothing and is not named.
 */
export function describeExpensesRetype(plan: Pick<RetypePlan, 'changed' | 'accounts' | 'loans'>, nameOf: (assetId: string) => string | undefined): string {
  if (plan.changed === 0) return 'Nessun movimento da cambiare: si aggiorna solo la categoria.';
  const rows = plan.changed === 1 ? '1 movimento cambia tipo' : `${plan.changed} movimenti cambiano tipo`;
  const accounts = plan.accounts.flatMap(({ assetId, delta }) => (nameOf(assetId) ? [`${nameOf(assetId)} ${signedEuro(delta)}`] : []));
  const loans = [...plan.loans].flatMap(([assetId, principal]) => (nameOf(assetId) ? [`${nameOf(assetId)} +${formatCurrency(principal)}`] : []));
  if (accounts.length === 0 && loans.length === 0) return `${rows}. Nessun conto e nessun debito si muove.`;
  const sentences = [`${rows}.`];
  if (accounts.length > 0) sentences.push(`Saldi che si muovono al salvataggio: ${listed(accounts)}.`);
  if (loans.length > 0) sentences.push(`Debito che torna da pagare, perché il collegamento al finanziamento si toglie: ${listed(loans)}.`);
  return sentences.join(' ');
}

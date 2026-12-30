/**
 * Debt Repayment Service — what to write for what lib/utils/mortgageRepayment.ts decides: a `debt` row linked
 * to a loan lowers its outstanding principal by the instalment's principal, on the row's date.
 *
 * The client half, for the rows that have ALREADY happened when they are saved, edited or deleted;
 * the rows still to come are settled on their day by the server (lib/server/cashSettlement.ts),
 * with the same pure plan. Every write belongs to its caller's transaction, which reads the loans first,
 * moves their debt and stamps each row with the principal it repaid (`debtPrincipalRepaid`), so the
 * stamp, the debt and the row can never disagree.
 *
 * Where the debt lives on the document (a loan's `quantity`, a legacy property's `outstandingDebt`)
 * is `debtBalanceField`'s knowledge, never spelled here.
 */

import { deleteField, type DocumentData } from 'firebase/firestore';
import {
  debtBalanceField,
  loanDebtOf,
  planDebtEdit,
  planDebtRepayments,
  splitInstalment,
  type DebtAssetFields,
  type DebtRow,
  type LoanDebt,
} from '@/lib/utils/mortgageRepayment';
import type { Expense } from '@/types/expenses';

const toCents = (value: number) => Math.round(value * 100) / 100;

function debtFieldsOf(data: DocumentData): DebtAssetFields {
  return data as DebtAssetFields;
}

/** The update that sets an asset's debt to `debt`, on the field its type keeps it in. */
function debtUpdate(asset: DebtAssetFields, debt: number): Record<string, unknown> {
  return { [debtBalanceField(asset)]: debt, updatedAt: new Date() };
}

/**
 * What new rows that have happened write for the debt, inside their caller's transaction
 * (lib/services/expenseCreateService.ts): each loan just read lowered by their principal, in date order, and the stamp
 * each row is born with.
 */
export function debtRepaymentWrites(
  rows: DebtRow[],
  assets: ReadonlyMap<string, DocumentData>
): { rowFields: ReadonlyMap<string, Record<string, unknown>>; assetUpdates: Array<{ assetId: string; update: Record<string, unknown> }> } {
  const loans = new Map<string, LoanDebt>([...assets].map(([id, data]) => [id, loanDebtOf(debtFieldsOf(data))]));
  const plan = planDebtRepayments(rows, loans);
  return {
    rowFields: new Map(rows.map((row) => [row.id, { debtPrincipalRepaid: plan.principals.get(row.id) ?? 0, debtInterestPaid: plan.interests.get(row.id) ?? 0 }])),
    assetUpdates: [...plan.debts].map(([assetId, debt]) => ({ assetId, update: debtUpdate(debtFieldsOf(assets.get(assetId)!), debt) })),
  };
}

/**
 * What a deletion writes for the debt, inside its caller's transaction (lib/services/expenseDeleteService.ts): to each
 * loan just read, the principal its rows had repaid (`debtGivenBackBy`).
 */
export function debtGiveBackWrites(givenBack: ReadonlyMap<string, number>, assets: ReadonlyMap<string, DocumentData>): Array<{ assetId: string; update: Record<string, unknown> }> {
  return [...givenBack].flatMap(([assetId, principal]) => {
    const data = assets.get(assetId);
    if (!data) return [];
    const fields = debtFieldsOf(data);
    return [{ assetId, update: debtUpdate(fields, toCents(loanDebtOf(fields).debt + principal)) }];
  });
}

/**
 * What an edit writes for the debt, inside its caller's transaction (lib/services/expenseEditService.ts), on a plan from
 * `planDebtEdit` and the loans just read: the principal the old row had repaid given back, and the edited row — when it
 * has happened and still repays a loan — split again on the debt as it now stands and stamped. An edit that touches
 * nothing the repayment depends on writes nothing.
 */
export function debtEditWrites(
  plan: ReturnType<typeof planDebtEdit>,
  before: Pick<Expense, 'debtPrincipalRepaid'>,
  after: Pick<Expense, 'amount' | 'debtAssetId' | 'isDebtPayoff'>,
  assets: ReadonlyMap<string, DocumentData>
): { rowFields: Record<string, unknown>; assetUpdates: Array<{ assetId: string; update: Record<string, unknown> }> } {
  if (plan.unchanged) return { rowFields: {}, assetUpdates: [] };
  const cleared = { debtPrincipalRepaid: deleteField(), debtInterestPaid: deleteField() };
  // Nothing to move; a stamp left on a row that no longer repays anything goes with it.
  if (!plan.giveBack && !plan.applyNow) return { rowFields: before.debtPrincipalRepaid === undefined ? {} : cleared, assetUpdates: [] };

  // The old repayment given back first, so the new one is split on the debt it really faces.
  const newDebts = new Map<string, number>();
  const given = plan.giveBack && assets.get(plan.giveBack.assetId);
  if (plan.giveBack && given) newDebts.set(plan.giveBack.assetId, toCents(loanDebtOf(debtFieldsOf(given)).debt + plan.giveBack.principal));
  let rowFields: Record<string, unknown> = cleared;
  const repaid = plan.applyNow && after.debtAssetId ? assets.get(after.debtAssetId) : undefined;
  if (after.debtAssetId && repaid) {
    const loan = loanDebtOf(debtFieldsOf(repaid));
    const debt = newDebts.get(after.debtAssetId) ?? loan.debt;
    const split = splitInstalment(after.amount, debt, loan.annualRatePct, after.isDebtPayoff === true);
    newDebts.set(after.debtAssetId, toCents(debt - split.principal));
    rowFields = { debtPrincipalRepaid: split.principal, debtInterestPaid: split.interest };
  }
  return { rowFields, assetUpdates: [...newDebts].map(([assetId, debt]) => ({ assetId, update: debtUpdate(debtFieldsOf(assets.get(assetId)!), debt) })) };
}

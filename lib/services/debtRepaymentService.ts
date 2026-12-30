/**
 * Debt Repayment Service — commits what lib/utils/mortgageRepayment.ts decides: a `debt` row linked
 * to a loan lowers its outstanding principal by the instalment's principal, on the row's date.
 *
 * The client half, for the rows that have ALREADY happened when they are saved, edited or deleted;
 * the rows still to come are settled on their day by the server (lib/server/cashSettlement.ts),
 * with the same pure plan. Every write is ONE transaction that reads the loans first, moves
 * their debt and stamps each row with the principal it repaid (`debtPrincipalRepaid`), so the
 * stamp and the debt can never disagree.
 *
 * Where the debt lives on the document (a loan's `quantity`, a legacy property's `outstandingDebt`)
 * is `debtBalanceField`'s knowledge, never spelled here.
 */

import { deleteField, doc, runTransaction, type DocumentData } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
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

const ASSETS_COLLECTION = 'assets';
const EXPENSES_COLLECTION = 'expenses';

const toCents = (value: number) => Math.round(value * 100) / 100;

function debtFieldsOf(data: DocumentData): DebtAssetFields {
  return data as DebtAssetFields;
}

/** The update that sets an asset's debt to `debt`, on the field its type keeps it in. */
function debtUpdate(asset: DebtAssetFields, debt: number): Record<string, unknown> {
  return { [debtBalanceField(asset)]: debt, updatedAt: new Date() };
}

/**
 * Apply the principal of rows that have happened (already written, linked to a loan) to their
 * loans' debt, in date order, and stamp each row with what it repaid. Returns true when
 * anything was written.
 */
export async function applyDebtRepayments(rows: DebtRow[]): Promise<boolean> {
  if (rows.length === 0) return false;
  const assetIds = [...new Set(rows.map((row) => row.debtAssetId!))];
  let userId: string | undefined;

  await runTransaction(db, async (tx) => {
    // ALL reads before ANY write (Firestore transactions).
    const snaps = await Promise.all(assetIds.map((id) => tx.get(doc(db, ASSETS_COLLECTION, id))));
    const debts = new Map<string, LoanDebt>();
    const assets = new Map<string, DebtAssetFields>();
    snaps.forEach((snap, index) => {
      if (!snap.exists()) return;
      const fields = debtFieldsOf(snap.data());
      assets.set(assetIds[index], fields);
      debts.set(assetIds[index], loanDebtOf(fields));
      userId ??= snap.data().userId as string;
    });
    const plan = planDebtRepayments(rows, debts);
    for (const [assetId, debt] of plan.debts) {
      tx.update(doc(db, ASSETS_COLLECTION, assetId), debtUpdate(assets.get(assetId)!, debt));
    }
    for (const row of rows) {
      tx.update(doc(db, EXPENSES_COLLECTION, row.id), {
        debtPrincipalRepaid: plan.principals.get(row.id) ?? 0,
        debtInterestPaid: plan.interests.get(row.id) ?? 0,
        updatedAt: new Date(),
      });
    }
  });

  if (userId) await invalidateDashboardOverviewSummary(userId, 'debt_repaid');
  return true;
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
): { rowFields: Record<string, unknown>; assetUpdates: Array<{ assetId: string; update: Record<string, unknown> }>; hasMoved: boolean } {
  if (plan.unchanged) return { rowFields: {}, assetUpdates: [], hasMoved: false };
  const cleared = { debtPrincipalRepaid: deleteField(), debtInterestPaid: deleteField() };
  // Nothing to move; a stamp left on a row that no longer repays anything goes with it.
  if (!plan.giveBack && !plan.applyNow) return { rowFields: before.debtPrincipalRepaid === undefined ? {} : cleared, assetUpdates: [], hasMoved: false };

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
  return { rowFields, assetUpdates: [...newDebts].map(([assetId, debt]) => ({ assetId, update: debtUpdate(debtFieldsOf(assets.get(assetId)!), debt) })), hasMoved: true };
}

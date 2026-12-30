/**
 * The pension contributions behind cashflow transfers, for the writes that undo or change a transfer from Cashflow.
 *
 * A transfer row names the fund as its destination, but does not know whether the fund's value ever took the sum: a
 * value that already held it, or typed by hand since («Aggiorna valore»), is the statement's, and nothing moves it
 * (owner, 2026-12-04). Previdenza followed the rule; the same row deleted from Cashflow took the sum off the fund
 * (2026-12-30).
 */
import { collection, doc, query, where, type DocumentData, type Transaction } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { docToPensionContribution, PENSION_CONTRIBUTIONS_COLLECTION } from '@/lib/services/pensionContributionReads';
import { readList } from '@/lib/services/readList';
import { chunkForInQuery } from '@/lib/services/expenseService';
import { toDate } from '@/lib/utils/dateHelpers';
import { isFundValueItsOwn } from '@/lib/utils/pensionContributions';
import type { Expense } from '@/types/expenses';
import type { PensionContribution } from '@/types/pension';

/** The contributions that wrote the given rows; no read when none of them is a transfer. */
export async function contributionsOfTransfers(ownerId: string, rows: ReadonlyArray<Pick<Expense, 'id' | 'type'>>): Promise<PensionContribution[]> {
  const ids = rows.filter((row) => row.type === 'transfer').map((row) => row.id);
  if (ids.length === 0) return [];
  const perChunk = await Promise.all(
    chunkForInQuery(ids).map(async (chunk) => {
      const contributions = query(collection(db, PENSION_CONTRIBUTIONS_COLLECTION), where('userId', '==', ownerId), where('linkedExpenseId', 'in', chunk));
      return (await readList(contributions, { readInParts: true })).docs.map((snapshot) => docToPensionContribution(snapshot.id, snapshot.data()));
    })
  );
  return perChunk.flat();
}

/** The contributions as the transaction holds them. */
export async function readContributionsIn(tx: Transaction, contributions: readonly PensionContribution[]): Promise<PensionContribution[]> {
  const snapshots = await Promise.all(contributions.map(({ id }) => tx.get(doc(db, PENSION_CONTRIBUTIONS_COLLECTION, id))));
  return snapshots.flatMap((snapshot) => (snapshot.exists() ? [docToPensionContribution(snapshot.id, snapshot.data())] : []));
}

/**
 * Whether the fund a contribution went into keeps its value whatever happens to its transfer, on the fund just read.
 *
 * The transfer says what it did to the fund when it was put off from Cashflow: it left it alone (`fundValueKept`), or it
 * gave the sum back and still owes it (`balancePending`), or it paid it on a later day than the recording (`settledAt`).
 */
export function keepsFundValue(
  contribution: PensionContribution,
  assets: ReadonlyMap<string, DocumentData>,
  transfer?: Pick<Expense, 'fundValueKept' | 'balancePending' | 'settledAt'>
): boolean {
  if (transfer?.fundValueKept || contribution.alreadyInValue) return true;
  if (transfer?.balancePending) return false;
  const typedAt = assets.get(contribution.assetId)?.lastPriceUpdate;
  const createdAt = transfer?.settledAt ? toDate(transfer.settledAt) : contribution.createdAt;
  return isFundValueItsOwn({ createdAt }, { lastPriceUpdate: typedAt ? toDate(typedAt) : null });
}

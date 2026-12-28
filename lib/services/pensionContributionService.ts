/**
 * PENSION CONTRIBUTION SERVICE (client SDK)
 *
 * Persistence + value/transfer effects for contributions to a fondo pensione, stored in the
 * dedicated `pensionContributions` collection — NEVER as an `Expense` of consumption:
 * a contribution must not enter the savings-rate / budget / Analisi metrics (invariant #1). Same
 * event-per-asset shape as `dividends`.
 *
 * Why the client SDK and not an Admin route (unlike the trade ledger): there is no multi-document
 * replay to serialise here. Every step that moves two balances is ONE Firestore transaction
 * (`reconcileTransferCreate`/`reconcileTransferDelete` for a voluntary contribution, `applyBalanceEffects`
 * for an edit); the records follow, and a failure gives the balances back (`compensate`). Firestore rules authorise owner + delegated members.
 *
 * VALUE EFFECT (invariant #2). Every contribution raises the fund's value by `amount` immediately:
 * the fund is a manually-valued asset whose euro value lives in `quantity` at price 1, exactly like a
 * cash balance. The natures differ only in where the money comes from:
 *   - TFR / employer never transit the user's account → the fund is credited standalone, no Expense.
 *   - VOLUNTARY is the user moving their own money → modelled as a `transfer` account → fund: an
 *     audit-trail transfer entry in the cashflow (net-zero, already excluded from spend/savings) plus
 *     `reconcileTransferCreate` (account −amount, fund +amount, atomic). The transfer's destination
 *     credit IS the fund's value increment, so the value is never double-counted.
 *
 * NOT a contribution: the periodic statement update (the absolute NAV overwrite that captures market
 * return). `updatePensionFundValue` below overwrites the value alone (Previdenza › «Aggiorna valore»);
 * the fund's form in Patrimonio does the same through `updateAsset`.
 *
 * EDITING (`updatePensionContribution`, 2026-12-04) gives back what the old contribution did and applies
 * the new one, netted in one transaction. A fund whose value was typed by hand after the contribution
 * was recorded keeps that value, on an edit and on a delete alike: it is the statement's. So does a
 * contribution the value already held (`alreadyInValue`): it never moved it.
 *
 * The read is `pensionContributionReads.ts` (2026-12-04): nearly every page reads the contributions, one
 * writes them, and this module belongs to Previdenza (`usePensionContributionMutations`).
 */

import { GONE_ACCOUNT_MESSAGE, goneAccountIds } from '@/lib/services/accountPresence';
import { userFacingError } from '@/lib/utils/userFacingError';
import { collection, deleteField, doc, addDoc, deleteDoc, updateDoc, writeBatch, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { removeUndefinedDeep as removeUndefinedFields } from '@/lib/utils/firestoreData';
import { getAssetById, updateCashAssetBalance } from '@/lib/services/assetService';
import {
  applyBalanceEffects,
  reconcileTransferCreate,
  reconcileTransferDelete,
} from '@/lib/services/cashBalanceReconciliation';
import { createExpense, deleteExpense } from '@/lib/services/expenseService';
import { ensureTransferCategory, getCategoryById } from '@/lib/services/expenseCategoryService';
import { PENSION_CONTRIBUTIONS_COLLECTION } from '@/lib/services/pensionContributionReads';
import { reverseBalanceEffects } from '@/lib/utils/cashSettlement';
import { contributionEditEffects, isValueTypedAfter } from '@/lib/utils/pensionContributions';
import {
  isDeductibleSource,
  type ContributionSource,
  type PensionContribution,
} from '@/types/pension';

/** The fund's own document: the statement overwrite writes `quantity` there (price 1). */
const ASSETS_COLLECTION = 'assets';
const EXPENSES_COLLECTION = 'expenses';

/** Fallback label for the transfer entry when the category document cannot be re-read. */
const DEFAULT_TRANSFER_CATEGORY_NAME = 'Trasferimenti';

/** Default note on the audit-trail transfer entry of a voluntary contribution. */
const DEFAULT_VOLUNTARY_TRANSFER_NOTE = 'Versamento volontario al fondo pensione';

/**
 * Every valid contribution nature — the runtime guard behind the compile-time union, since the input
 * can reach this service from an untyped form value. Listed explicitly (not derived from
 * `DEDUCTIBLE_PENSION_NATURES`) so a new NON-deductible nature cannot be silently rejected here.
 * It is part of the checklist comment on `PensionContributionNature` in types/pension.ts.
 */
const CONTRIBUTION_SOURCES: readonly ContributionSource[] = ['tfr', 'voluntary', 'employer'];

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export interface PensionContributionInput {
  /** The fondo pensione asset (AssetType `pensionFund`) this contribution flows into. */
  assetId: string;
  source: ContributionSource;
  /** Positive magnitude in EUR. */
  amount: number;
  date: Date;
  /** Tax year of competence; defaults to the calendar year of `date`. */
  taxYear?: number;
  notes?: string;
  /**
   * Origin cash account for a VOLUNTARY contribution — required only for that nature, the one that
   * actually leaves the user's account.
   */
  sourceCashAssetId?: string;
  /** The fund's value already holds it: recorded without touching the value (types/pension.ts). */
  alreadyInValue?: boolean;
}

/**
 * Validate the parts of the input that need no I/O. Throws on the first violation:
 * there is no server route in front of this service, so the service IS the boundary.
 *
 * The `taxYear` rule deserves a word. Deduction follows the cash principle — the ceiling is consumed
 * in the year the money is paid — so the tax year is normally the calendar year of `date`. The only
 * legitimate divergence is a payroll payment straddling the year end (a January instalment booked to
 * the closing year, or vice versa), hence the ±1 window rather than an arbitrary absolute range.
 */
function validatePensionContributionInput(input: PensionContributionInput): void {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('A pension contribution amount must be a positive number');
  }
  if (!CONTRIBUTION_SOURCES.includes(input.source)) {
    throw new Error(`Unknown pension contribution source: ${String(input.source)}`);
  }
  if (input.taxYear !== undefined) {
    const contributionYear = input.date.getFullYear();
    if (!Number.isInteger(input.taxYear) || Math.abs(input.taxYear - contributionYear) > 1) {
      throw new Error(
        `Tax year ${input.taxYear} is not plausible for a contribution dated ${contributionYear}`
      );
    }
  }
}

/**
 * Validate the origin account of a voluntary contribution: it must exist and be a cash asset.
 *
 * Why the extra read: the transfer debits the origin through `updateCashAssetBalance`, which writes
 * `quantity` directly. Pointed at a non-cash asset that would silently destroy a share count rather
 * than move a balance — a corruption no later screen could explain.
 */
async function assertVoluntarySourceIsCashAccount(sourceCashAssetId: string): Promise<void> {
  const sourceAsset = await getAssetById(sourceCashAssetId);
  if (!sourceAsset) {
    throw new Error(`Source cash account ${sourceCashAssetId} was not found`);
  }
  if (sourceAsset.assetClass !== 'cash' || sourceAsset.type !== 'cash') {
    throw new Error('A voluntary pension contribution must come from a cash account');
  }
}

/**
 * Validate the DESTINATION fund — the mirror of `assertVoluntarySourceIsCashAccount`, and it exists
 * for the same reason.
 *
 * Every nature credits the fund through `updateCashAssetBalance`, which adds the euro amount to
 * `quantity`. That is only the fund's value if the fund is priced at 1, the shape both `AssetDialog`
 * (the "Valore attuale" field writes `quantity`, `currentPrice` keeps its default of 1) and the
 * legacy tracked-as-an-etf documents have. Against a fund carrying a real unit price the addition
 * silently multiplies: a 200 € contribution onto `quantity 1 × price 29.800` produced a displayed
 * value of 5.989.800 € — observed during manual testing, with no error anywhere.
 *
 * Reachable without touching Firestore by hand: `AssetDialog` allows a type change, so a genuine ETF
 * (100 units at 45 €) converted into a `pensionFund` arrives here priced at 45.
 *
 * Write-side only. `deletePensionContribution` deliberately has no equivalent guard: blocking a
 * delete would trap the user in the broken state instead of letting them undo their way out of it
 * (same reasoning as "deleting a contribution must never be blocked by a failed reversal").
 */
async function assertFundValueLivesInQuantity(assetId: string): Promise<void> {
  const fund = await getAssetById(assetId);
  if (!fund) {
    throw new Error(`Il fondo pensione ${assetId} non è stato trovato`);
  }
  if (fund.type !== 'pensionFund') {
    throw new Error('Un versamento può essere registrato solo su un asset di tipo «Fondo Pensione»');
  }
  if (fund.currentPrice !== 1) {
    throw new Error(
      `Il fondo «${fund.name}» ha un prezzo unitario di ${fund.currentPrice} invece di 1, quindi il ` +
        'suo valore non è tutto nel campo «Valore attuale». Registrare un versamento ne ' +
        'moltiplicherebbe il valore: correggi il fondo in Patrimonio prima di continuare.'
    );
  }
}

/**
 * Write the contribution document. `deductible` is derived from `source` and persisted so per-year
 * deductible roll-ups never have to re-derive it; `sourceCashAssetId` is kept only for the nature
 * that has one, so the delete path can reverse the exact transfer.
 */
async function writePensionContribution(
  userId: string,
  input: PensionContributionInput,
  linkedExpenseId?: string
): Promise<string> {
  const payload = removeUndefinedFields({
    userId,
    assetId: input.assetId,
    source: input.source,
    amount: Math.abs(input.amount),
    date: Timestamp.fromDate(input.date),
    taxYear: input.taxYear ?? input.date.getFullYear(),
    deductible: isDeductibleSource(input.source),
    notes: input.notes,
    linkedExpenseId,
    sourceCashAssetId: input.source === 'voluntary' ? input.sourceCashAssetId : undefined,
    alreadyInValue: input.alreadyInValue ? true : undefined,
    createdAt: Timestamp.now(),
  });

  const docRef = await addDoc(collection(db, PENSION_CONTRIBUTIONS_COLLECTION), payload);
  // AFTER the record: the balance moves invalidated before it existed, and a summary rebuilt in
  // between would split the fund's growth without this contribution for the rest of the day.
  await invalidateDashboardOverviewSummary(userId, 'pension_contribution_recorded');
  return docRef.id;
}

/**
 * Create the audit-trail transfer entry for a voluntary contribution (account → fund).
 *
 * The category name is denormalised on every expense, so it is re-read from the category document
 * rather than assumed: a user who renamed their transfer category would otherwise see a row labelled
 * with a name that no longer exists.
 */
async function createVoluntaryTransferEntry(
  userId: string,
  input: PensionContributionInput
): Promise<string> {
  const transferCategoryId = await ensureTransferCategory(userId);
  const transferCategory = await getCategoryById(transferCategoryId);

  const result = await createExpense(
    userId,
    {
      type: 'transfer',
      categoryId: transferCategoryId,
      amount: Math.abs(input.amount),
      currency: 'EUR',
      date: input.date,
      notes: input.notes ?? DEFAULT_VOLUNTARY_TRANSFER_NOTE,
      linkedCashAssetId: input.sourceCashAssetId,
      transferCashAssetId: input.assetId,
    },
    transferCategory?.name ?? DEFAULT_TRANSFER_CATEGORY_NAME
  );

  // Neither `isRecurring` nor `isInstallment` is set, so this is always the single-expense branch.
  return Array.isArray(result) ? result[0] : result;
}

/**
 * Record a pension contribution and apply its value/transfer effect (see the module doc).
 *
 * Returns the new contribution's id. Preconditions: `amount > 0`; a voluntary contribution requires
 * a `sourceCashAssetId` pointing at a cash asset.
 *
 * Failure handling. The client SDK cannot span an Expense, two asset balances and the contribution
 * document in one transaction, so each path compensates for the step that can strand data:
 *   - voluntary: if the balance move fails, the just-created transfer entry is removed, otherwise the
 *     cashflow would show a transfer that never happened — and deleting it by hand later would move
 *     the balances a second time, in the wrong direction;
 *   - both: if the contribution document fails to write, the value effect is rolled back, so a retry
 *     cannot credit the fund twice.
 * Compensation is best-effort and never masks the original error.
 */
export async function recordPensionContribution(
  userId: string,
  input: PensionContributionInput
): Promise<string> {
  validatePensionContributionInput(input);
  const amount = Math.abs(input.amount);

  // Before any write: a fund whose value is not held in `quantity` at price 1 would be silently
  // multiplied by this contribution, not incremented.
  await assertFundValueLivesInQuantity(input.assetId);

  if (input.alreadyInValue && !input.sourceCashAssetId) {
    // The value already holds it: the record only, no balance moves.
    return writePensionContribution(userId, input);
  }

  // The fund's leg of the transfer: none when the value already holds the contribution.
  const creditedFundId = input.alreadyInValue ? undefined : input.assetId;

  if (input.source !== 'voluntary' || !input.sourceCashAssetId) {
    // TFR / employer, or a voluntary contribution withheld directly from payroll: the money never
    // transits the user's account — credit the fund standalone.
    await updateCashAssetBalance(input.assetId, amount);
    try {
      return await writePensionContribution(userId, input);
    } catch (error) {
      await compensate(() => updateCashAssetBalance(input.assetId, -amount), {
        step: 'fund credit rollback',
        assetId: input.assetId,
      });
      throw error;
    }
  }

  await assertVoluntarySourceIsCashAccount(input.sourceCashAssetId);

  const transferExpenseId = await createVoluntaryTransferEntry(userId, input);

  try {
    // Move the balances: account −amount, fund +amount (the fund credit IS the value increment).
    await reconcileTransferCreate({
      originId: input.sourceCashAssetId,
      destId: creditedFundId,
      amount,
    });
  } catch (error) {
    await compensate(() => deleteExpense(transferExpenseId), {
      step: 'transfer entry rollback',
      expenseId: transferExpenseId,
    });
    throw error;
  }

  try {
    return await writePensionContribution(userId, input, transferExpenseId);
  } catch (error) {
    await compensate(async () => {
      await reconcileTransferDelete({
        originId: input.sourceCashAssetId,
        destId: creditedFundId,
        amount,
      });
      await deleteExpense(transferExpenseId);
    }, { step: 'voluntary transfer rollback', expenseId: transferExpenseId });
    throw error;
  }
}

/**
 * Edit a recorded contribution in place: the balances move by the difference, the transfer entry of a
 * voluntary one follows (updated, created or removed), and `createdAt` — the month its value moved —
 * stays. Same guards as a new contribution.
 *
 * Order: the balances first (one transaction), then the record and its transfer entry in ONE batch; a
 * failed batch gives the balances back, so a retry never moves them twice.
 *
 * @throws When the input is not valid, or the linked transfer entry no longer exists
 */
export async function updatePensionContribution(before: PensionContribution, input: PensionContributionInput): Promise<void> {
  validatePensionContributionInput(input);
  const sourceCashAssetId = input.source === 'voluntary' ? input.sourceCashAssetId : undefined;
  // A deleted fund or account the record already named moves nothing and can be kept; a newly chosen one is refused.
  const gone = await goneAccountIds(before.userId, [before.assetId, input.assetId, before.sourceCashAssetId, sourceCashAssetId]);
  if (gone.has(input.assetId) && input.assetId !== before.assetId) throw userFacingError(GONE_ACCOUNT_MESSAGE);
  if (sourceCashAssetId && gone.has(sourceCashAssetId) && sourceCashAssetId !== before.sourceCashAssetId) throw userFacingError(GONE_ACCOUNT_MESSAGE);
  if (!gone.has(input.assetId)) await assertFundValueLivesInQuantity(input.assetId);
  if (sourceCashAssetId && !gone.has(sourceCashAssetId)) await assertVoluntarySourceIsCashAccount(sourceCashAssetId);

  const after = { ...input, sourceCashAssetId, amount: Math.abs(input.amount) };
  const typedFunds = await readFundsTypedAfter([before.assetId, after.assetId].filter((id) => !gone.has(id)), before.createdAt);
  const effects = contributionEditEffects(before, after, (fundId) => typedFunds.has(fundId)).filter((effect) => !gone.has(effect.assetId));

  const createdEntryId = sourceCashAssetId && !before.linkedExpenseId ? await createVoluntaryTransferEntry(before.userId, after) : undefined;
  const removeCreatedEntry = async () => {
    if (createdEntryId) await deleteExpense(createdEntryId);
  };

  try {
    await applyBalanceEffects(effects);
  } catch (error) {
    await compensate(removeCreatedEntry, { operation: 'updatePensionContribution', step: 'edit transfer entry rollback', expenseId: createdEntryId });
    throw error;
  }

  const batch = writeBatch(db);
  if (before.linkedExpenseId) {
    const entryRef = doc(db, EXPENSES_COLLECTION, before.linkedExpenseId);
    if (sourceCashAssetId) {
      batch.update(entryRef, {
        amount: after.amount,
        date: Timestamp.fromDate(after.date),
        notes: after.notes ?? DEFAULT_VOLUNTARY_TRANSFER_NOTE,
        linkedCashAssetId: sourceCashAssetId,
        transferCashAssetId: after.assetId,
        updatedAt: Timestamp.now(),
      });
    } else {
      batch.delete(entryRef);
    }
  }
  batch.update(doc(db, PENSION_CONTRIBUTIONS_COLLECTION, before.id), {
    assetId: after.assetId,
    source: after.source,
    amount: after.amount,
    date: Timestamp.fromDate(after.date),
    taxYear: after.taxYear ?? after.date.getFullYear(),
    deductible: isDeductibleSource(after.source),
    notes: after.notes ?? deleteField(),
    linkedExpenseId: (sourceCashAssetId ? (before.linkedExpenseId ?? createdEntryId) : undefined) ?? deleteField(),
    sourceCashAssetId: sourceCashAssetId ?? deleteField(),
    alreadyInValue: after.alreadyInValue ? true : deleteField(),
  });

  try {
    await batch.commit();
  } catch (error) {
    await compensate(async () => {
      await applyBalanceEffects(reverseBalanceEffects(effects));
      await removeCreatedEntry();
    }, { operation: 'updatePensionContribution', step: 'edit balance rollback', contributionId: before.id });
    throw error;
  }
  await invalidateDashboardOverviewSummary(before.userId, 'pension_contribution_updated');
}

/**
 * The funds, among the given ones, whose value was typed by hand after `recordedAt`. A fund that is
 * gone is not among them: its read is refused, and the balance helpers skip it anyway.
 */
async function readFundsTypedAfter(fundIds: string[], recordedAt: Date): Promise<Set<string>> {
  const typed = new Set<string>();
  for (const fundId of new Set(fundIds)) {
    const fund = await getAssetById(fundId).catch(() => null);
    if (isValueTypedAfter(fund, recordedAt)) typed.add(fundId);
  }
  return typed;
}

/**
 * Delete a pension contribution and REVERSE its value/transfer effect — the exact mirror of
 * `recordPensionContribution`, so the fund value and (for a voluntary contribution) the source
 * balance and its transfer entry return to where they were (invariant #5). Two contributions leave
 * the fund's value alone: one it already held, and one recorded before the value was typed by hand.
 *
 * The reversal is best-effort and must never block the record's removal: the fund or the transfer
 * entry may already have been deleted by hand, in which case there is nothing left to reverse and the
 * contribution should still be removable. A source or a fund deleted since is left out of the reversal
 * (the rules refuse its read, `accountPresence.ts`), and the document is deleted last, in every case.
 */
export async function deletePensionContribution(contribution: PensionContribution): Promise<void> {
  const amount = Math.abs(contribution.amount);
  const typedFunds = await readFundsTypedAfter([contribution.assetId], contribution.createdAt);
  const debitedFundId = contribution.alreadyInValue || typedFunds.has(contribution.assetId) ? undefined : contribution.assetId;

  // A source or a fund deleted since is left out: asking it would refuse the other leg too. Read BEFORE the
  // best-effort reversal: a read that fails must stop the delete, not be swallowed with it.
  const gone = contribution.source === 'voluntary' ? await goneAccountIds(contribution.userId, [contribution.sourceCashAssetId, debitedFundId]) : new Set<string>();
  const stillThere = (id: string | undefined) => (id && !gone.has(id) ? id : undefined);

  try {
    if (contribution.source === 'voluntary') {
      // Reverse the transfer: credit the account back, debit the fund. `reconcileTransferDelete`
      // handles a missing origin by moving only the fund leg, so a record written without a source
      // account still un-does the value effect.
      await reconcileTransferDelete({
        originId: stillThere(contribution.sourceCashAssetId),
        destId: stillThere(debitedFundId),
        amount,
      });
      if (contribution.linkedExpenseId) {
        await deleteExpense(contribution.linkedExpenseId);
      }
    } else if (debitedFundId) {
      // TFR / employer only credited the fund — debit it back.
      await updateCashAssetBalance(debitedFundId, -amount);
    }
  } catch (error) {
    console.warn('Pension contribution reversal failed; deleting the record anyway', {
      contributionId: contribution.id,
      operation: 'deletePensionContribution',
      error,
    });
  }

  await deleteDoc(doc(db, PENSION_CONTRIBUTIONS_COLLECTION, contribution.id));
  await invalidateDashboardOverviewSummary(contribution.userId, 'pension_contribution_deleted');
}

/**
 * Overwrite a fund's value from the statement — the «Aggiorna valore» action of Previdenza.
 *
 * NOT a contribution: no record, no transfer, no cash movement (doc/guide/previdenza.md § The
 * periodic statement (NAV overwrite) is NOT a contribution). The value lives in `quantity` at price 1, so the
 * same guard as a contribution refuses a fund whose value would not all be in that field, and
 * `lastPriceUpdate` is stamped so «Il fondo oggi» reads the update's date. The Panoramica's
 * summary is invalidated like any asset update; the caller invalidates the React Query caches.
 *
 * @throws When the asset is not a `pensionFund` priced at 1, or the value is not a finite number ≥ 0
 */
export async function updatePensionFundValue(assetId: string, value: number): Promise<void> {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('Il valore del fondo deve essere un numero maggiore o uguale a zero');
  }
  await assertFundValueLivesInQuantity(assetId);
  const fund = await getAssetById(assetId);
  const now = new Date();
  await updateDoc(doc(db, ASSETS_COLLECTION, assetId), { quantity: value, lastPriceUpdate: now, updatedAt: now });
  if (fund?.userId) await invalidateDashboardOverviewSummary(fund.userId, 'pension_value_updated');
}

/**
 * Run a compensating action for a step that already succeeded, swallowing its own failure.
 *
 * A compensation runs because something else has already gone wrong; letting it throw would replace
 * the original, meaningful error with a secondary one. It is logged instead, with enough context to
 * reconcile the leftovers by hand.
 */
async function compensate(
  action: () => Promise<void>,
  context: Record<string, unknown>
): Promise<void> {
  try {
    await action();
  } catch (compensationError) {
    console.error('Pension contribution compensation failed', {
      operation: 'recordPensionContribution',
      ...context,
      error: compensationError,
    });
  }
}

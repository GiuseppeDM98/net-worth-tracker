/**
 * The documents of new cashflow rows: one row, an instalment plan, a recurring series, each with its fee. How they are
 * written, with the balances they move, is their caller's (lib/services/expenseCreateService.ts).
 *
 * Apart from `expenseService.ts` (2026-12-30): every page that reads the expenses loads that one, only a form writes a row.
 */
import { collection, doc, Timestamp, type DocumentReference } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { hasDatedEffects, settlesLater, type SettlementRow } from '@/lib/utils/cashSettlement';
import { buildExpenseFeeFormData, type ExpenseFeeCategory } from '@/lib/utils/expenseFee';
import { removeUndefinedDeep as removeUndefinedFields } from '@/lib/utils/firestoreData';
import { buildRecurrenceDates, resolveRecurrenceFrequency } from '@/lib/utils/recurrenceDates';
import type { Expense, ExpenseFormData } from '@/types/expenses';

const EXPENSES_COLLECTION = 'expenses';

/**
 * The fee a new row (or every occurrence of a new series) carries (lib/utils/expenseFee.ts):
 * its amount, the category from Impostazioni and the note it is born with.
 */
export interface ExpenseFee {
  amount: number;
  category: ExpenseFeeCategory;
  notes: string;
}

/** A written row, as far as its accounts are concerned. */
type WrittenRow = SettlementRow & { date: Date; isDebtPayoff?: boolean };

interface WrittenRows {
  ids: string[];
  /**
   * The parent rows as the readers hand them out (`getExpensesByDateRange`), one per `ids`
   * position of a parent and in the same order — the fees are not here. For the caller that
   * wants to show the row it just saved before the refetch lands (Tracciamento's «+» on a phone,
   * since 2026-10-12).
   */
  parents: Expense[];
}

/** A document to write, and the row it holds as far as its accounts and its loan are concerned. */
export interface NewExpenseDoc {
  ref: DocumentReference;
  data: Record<string, unknown>;
  row: WrittenRow;
}

/** The document as a reader would return it: its fields, its id, and its date back as a `Date`. */
function writtenExpense(id: string, data: Record<string, unknown>, date: Date): Expense {
  return { ...(data as Omit<Expense, 'id' | 'date'>), id, date };
}

/** Each occurrence beside its fee, so that no pair is split between two writes. */
function besideTheirFees<T>(docs: T[], fees: T[]): T[] {
  return docs.flatMap((parent, index) => (fees[index] ? [parent, fees[index]] : [parent]));
}

/**
 * The fee row of ONE written occurrence (lib/utils/expenseFee.ts): the parent's date, currency
 * and account, the fee category's type, pointing at the parent — whose document carries the
 * fee's id (`transferFeeExpenseId`). Returns the document and the row for the balances.
 */
function buildFeeDoc(
  userId: string,
  parentRef: DocumentReference,
  parent: Pick<ExpenseFormData, 'date' | 'currency' | 'linkedCashAssetId'>,
  fee: ExpenseFee,
  settleNow: Date | undefined,
  now: Date
): NewExpenseDoc {
  const ref = doc(collection(db, EXPENSES_COLLECTION));
  const feeData = { ...buildExpenseFeeFormData(parent, fee.amount, fee.category, fee.notes), feeOfTransferId: parentRef.id };
  const { data, row } = buildSingleExpenseDoc(userId, feeData, fee.category.categoryName, fee.category.subCategoryName, settleNow, now);
  return { ref, data, row };
}

/**
 * The settlement fields of one row: with `settleNow` a row that moves an account and is dated
 * after today is written `balancePending: true`; without it nothing: a pension contribution's transfer moves its balances
 * the day it is recorded, whatever its date (lib/services/pensionContributionService.ts).
 */
function settlementFieldsOf(row: WrittenRow, settleNow: Date | undefined): { balancePending?: true } {
  if (!settleNow || !hasDatedEffects(row)) return {};
  return settlesLater(row.date, settleNow) ? { balancePending: true } : {};
}

/**
 * The document of ONE non-series row, and the row as far as its accounts are concerned (its
 * settlement fields included). Shared by the single-row create and by the transfer-with-fee
 * batch, which writes two such rows at once.
 */
export function buildSingleExpenseDoc(
  userId: string,
  expenseData: ExpenseFormData,
  categoryName: string,
  subCategoryName: string | undefined,
  settleNow: Date | undefined,
  now: Date
): { data: Record<string, unknown>; row: WrittenRow } {
  // Apply amount sign convention: expenses negative, income/transfers positive
  // This allows simple sum() for net cashflow without conditional logic
  let amount = Math.abs(expenseData.amount);
  if (expenseData.type !== 'income' && expenseData.type !== 'transfer') {
    amount = -amount;
  }

  const row: WrittenRow = {
    type: expenseData.type,
    amount,
    date: expenseData.date,
    linkedCashAssetId: expenseData.linkedCashAssetId,
    transferCashAssetId: expenseData.transferCashAssetId,
    debtAssetId: expenseData.type === 'debt' ? expenseData.debtAssetId : undefined,
  };
  // The payoff flag rides with the row the caller applies NOW (`debtRepaymentWrites` reads it):
  // without it a payoff saved today would be split like an instalment (seen in the browser, 2026-10-10).
  if (row.debtAssetId && expenseData.isDebtPayoff) row.isDebtPayoff = true;
  const settlement = settlementFieldsOf(row, settleNow);
  const data = removeUndefinedFields({
    userId,
    type: expenseData.type,
    categoryId: expenseData.categoryId,
    categoryName,
    subCategoryId: expenseData.subCategoryId,
    subCategoryName,
    amount,
    currency: expenseData.currency,
    date: Timestamp.fromDate(expenseData.date),
    notes: expenseData.notes,
    link: expenseData.link,
    isRecurring: false,
    linkedCashAssetId: expenseData.linkedCashAssetId,
    transferCashAssetId: expenseData.transferCashAssetId,
    debtAssetId: row.debtAssetId,
    // The payoff flag only means something on a row that repays a loan.
    isDebtPayoff: row.debtAssetId && expenseData.isDebtPayoff ? true : undefined,
    ...settlement,
    costCenterId: expenseData.costCenterId,
    costCenterName: expenseData.costCenterName,
    personalMemberId: expenseData.personalMemberId,
    // «Fuori dal budget» is stored only when set: absent means counted (types/expenses.ts).
    excludeFromBudget: expenseData.excludeFromBudget ? true : undefined,
    propertyAssetId: expenseData.propertyAssetId,
    transferFeeExpenseId: expenseData.transferFeeExpenseId,
    feeOfTransferId: expenseData.feeOfTransferId,
    createdAt: now,
    updatedAt: now,
  });
  return { data, row: { ...row, ...settlement } };
}

/**
 * Write the rows of any shape — one row, an instalment plan, a recurring series — and, with a
 * `fee`, the fee row of EACH of them (lib/utils/expenseFee.ts), every pair in the same write and
 * pointing at each other: a half-written pair would leave a fee nobody can reach from its parent,
 * or a parent naming a fee that does not exist. The fee rows come AFTER the parents in `ids`,
 * so a caller indexing the parents by position is unaffected.
 *
 * How the documents are written is the caller's (`commit`): with the balances they move
 * (lib/services/expenseCreateService.ts), which the pages that only read rows do not load.
 */
type CommitRows = (docs: NewExpenseDoc[]) => Promise<void>;

export async function writeExpenseRows(
  userId: string,
  expenseData: ExpenseFormData,
  categoryName: string,
  subCategoryName: string | undefined,
  settleNow: Date,
  fee: ExpenseFee | undefined,
  commit: CommitRows
): Promise<WrittenRows> {
  try {
    const now = new Date();

    // Priority 1: Check installment first (BNPL payments with varying amounts)
    // Installments have priority over recurring since they're more specific
    if (expenseData.isInstallment && expenseData.installmentCount && expenseData.installmentCount > 1) {
      return await createInstallmentExpenses(userId, expenseData, categoryName, subCategoryName, settleNow, fee, commit);
    }

    // Priority 2: Recurring expenses (a fixed amount repeating monthly or yearly)
    if (expenseData.isRecurring && expenseData.recurringCount && expenseData.recurringCount > 0) {
      return await createRecurringExpenses(userId, expenseData, categoryName, subCategoryName, settleNow, fee, commit);
    }

    // Priority 3: Create single expense (with its fee in the same write, when it has one)
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const docRef = doc(expensesRef);
    const feeDoc = fee ? buildFeeDoc(userId, docRef, expenseData, fee, settleNow, now) : null;
    const { data: cleanedData, row } = buildSingleExpenseDoc(
      userId,
      feeDoc ? { ...expenseData, transferFeeExpenseId: feeDoc.ref.id } : expenseData,
      categoryName,
      subCategoryName,
      settleNow,
      now
    );

    try {
      await commit([{ ref: docRef, data: cleanedData, row }, ...(feeDoc ? [feeDoc] : [])]);
    } finally {
      // Also when it fails: the answer may have been lost, not the row.
      await invalidateDashboardOverviewSummary(userId, 'expense_created');
    }

    return {
      ids: [docRef.id, ...(feeDoc ? [feeDoc.ref.id] : [])],
      parents: [writtenExpense(docRef.id, cleanedData, expenseData.date)],
    };
  } catch (error) {
    console.error('Error creating expense:', error);
    throw error;
  }
}

/**
 * Create a recurring expense series (fixed, variable or debt).
 *
 * The series is MATERIALISED: one real, future-dated document per occurrence, all sharing a
 * `recurringParentId` so they can be deleted together. Nothing downstream evaluates a rule —
 * Cashflow, Analisi, Budget and the assistant all read ordinary expense rows.
 *
 * The occurrence count is capped at `MAX_RECURRENCE_OCCURRENCES` (see recurrenceDates.ts) so the
 * form states a legible number; `commit` splits what Firestore would refuse whole, because with a fee
 * each occurrence is two documents.
 *
 * Every occurrence carries the linked account and moves it on its own date (lib/utils/cashSettlement.ts).
 *
 * @returns The ids of every created occurrence, in chronological order, then the fees' ids, and the rows written.
 */
async function createRecurringExpenses(
  userId: string,
  expenseData: ExpenseFormData,
  categoryName: string,
  subCategoryName: string | undefined,
  settleNow: Date,
  fee: ExpenseFee | undefined,
  commit: CommitRows
): Promise<WrittenRows> {
  try {
    const docs: NewExpenseDoc[] = [];
    const feeDocs: NewExpenseDoc[] = [];
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const createdIds: string[] = [];
    const parents: Expense[] = [];
    const now = new Date();

    // Create parent expense ID for reference
    const parentId = `recurring-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Sign convention: only spending types can recur (canTypeRecur), so the amount is always
    // negative here. Kept as an explicit statement rather than an implicit one — if the set of
    // recurring types ever widens to income or transfers, this line is the one that breaks.
    const amount = -Math.abs(expenseData.amount);

    const recurringFrequency = resolveRecurrenceFrequency(expenseData.recurringFrequency);
    const recurringDay = expenseData.recurringDay || expenseData.date.getDate();
    const dates = buildRecurrenceDates({
      start: expenseData.date,
      frequency: recurringFrequency,
      count: expenseData.recurringCount || 1,
      dayOfMonth: recurringDay,
    });

    dates.forEach((expenseDate) => {
      const docRef = doc(expensesRef);
      const linkedCashAssetId = expenseData.linkedCashAssetId;
      // Like the account, every occurrence carries the loan it repays, each on its own date.
      const debtAssetId = expenseData.debtAssetId;
      // Each occurrence's own fee, on its own date and account (lib/utils/expenseFee.ts).
      const feeDoc = fee ? buildFeeDoc(userId, docRef, { date: expenseDate, currency: expenseData.currency, linkedCashAssetId }, fee, settleNow, now) : null;
      const row: WrittenRow = { type: expenseData.type, amount, date: expenseDate, linkedCashAssetId, debtAssetId };
      const settlement = settlementFieldsOf(row, settleNow);
      const cleanedData = removeUndefinedFields({
        userId,
        type: expenseData.type,
        categoryId: expenseData.categoryId,
        categoryName,
        subCategoryId: expenseData.subCategoryId,
        subCategoryName,
        amount,
        currency: expenseData.currency,
        date: Timestamp.fromDate(expenseDate),
        notes: expenseData.notes,
        link: expenseData.link,
        isRecurring: true,
        recurringFrequency,
        recurringDay,
        recurringParentId: parentId,
        linkedCashAssetId,
        debtAssetId,
        ...settlement,
        costCenterId: expenseData.costCenterId,
        costCenterName: expenseData.costCenterName,
        // Every occurrence of a series belongs to the same person: ownership is a property
        // of the expense, like the account each occurrence settles on its own date.
        personalMemberId: expenseData.personalMemberId,
        // And so is «Fuori dal budget»: every occurrence is out, or none is.
        excludeFromBudget: expenseData.excludeFromBudget ? true : undefined,
        // And «Legata all'immobile»: the whole series belongs to the house.
        propertyAssetId: expenseData.propertyAssetId,
        transferFeeExpenseId: feeDoc?.ref.id,
        createdAt: now,
        updatedAt: now,
      });

      docs.push({ ref: docRef, data: cleanedData, row: { ...row, ...settlement } });
      if (feeDoc) feeDocs.push(feeDoc);
      createdIds.push(docRef.id);
      parents.push(writtenExpense(docRef.id, cleanedData, expenseDate));
    });

    try {
      await commit(besideTheirFees(docs, feeDocs));
    } finally {
      // Also when a later batch fails: a summary may have been rebuilt on the rows since taken back.
      await invalidateDashboardOverviewSummary(userId, 'expense_created');
    }

    return { ids: [...createdIds, ...feeDocs.map((feeDoc) => feeDoc.ref.id)], parents };
  } catch (error) {
    console.error('Error creating recurring expenses:', error);
    throw error;
  }
}

/**
 * Create installment expenses (for BNPL - Buy Now Pay Later payments)
 *
 * Supports two modes:
 * 1. Auto mode: Divides total amount evenly across installments
 *    - Rounds each installment down to 2 decimals
 *    - Last installment gets remainder to match exact total (prevents rounding errors)
 * 2. Manual mode: Uses user-provided amounts for each installment
 *
 * All installments are linked via a shared parentId for bulk operations.
 *
 * @param userId - User ID
 * @param expenseData - Form data with installment configuration
 * @param categoryName - Category name for display
 * @param subCategoryName - Optional subcategory name
 * Every instalment carries the linked account and moves it on its own date (lib/utils/cashSettlement.ts).
 *
 * @returns The created ids and the rows written
 */
async function createInstallmentExpenses(
  userId: string,
  expenseData: ExpenseFormData,
  categoryName: string,
  subCategoryName: string | undefined,
  settleNow: Date,
  fee: ExpenseFee | undefined,
  commit: CommitRows
): Promise<WrittenRows> {
  try {
    const docs: NewExpenseDoc[] = [];
    const feeDocs: NewExpenseDoc[] = [];
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const createdIds: string[] = [];
    const parents: Expense[] = [];
    const now = new Date();

    // Generate unique parent ID for linking all installments together
    // This allows bulk operations like "delete all installments in this series"
    const parentId = `installment-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    const installmentCount = expenseData.installmentCount!;
    const startDate = expenseData.installmentStartDate || expenseData.date;

    // Calculate amounts based on mode
    let installmentAmounts: number[];
    let totalAmount: number;

    if (expenseData.installmentMode === 'auto') {
      // Auto-calculation: divide total amount evenly across installments
      totalAmount = expenseData.installmentTotalAmount!;
      const perInstallment = totalAmount / installmentCount;
      const baseAmount = Math.floor(perInstallment * 100) / 100; // Round down to 2 decimals
      const remainder = totalAmount - (baseAmount * installmentCount);

      // All installments get base amount except last one
      // Last installment gets base + remainder to ensure total matches exactly
      // (e.g., €100 / 3 = €33.33 + €33.33 + €33.34)
      installmentAmounts = Array(installmentCount - 1).fill(baseAmount);
      installmentAmounts.push(baseAmount + remainder);
    } else {
      // Manual mode: use user-provided amounts (for irregular payment schedules)
      installmentAmounts = expenseData.installmentAmounts!;
      totalAmount = installmentAmounts.reduce((sum, amt) => sum + amt, 0);
    }

    // Ensure amounts are negative for expenses (positive for income)
    const isExpense = expenseData.type !== 'income';
    if (isExpense) {
      installmentAmounts = installmentAmounts.map(amt => -Math.abs(amt));
      totalAmount = -Math.abs(totalAmount);
    }

    // Create one expense document per installment
    for (let i = 0; i < installmentCount; i++) {
      const installmentDate = new Date(startDate);
      installmentDate.setMonth(installmentDate.getMonth() + i);

      const docRef = doc(expensesRef);
      const linkedCashAssetId = expenseData.linkedCashAssetId;
      const debtAssetId = expenseData.debtAssetId;
      const feeDoc = fee ? buildFeeDoc(userId, docRef, { date: installmentDate, currency: expenseData.currency, linkedCashAssetId }, fee, settleNow, now) : null;
      const row: WrittenRow = { type: expenseData.type, amount: installmentAmounts[i], date: installmentDate, linkedCashAssetId, debtAssetId };
      const settlement = settlementFieldsOf(row, settleNow);
      const cleanedData = removeUndefinedFields({
        userId,
        type: expenseData.type,
        categoryId: expenseData.categoryId,
        categoryName,
        subCategoryId: expenseData.subCategoryId,
        subCategoryName,
        amount: installmentAmounts[i],
        currency: expenseData.currency,
        date: Timestamp.fromDate(installmentDate),
        notes: expenseData.notes
          ? `${expenseData.notes} (Installment ${i + 1}/${installmentCount})`
          : `Installment ${i + 1}/${installmentCount}`,
        link: expenseData.link,

        // Installment-specific fields
        isInstallment: true,
        installmentParentId: parentId,
        installmentNumber: i + 1,
        installmentTotal: installmentCount,
        installmentTotalAmount: totalAmount,

        linkedCashAssetId,
        debtAssetId,
        ...settlement,
        costCenterId: expenseData.costCenterId,
        costCenterName: expenseData.costCenterName,
        // Every occurrence of a series belongs to the same person: ownership is a property
        // of the expense, like the account each occurrence settles on its own date.
        personalMemberId: expenseData.personalMemberId,
        // And so is «Fuori dal budget»: every instalment is out, or none is.
        excludeFromBudget: expenseData.excludeFromBudget ? true : undefined,
        // And «Legata all'immobile»: the whole series belongs to the house.
        propertyAssetId: expenseData.propertyAssetId,
        transferFeeExpenseId: feeDoc?.ref.id,

        createdAt: now,
        updatedAt: now,
      });

      docs.push({ ref: docRef, data: cleanedData, row: { ...row, ...settlement } });
      if (feeDoc) feeDocs.push(feeDoc);
      createdIds.push(docRef.id);
      parents.push(writtenExpense(docRef.id, cleanedData, installmentDate));
    }

    try {
      await commit(besideTheirFees(docs, feeDocs));
    } finally {
      // Also when a later batch fails: a summary may have been rebuilt on the rows since taken back.
      await invalidateDashboardOverviewSummary(userId, 'expense_created');
    }

    console.log(`Created ${installmentCount} installment expenses with parent ID: ${parentId}`);
    return { ids: [...createdIds, ...feeDocs.map((feeDoc) => feeDoc.ref.id)], parents };
  } catch (error) {
    console.error('Error creating installment expenses:', error);
    throw error;
  }
}

import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import type { Asset, AssetAllocationSettings, MonthlySnapshot } from '@/types/assets';
import type { Expense } from '@/types/expenses';
import { toDate } from '@/lib/utils/dateHelpers';

/** What the page summaries read of an owner, with the Admin SDK: each collection once, in the domain shape. */

export async function getAssetsForUser(userId: string): Promise<Asset[]> {
  const snapshot = await adminDb.collection('assets').where('userId', '==', userId).get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();

    return {
      id: doc.id,
      ...data,
      lastPriceUpdate: toDate(data.lastPriceUpdate),
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  }) as Asset[];
}

export async function getSnapshotsForUser(userId: string): Promise<MonthlySnapshot[]> {
  const snapshot = await adminDb
    .collection('monthly-snapshots')
    .where('userId', '==', userId)
    .orderBy('year', 'asc')
    .orderBy('month', 'asc')
    .get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();

    return {
      ...data,
      createdAt: toDate(data.createdAt),
    };
  }) as MonthlySnapshot[];
}

export async function getSettingsForUser(userId: string): Promise<AssetAllocationSettings | null> {
  const settingsDoc = await adminDb.collection('assetAllocationTargets').doc(userId).get();

  if (!settingsDoc.exists) {
    return null;
  }

  const data = settingsDoc.data();

  if (!data) {
    return null;
  }

  return {
    userAge: data.userAge,
    riskFreeRate: data.riskFreeRate,
    riskFreeMode: data.riskFreeMode,
    withdrawalRate: data.withdrawalRate,
    plannedAnnualExpenses: data.plannedAnnualExpenses,
    coastFireRetirementAge: data.coastFireRetirementAge,
    includePrimaryResidenceInFIRE: data.includePrimaryResidenceInFIRE,
    respectPensionLockInFire: data.respectPensionLockInFire,
    pensionInpsRetirementAge: data.pensionInpsRetirementAge,
    pensionRitaLongUnemployment: data.pensionRitaLongUnemployment,
    dividendIncomeCategoryId: data.dividendIncomeCategoryId,
    dividendIncomeSubCategoryId: data.dividendIncomeSubCategoryId,
    fireProjectionScenarios: data.fireProjectionScenarios,
    monteCarloScenarios: data.monteCarloScenarios,
    goalBasedInvestingEnabled: data.goalBasedInvestingEnabled,
    goalDrivenAllocationEnabled: data.goalDrivenAllocationEnabled,
    defaultDebitCashAssetId: data.defaultDebitCashAssetId,
    defaultCreditCashAssetId: data.defaultCreditCashAssetId,
    stampDutyEnabled: data.stampDutyEnabled,
    stampDutyRate: data.stampDutyRate,
    pensionReturnStartMonth: data.pensionReturnStartMonth,
    checkingAccountSubCategory: data.checkingAccountSubCategory,
    cashflowHistoryStartYear: data.cashflowHistoryStartYear,
    laborIncomeCategoryIds: data.laborIncomeCategoryIds ?? [],
    familyMembers: data.familyMembers ?? [],
    expenseSplitEnabled: data.expenseSplitEnabled,
    assistantResponseStyle: data.assistantResponseStyle,
    assistantMacroContextEnabled: data.assistantMacroContextEnabled,
    assistantMemoryEnabled: data.assistantMemoryEnabled,
    targets: data.targets,
  } as AssetAllocationSettings;
}

function toExpenses(snapshot: FirebaseFirestore.QuerySnapshot): Expense[] {
  return snapshot.docs.map((doc) => {
    const data = doc.data();

    return {
      id: doc.id,
      ...data,
      date: toDate(data.date),
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  }) as Expense[];
}

/** Every expense of the owner, newest first — the whole collection, for a summary that splits every year. */
export async function getAllExpensesForUser(userId: string): Promise<Expense[]> {
  return toExpenses(await adminDb.collection('expenses').where('userId', '==', userId).orderBy('date', 'desc').get());
}

/** The expenses dated between two instants, both included, newest first. */
export async function getExpensesBetween(userId: string, start: Date, end: Date): Promise<Expense[]> {
  return toExpenses(
    await adminDb
      .collection('expenses')
      .where('userId', '==', userId)
      .where('date', '>=', Timestamp.fromDate(start))
      .where('date', '<=', Timestamp.fromDate(end))
      .orderBy('date', 'desc')
      .get()
  );
}

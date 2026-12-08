import { doc, getDoc, setDoc, deleteField } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { Asset, AssetClass, AssetAllocationTarget, AssetAllocationSettings, IdealAllocationSettings, AllocationResult, AllocationData, SpecificAssetAllocation } from '@/types/assets';
import { calculateAssetValue, calculateTotalValue } from './assetService';
import { expandAssetExposure } from '@/lib/utils/assetExposureUtils';
import { calculateFormulaEquityPercentage } from '@/lib/utils/equityBondsAutoTargets';
import { partitionByAllocationRole, ASSET_CLASS_SEQUENCE, NO_SUBCATEGORY_LABEL } from '@/lib/utils/allocationUtils';
import { DEFAULT_SUB_CATEGORIES } from '@/lib/constants/defaultSubCategories';
import { matchesSpecificAsset } from '@/lib/utils/instrumentCodes';

const ALLOCATION_TARGETS_COLLECTION = 'assetAllocationTargets';

// WARNING: every settings field the overview payload reads (dashboardOverviewService.ts →
// buildLiveOverviewPayload) belongs here — a summary stays fresh for the whole Italian day, so a
// field missing from this list leaves the Panoramica on the old value for hours.
// `pensionReturnStartMonth` is cleared by sending the key with no value, so it counts by presence.
function settingsAffectDashboardOverview(settings: AssetAllocationSettings): boolean {
  return (
    settings.stampDutyEnabled !== undefined ||
    settings.stampDutyRate !== undefined ||
    settings.checkingAccountSubCategory !== undefined ||
    settings.goalBasedInvestingEnabled !== undefined ||
    'pensionReturnStartMonth' in settings
  );
}

function serializeCoastFirePensions(
  pensions: AssetAllocationSettings['coastFirePensions']
) {
  if (!pensions) return pensions;

  return pensions.map((pension) => ({
    id: pension.id,
    label: pension.label,
    grossMonthlyAmount: pension.grossMonthlyAmount,
    monthsPerYear: pension.monthsPerYear,
    ...(pension.startDate ? { startDate: pension.startDate } : {}),
    ...(pension.startAge !== undefined ? { startAge: pension.startAge } : {}),
  }));
}

function serializeFamilyMembers(
  members: AssetAllocationSettings['familyMembers']
) {
  if (!members) return members;

  return members.map((member) => ({
    id: member.id,
    name: member.name,
    ...(member.grossAnnualIncome !== undefined ? { grossAnnualIncome: member.grossAnnualIncome } : {}),
    ...(member.isFirstEmploymentPost2007 !== undefined
      ? { isFirstEmploymentPost2007: member.isFirstEmploymentPost2007 }
      : {}),
    ...(member.firstEmploymentYear !== undefined ? { firstEmploymentYear: member.firstEmploymentYear } : {}),
  }));
}

/**
 * Whitelisting serializer for `idealAllocation`: Firestore rejects `undefined` inside an array
 * element, and `instrumentLimits[].minPct/maxPct` are optional, so each entry is rebuilt with a
 * conditional spread rather than copied as-is (same pattern as `serializeFamilyMembers` above).
 */
function serializeIdealAllocation(
  settings: IdealAllocationSettings | undefined
): IdealAllocationSettings | undefined {
  if (!settings) return settings;

  return {
    enabled: settings.enabled,
    classPriority: settings.classPriority,
    leveragePriority: settings.leveragePriority,
    factorObjectives: settings.factorObjectives.map((objective) => ({
      assetClass: objective.assetClass,
      priority: objective.priority,
    })),
    instrumentLimits: settings.instrumentLimits.map((limit) => ({
      assetId: limit.assetId,
      ...(limit.minPct !== undefined ? { minPct: limit.minPct } : {}),
      ...(limit.maxPct !== undefined ? { maxPct: limit.maxPct } : {}),
    })),
    groupLimits: settings.groupLimits.map((group) => ({
      id: group.id,
      label: group.label,
      assetIds: group.assetIds,
      maxPct: group.maxPct,
      priority: group.priority,
    })),
  };
}

/** Firestore refuses `undefined` inside an array element: a default without a subcategory omits the key. */
function serializeRealEstateCostCategories(list: NonNullable<AssetAllocationSettings['realEstateCostCategories']>) {
  return list.map((entry) => ({
    kind: entry.kind,
    categoryId: entry.categoryId,
    ...(entry.subCategoryId ? { subCategoryId: entry.subCategoryId } : {}),
  }));
}

/**
 * Get allocation settings for a user
 *
 * Includes: targets, userAge, riskFreeRate, withdrawalRate, plannedAnnualExpenses,
 * coastFireRetirementAge, coastFirePensions, coastFireTaxBrackets,
 * includePrimaryResidenceInFIRE, dividendIncomeCategoryId, dividendIncomeSubCategoryId,
 * transferFeeCategoryId, transferFeeSubCategoryId
 *
 * WARNING (checklist comment): the mapping below is an EXPLICIT FIELD WHITELIST, not a spread of
 * `data`. A new field on `AssetAllocationSettings` that is not added here is written to Firestore
 * by `setSettings` and then silently dropped on read — the UI shows it saved until the next reload,
 * when it reverts. Adding a setting means touching, in lock-step: the type in `types/assets.ts`,
 * this mapping, and the state/load/save/dirty-snapshot wiring in `app/dashboard/settings/page.tsx`.
 */
export async function getSettings(
  userId: string
): Promise<AssetAllocationSettings | null> {
  try {
    const targetRef = doc(db, ALLOCATION_TARGETS_COLLECTION, userId);
    const targetDoc = await getDoc(targetRef);

    if (!targetDoc.exists()) {
      return null;
    }

    const data = targetDoc.data();

    // Support both old format (only targets) and new format (with userAge, riskFreeRate, withdrawalRate, and plannedAnnualExpenses)
    return {
      userAge: data.userAge,
      riskFreeRate: data.riskFreeRate,
      riskFreeMode: data.riskFreeMode,
      withdrawalRate: data.withdrawalRate,
      plannedAnnualExpenses: data.plannedAnnualExpenses,
      coastFireRetirementAge: data.coastFireRetirementAge,
      coastFireCustomExpenses: data.coastFireCustomExpenses,
      coastFirePensions: data.coastFirePensions,
      coastFireTaxBrackets: data.coastFireTaxBrackets,
      includePrimaryResidenceInFIRE: data.includePrimaryResidenceInFIRE,
      respectPensionLockInFire: data.respectPensionLockInFire,
      pensionInpsRetirementAge: data.pensionInpsRetirementAge,
      pensionRitaLongUnemployment: data.pensionRitaLongUnemployment,
      dividendIncomeCategoryId: data.dividendIncomeCategoryId,
      dividendIncomeSubCategoryId: data.dividendIncomeSubCategoryId,
      dividendCashAssetId: data.dividendCashAssetId,
      transferFeeCategoryId: data.transferFeeCategoryId,
      transferFeeSubCategoryId: data.transferFeeSubCategoryId,
      realEstateCostCategories: data.realEstateCostCategories,
      fireProjectionScenarios: data.fireProjectionScenarios,
      monteCarloScenarios: data.monteCarloScenarios,
      goalBasedInvestingEnabled: data.goalBasedInvestingEnabled,
      goalDrivenAllocationEnabled: data.goalDrivenAllocationEnabled,
      autoCalculateEquityBonds: data.autoCalculateEquityBonds,
      defaultDebitCashAssetId: data.defaultDebitCashAssetId,
      defaultCreditCashAssetId: data.defaultCreditCashAssetId,
      investmentCashAssetId: data.investmentCashAssetId,
      stampDutyEnabled: data.stampDutyEnabled,
      stampDutyRate: data.stampDutyRate,
      checkingAccountSubCategory: data.checkingAccountSubCategory,
      cashflowHistoryStartYear: data.cashflowHistoryStartYear,
      laborIncomeCategoryIds: data.laborIncomeCategoryIds ?? [],
      assistantResponseStyle: data.assistantResponseStyle,
      assistantMacroContextEnabled: data.assistantMacroContextEnabled,
      assistantMemoryEnabled: data.assistantMemoryEnabled,
      costCentersEnabled: data.costCentersEnabled,
      expenseSplitEnabled: data.expenseSplitEnabled,
      spendingRolesEnabled: data.spendingRolesEnabled,
      monthlyEmailEnabled: data.monthlyEmailEnabled,
      yearlyEmailEnabled: data.yearlyEmailEnabled,
      spendingReviewEmailEnabled: data.spendingReviewEmailEnabled,
      monthlyEmailRecipients: data.monthlyEmailRecipients,
      familyMembers: data.familyMembers,
      performanceIncludesPensionFunds: data.performanceIncludesPensionFunds,
      performanceIncludesExcludedAssets: data.performanceIncludesExcludedAssets,
      performanceExcludesCash: data.performanceExcludesCash,
      pensionReturnStartMonth: data.pensionReturnStartMonth,
      idealAllocation: data.idealAllocation,
      targets: data.targets as AssetAllocationTarget,
    };
  } catch (error) {
    console.error('Error getting allocation settings:', error);
    throw new Error('Failed to fetch allocation settings');
  }
}

/**
 * Get allocation targets for a user (legacy function for backward compatibility)
 */
export async function getTargets(
  userId: string
): Promise<AssetAllocationTarget | null> {
  const settings = await getSettings(userId);
  return settings ? settings.targets : null;
}

/**
 * Set allocation settings for a user (includes targets, age, and risk-free rate)
 *
 * IMPORTANT: Uses Firestore merge mode to preserve fields not included in this update.
 * This prevents data loss when different parts of the app update different settings fields.
 */
export async function setSettings(
  userId: string,
  settings: AssetAllocationSettings
): Promise<void> {
  try {
    const targetRef = doc(db, ALLOCATION_TARGETS_COLLECTION, userId);

    // CRITICAL: If targets is being updated, we need to REPLACE it completely (not merge)
    // to ensure deleted subcategories are removed from Firestore.
    // Firestore merge: true does recursive merge, keeping old nested keys.
    if (settings.targets !== undefined) {
      // Get existing document to preserve other fields
      const existingDoc = await getDoc(targetRef);
      const existingData = existingDoc.exists() ? existingDoc.data() : {};

      // Build complete document with all fields
      const docData: Record<string, unknown> = {
        ...existingData, // Keep all existing fields
        userId,
        targets: settings.targets, // COMPLETELY REPLACE targets (not merge)
        updatedAt: new Date(),
      };

      // Override with new values for defined fields.
      // Età and risk-free rate are USER-CLEARABLE (an emptied input sends undefined), so they
      // take the `'x' in settings` guard: with `!== undefined` the spread of existingData above
      // kept the old value and the cleared field came back on the next load.
      if ('userAge' in settings) {
        if (settings.userAge !== undefined) {
          docData.userAge = settings.userAge;
        } else {
          delete docData.userAge;
        }
      }
      if ('riskFreeRate' in settings) {
        if (settings.riskFreeRate !== undefined) {
          docData.riskFreeRate = settings.riskFreeRate;
        } else {
          delete docData.riskFreeRate;
        }
      }
      if (settings.riskFreeMode !== undefined) {
        docData.riskFreeMode = settings.riskFreeMode;
      }
      if (settings.withdrawalRate !== undefined) {
        docData.withdrawalRate = settings.withdrawalRate;
      }
      if (settings.plannedAnnualExpenses !== undefined) {
        docData.plannedAnnualExpenses = settings.plannedAnnualExpenses;
      }
      if (settings.coastFireRetirementAge !== undefined) {
        docData.coastFireRetirementAge = settings.coastFireRetirementAge;
      }
      // When the key is present but undefined, remove the field from docData so setDoc drops it.
      // deleteField() is not allowed with setDoc() without merge:true; omitting the key achieves the same result.
      if ('coastFireCustomExpenses' in settings) {
        if (settings.coastFireCustomExpenses !== undefined) {
          docData.coastFireCustomExpenses = settings.coastFireCustomExpenses;
        } else {
          delete docData.coastFireCustomExpenses;
        }
      }
      if (settings.coastFirePensions !== undefined) {
        docData.coastFirePensions = serializeCoastFirePensions(settings.coastFirePensions);
      }
      if (settings.coastFireTaxBrackets !== undefined) {
        docData.coastFireTaxBrackets = settings.coastFireTaxBrackets;
      }
      if (settings.includePrimaryResidenceInFIRE !== undefined) {
        docData.includePrimaryResidenceInFIRE = settings.includePrimaryResidenceInFIRE;
      }
      // Also user-clearable, from the «Cancella» buttons of Impostazioni → Dividendi.
      if ('dividendIncomeCategoryId' in settings) {
        if (settings.dividendIncomeCategoryId !== undefined) {
          docData.dividendIncomeCategoryId = settings.dividendIncomeCategoryId;
        } else {
          delete docData.dividendIncomeCategoryId;
        }
      }
      if ('dividendIncomeSubCategoryId' in settings) {
        if (settings.dividendIncomeSubCategoryId !== undefined) {
          docData.dividendIncomeSubCategoryId = settings.dividendIncomeSubCategoryId;
        } else {
          delete docData.dividendIncomeSubCategoryId;
        }
      }
      if ('dividendCashAssetId' in settings) {
        if (settings.dividendCashAssetId !== undefined) {
          docData.dividendCashAssetId = settings.dividendCashAssetId;
        } else {
          delete docData.dividendCashAssetId;
        }
      }
      // User-clearable from Impostazioni → Spese (the transfer fee's category).
      if ('transferFeeCategoryId' in settings) {
        if (settings.transferFeeCategoryId !== undefined) {
          docData.transferFeeCategoryId = settings.transferFeeCategoryId;
        } else {
          delete docData.transferFeeCategoryId;
        }
      }
      if ('transferFeeSubCategoryId' in settings) {
        if (settings.transferFeeSubCategoryId !== undefined) {
          docData.transferFeeSubCategoryId = settings.transferFeeSubCategoryId;
        } else {
          delete docData.transferFeeSubCategoryId;
        }
      }
      // User-clearable from Impostazioni → Spese (the property operation's default categories).
      if ('realEstateCostCategories' in settings) {
        if (settings.realEstateCostCategories !== undefined) {
          docData.realEstateCostCategories = serializeRealEstateCostCategories(settings.realEstateCostCategories);
        } else {
          delete docData.realEstateCostCategories;
        }
      }
      if (settings.fireProjectionScenarios !== undefined) {
        docData.fireProjectionScenarios = settings.fireProjectionScenarios;
      }
      if (settings.monteCarloScenarios !== undefined) {
        docData.monteCarloScenarios = settings.monteCarloScenarios;
      }
      if (settings.goalBasedInvestingEnabled !== undefined) {
        docData.goalBasedInvestingEnabled = settings.goalBasedInvestingEnabled;
      }
      if (settings.goalDrivenAllocationEnabled !== undefined) {
        docData.goalDrivenAllocationEnabled = settings.goalDrivenAllocationEnabled;
      }
      if (settings.autoCalculateEquityBonds !== undefined) {
        docData.autoCalculateEquityBonds = settings.autoCalculateEquityBonds;
      }
      if (settings.respectPensionLockInFire !== undefined) {
        docData.respectPensionLockInFire = settings.respectPensionLockInFire;
      }
      // RITA rule inputs: written only by FireCalculatorTab with a complete form, not
      // clearable — same reasoning as includePrimaryResidenceInFIRE, so the !== undefined guard
      // is safe in both branches.
      if (settings.pensionInpsRetirementAge !== undefined) {
        docData.pensionInpsRetirementAge = settings.pensionInpsRetirementAge;
      }
      if (settings.pensionRitaLongUnemployment !== undefined) {
        docData.pensionRitaLongUnemployment = settings.pensionRitaLongUnemployment;
      }
      // Default cash accounts are user-clearable: a present-but-undefined value means
      // "Nessun default". setDoc here runs WITHOUT merge, so deleting the key from docData
      // (built from existingData) drops the stored value. The `in` check distinguishes
      // "clear this field" from "field not part of this update".
      if ('defaultDebitCashAssetId' in settings) {
        if (settings.defaultDebitCashAssetId !== undefined) {
          docData.defaultDebitCashAssetId = settings.defaultDebitCashAssetId;
        } else {
          delete docData.defaultDebitCashAssetId;
        }
      }
      if ('defaultCreditCashAssetId' in settings) {
        if (settings.defaultCreditCashAssetId !== undefined) {
          docData.defaultCreditCashAssetId = settings.defaultCreditCashAssetId;
        } else {
          delete docData.defaultCreditCashAssetId;
        }
      }
      if ('investmentCashAssetId' in settings) {
        if (settings.investmentCashAssetId !== undefined) {
          docData.investmentCashAssetId = settings.investmentCashAssetId;
        } else {
          delete docData.investmentCashAssetId;
        }
      }
      if (settings.stampDutyEnabled !== undefined) {
        docData.stampDutyEnabled = settings.stampDutyEnabled;
      }
      if (settings.stampDutyRate !== undefined) {
        docData.stampDutyRate = settings.stampDutyRate;
      }
      if (settings.checkingAccountSubCategory !== undefined) {
        docData.checkingAccountSubCategory = settings.checkingAccountSubCategory;
      }
      if (settings.cashflowHistoryStartYear !== undefined) {
        docData.cashflowHistoryStartYear = settings.cashflowHistoryStartYear;
      }
      if (settings.laborIncomeCategoryIds !== undefined) {
        docData.laborIncomeCategoryIds = settings.laborIncomeCategoryIds;
      }
      if (settings.assistantResponseStyle !== undefined) {
        docData.assistantResponseStyle = settings.assistantResponseStyle;
      }
      if (settings.assistantMacroContextEnabled !== undefined) {
        docData.assistantMacroContextEnabled = settings.assistantMacroContextEnabled;
      }
      if (settings.assistantMemoryEnabled !== undefined) {
        docData.assistantMemoryEnabled = settings.assistantMemoryEnabled;
      }
      if (settings.costCentersEnabled !== undefined) {
        docData.costCentersEnabled = settings.costCentersEnabled;
      }
      if (settings.expenseSplitEnabled !== undefined) {
        docData.expenseSplitEnabled = settings.expenseSplitEnabled;
      }
      if (settings.spendingRolesEnabled !== undefined) {
        docData.spendingRolesEnabled = settings.spendingRolesEnabled;
      }
      if (settings.monthlyEmailEnabled !== undefined) {
        docData.monthlyEmailEnabled = settings.monthlyEmailEnabled;
      }
      if (settings.yearlyEmailEnabled !== undefined) {
        docData.yearlyEmailEnabled = settings.yearlyEmailEnabled;
      }
      if (settings.spendingReviewEmailEnabled !== undefined) {
        docData.spendingReviewEmailEnabled = settings.spendingReviewEmailEnabled;
      }
      if (settings.monthlyEmailRecipients !== undefined) {
        docData.monthlyEmailRecipients = settings.monthlyEmailRecipients;
      }
      if (settings.familyMembers !== undefined) {
        docData.familyMembers = serializeFamilyMembers(settings.familyMembers);
      }
      if (settings.performanceIncludesPensionFunds !== undefined) {
        docData.performanceIncludesPensionFunds = settings.performanceIncludesPensionFunds;
      }
      if (settings.performanceIncludesExcludedAssets !== undefined) {
        docData.performanceIncludesExcludedAssets = settings.performanceIncludesExcludedAssets;
      }
      if (settings.performanceExcludesCash !== undefined) {
        docData.performanceExcludesCash = settings.performanceExcludesCash;
      }
      // Clearable (empty month input = "parti dal primo versamento"). Same shape as the default
      // cash accounts above: this branch writes WITHOUT merge, so dropping the key removes it.
      if ('pensionReturnStartMonth' in settings) {
        if (settings.pensionReturnStartMonth !== undefined) {
          docData.pensionReturnStartMonth = settings.pensionReturnStartMonth;
        } else {
          delete docData.pensionReturnStartMonth;
        }
      }
      // The model portfolio's criteria: this branch writes WITHOUT merge, so a caller that omits the
      // key must not have it silently dropped from the rebuilt document.
      if ('idealAllocation' in settings) {
        if (settings.idealAllocation !== undefined) {
          docData.idealAllocation = serializeIdealAllocation(settings.idealAllocation);
        } else {
          delete docData.idealAllocation;
        }
      }

      // Use setDoc WITHOUT merge to completely replace targets
      await setDoc(targetRef, docData);
    } else {
      // No targets update, use normal merge behavior
      const docData: Record<string, unknown> = {
        userId,
        updatedAt: new Date(),
      };

      // Età and risk-free rate are user-clearable (an emptied input sends undefined):
      // with merge: true, omitting the key would leave the stale value in place.
      if ('userAge' in settings) {
        docData.userAge =
          settings.userAge !== undefined ? settings.userAge : deleteField();
      }
      if ('riskFreeRate' in settings) {
        docData.riskFreeRate =
          settings.riskFreeRate !== undefined ? settings.riskFreeRate : deleteField();
      }
      if (settings.riskFreeMode !== undefined) {
        docData.riskFreeMode = settings.riskFreeMode;
      }
      if (settings.withdrawalRate !== undefined) {
        docData.withdrawalRate = settings.withdrawalRate;
      }
      if (settings.plannedAnnualExpenses !== undefined) {
        docData.plannedAnnualExpenses = settings.plannedAnnualExpenses;
      }
      if (settings.coastFireRetirementAge !== undefined) {
        docData.coastFireRetirementAge = settings.coastFireRetirementAge;
      }
      // When the key is present but undefined, remove the field from docData so setDoc drops it.
      // deleteField() is not allowed with setDoc() without merge:true; omitting the key achieves the same result.
      if ('coastFireCustomExpenses' in settings) {
        if (settings.coastFireCustomExpenses !== undefined) {
          docData.coastFireCustomExpenses = settings.coastFireCustomExpenses;
        } else {
          delete docData.coastFireCustomExpenses;
        }
      }
      if (settings.coastFirePensions !== undefined) {
        docData.coastFirePensions = serializeCoastFirePensions(settings.coastFirePensions);
      }
      if (settings.coastFireTaxBrackets !== undefined) {
        docData.coastFireTaxBrackets = settings.coastFireTaxBrackets;
      }
      if (settings.includePrimaryResidenceInFIRE !== undefined) {
        docData.includePrimaryResidenceInFIRE = settings.includePrimaryResidenceInFIRE;
      }
      // Also user-clearable, from the «Cancella» buttons of Impostazioni → Dividendi.
      if ('dividendIncomeCategoryId' in settings) {
        docData.dividendIncomeCategoryId =
          settings.dividendIncomeCategoryId !== undefined ? settings.dividendIncomeCategoryId : deleteField();
      }
      if ('dividendIncomeSubCategoryId' in settings) {
        docData.dividendIncomeSubCategoryId =
          settings.dividendIncomeSubCategoryId !== undefined ? settings.dividendIncomeSubCategoryId : deleteField();
      }
      if ('dividendCashAssetId' in settings) {
        docData.dividendCashAssetId =
          settings.dividendCashAssetId !== undefined ? settings.dividendCashAssetId : deleteField();
      }
      // User-clearable from Impostazioni → Spese (the transfer fee's category).
      if ('transferFeeCategoryId' in settings) {
        docData.transferFeeCategoryId =
          settings.transferFeeCategoryId !== undefined ? settings.transferFeeCategoryId : deleteField();
      }
      if ('transferFeeSubCategoryId' in settings) {
        docData.transferFeeSubCategoryId =
          settings.transferFeeSubCategoryId !== undefined ? settings.transferFeeSubCategoryId : deleteField();
      }
      // A list, so `merge: true` replaces it whole (a map would keep a removed key).
      if ('realEstateCostCategories' in settings) {
        docData.realEstateCostCategories =
          settings.realEstateCostCategories !== undefined ? serializeRealEstateCostCategories(settings.realEstateCostCategories) : deleteField();
      }
      if (settings.fireProjectionScenarios !== undefined) {
        docData.fireProjectionScenarios = settings.fireProjectionScenarios;
      }
      if (settings.monteCarloScenarios !== undefined) {
        docData.monteCarloScenarios = settings.monteCarloScenarios;
      }
      if (settings.goalBasedInvestingEnabled !== undefined) {
        docData.goalBasedInvestingEnabled = settings.goalBasedInvestingEnabled;
      }
      if (settings.goalDrivenAllocationEnabled !== undefined) {
        docData.goalDrivenAllocationEnabled = settings.goalDrivenAllocationEnabled;
      }
      if (settings.autoCalculateEquityBonds !== undefined) {
        docData.autoCalculateEquityBonds = settings.autoCalculateEquityBonds;
      }
      if (settings.respectPensionLockInFire !== undefined) {
        docData.respectPensionLockInFire = settings.respectPensionLockInFire;
      }
      // RITA rule inputs: written only by FireCalculatorTab with a complete form, not
      // clearable — same reasoning as includePrimaryResidenceInFIRE, so the !== undefined guard
      // is safe in both branches.
      if (settings.pensionInpsRetirementAge !== undefined) {
        docData.pensionInpsRetirementAge = settings.pensionInpsRetirementAge;
      }
      if (settings.pensionRitaLongUnemployment !== undefined) {
        docData.pensionRitaLongUnemployment = settings.pensionRitaLongUnemployment;
      }
      // Default cash accounts are user-clearable. This branch writes with merge: true,
      // so omitting the key would leave the old value untouched — use deleteField() to
      // remove it when the user selects "Nessun default" (present-but-undefined).
      if ('defaultDebitCashAssetId' in settings) {
        docData.defaultDebitCashAssetId =
          settings.defaultDebitCashAssetId !== undefined
            ? settings.defaultDebitCashAssetId
            : deleteField();
      }
      if ('defaultCreditCashAssetId' in settings) {
        docData.defaultCreditCashAssetId =
          settings.defaultCreditCashAssetId !== undefined
            ? settings.defaultCreditCashAssetId
            : deleteField();
      }
      if ('investmentCashAssetId' in settings) {
        docData.investmentCashAssetId =
          settings.investmentCashAssetId !== undefined
            ? settings.investmentCashAssetId
            : deleteField();
      }
      if (settings.stampDutyEnabled !== undefined) {
        docData.stampDutyEnabled = settings.stampDutyEnabled;
      }
      if (settings.stampDutyRate !== undefined) {
        docData.stampDutyRate = settings.stampDutyRate;
      }
      if (settings.checkingAccountSubCategory !== undefined) {
        docData.checkingAccountSubCategory = settings.checkingAccountSubCategory;
      }
      if (settings.cashflowHistoryStartYear !== undefined) {
        docData.cashflowHistoryStartYear = settings.cashflowHistoryStartYear;
      }
      if (settings.laborIncomeCategoryIds !== undefined) {
        docData.laborIncomeCategoryIds = settings.laborIncomeCategoryIds;
      }
      if (settings.assistantResponseStyle !== undefined) {
        docData.assistantResponseStyle = settings.assistantResponseStyle;
      }
      if (settings.assistantMacroContextEnabled !== undefined) {
        docData.assistantMacroContextEnabled = settings.assistantMacroContextEnabled;
      }
      if (settings.assistantMemoryEnabled !== undefined) {
        docData.assistantMemoryEnabled = settings.assistantMemoryEnabled;
      }
      if (settings.costCentersEnabled !== undefined) {
        docData.costCentersEnabled = settings.costCentersEnabled;
      }
      if (settings.expenseSplitEnabled !== undefined) {
        docData.expenseSplitEnabled = settings.expenseSplitEnabled;
      }
      if (settings.spendingRolesEnabled !== undefined) {
        docData.spendingRolesEnabled = settings.spendingRolesEnabled;
      }
      if (settings.monthlyEmailEnabled !== undefined) {
        docData.monthlyEmailEnabled = settings.monthlyEmailEnabled;
      }
      if (settings.yearlyEmailEnabled !== undefined) {
        docData.yearlyEmailEnabled = settings.yearlyEmailEnabled;
      }
      if (settings.spendingReviewEmailEnabled !== undefined) {
        docData.spendingReviewEmailEnabled = settings.spendingReviewEmailEnabled;
      }
      if (settings.monthlyEmailRecipients !== undefined) {
        docData.monthlyEmailRecipients = settings.monthlyEmailRecipients;
      }
      if (settings.familyMembers !== undefined) {
        docData.familyMembers = serializeFamilyMembers(settings.familyMembers);
      }
      if (settings.performanceIncludesPensionFunds !== undefined) {
        docData.performanceIncludesPensionFunds = settings.performanceIncludesPensionFunds;
      }
      if (settings.performanceIncludesExcludedAssets !== undefined) {
        docData.performanceIncludesExcludedAssets = settings.performanceIncludesExcludedAssets;
      }
      if (settings.performanceExcludesCash !== undefined) {
        docData.performanceExcludesCash = settings.performanceExcludesCash;
      }
      // Clearable, and this branch merges — omitting the key would leave the old month in place,
      // so an explicit deleteField() is required (same as the default cash accounts above).
      if ('pensionReturnStartMonth' in settings) {
        docData.pensionReturnStartMonth =
          settings.pensionReturnStartMonth !== undefined
            ? settings.pensionReturnStartMonth
            : deleteField();
      }
      // Same shape as pensionReturnStartMonth above — this branch merges, so omitting the key
      // would leave a stale idealAllocation in place; an explicit deleteField() is required.
      if ('idealAllocation' in settings) {
        docData.idealAllocation =
          settings.idealAllocation !== undefined
            ? serializeIdealAllocation(settings.idealAllocation)
            : deleteField();
      }

      // Use merge: true to preserve existing fields
      await setDoc(targetRef, docData, { merge: true });
    }

    if (settingsAffectDashboardOverview(settings)) {
      await invalidateDashboardOverviewSummary(userId, 'overview_settings_updated');
    }
  } catch (error) {
    console.error('Error setting allocation settings:', error);
    // Re-throw original error to preserve Firebase error codes (e.g., permission-denied)
    // This allows retry logic in AuthContext to detect and handle permission errors
    throw error;
  }
}

/**
 * Calculate current allocation from assets
 *
 * Handles both simple assets and composite assets (e.g., mixed pension funds).
 * For composite assets, distributes value across multiple asset classes based
 * on the composition percentages.
 *
 * @param assets - All user assets
 * @returns Allocation breakdown by asset class, sub-category, and total value
 */
export function calculateCurrentAllocation(assets: Asset[]): {
  byAssetClass: { [assetClass: string]: number };
  bySubCategory: { [subCategory: string]: number };
  totalValue: number;
} {
  const totalValue = calculateTotalValue(assets);

  if (totalValue === 0) {
    return {
      byAssetClass: {},
      bySubCategory: {},
      totalValue: 0,
    };
  }

  const byAssetClass: { [assetClass: string]: number } = {};
  const bySubCategory: { [subCategory: string]: number } = {};

  assets.forEach((asset) => {
    const value = calculateAssetValue(asset);

    // For composite assets, distribute value across multiple asset classes
    if (asset.composition && asset.composition.length > 0) {
      asset.composition.forEach((comp) => {
        const compValue = (value * comp.percentage) / 100;

        // Aggregate by asset class
        if (!byAssetClass[comp.assetClass]) {
          byAssetClass[comp.assetClass] = 0;
        }
        byAssetClass[comp.assetClass] += compValue;

        // Aggregate by sub-category if present in composition
        // Each component can have its own specific sub-category
        // Use composite key "assetClass:subCategory" to avoid collisions
        if (comp.subCategory) {
          const subCategoryKey = `${comp.assetClass}:${comp.subCategory}`;
          if (!bySubCategory[subCategoryKey]) {
            bySubCategory[subCategoryKey] = 0;
          }
          bySubCategory[subCategoryKey] += compValue;
        }
      });
    } else {
      // Simple asset (no composition) - standard aggregation

      // Aggregate by asset class
      if (!byAssetClass[asset.assetClass]) {
        byAssetClass[asset.assetClass] = 0;
      }
      byAssetClass[asset.assetClass] += value;

      // Aggregate by sub-category if present
      // Use composite key "assetClass:subCategory" to avoid collisions
      if (asset.subCategory) {
        const subCategoryKey = `${asset.assetClass}:${asset.subCategory}`;
        if (!bySubCategory[subCategoryKey]) {
          bySubCategory[subCategoryKey] = 0;
        }
        bySubCategory[subCategoryKey] += value;
      }
    }
  });

  return {
    byAssetClass,
    bySubCategory,
    totalValue,
  };
}

/**
 * Find assets that match a specific asset name/ticker
 *
 * Matching is case-insensitive: the name or the ticker contains the row's name, or the ISIN or the ticker is its code.
 * Only returns assets that match the specified asset class and subcategory.
 *
 * @param assets - Array of all portfolio assets
 * @param specificAsset - The row: the name or ticker to search for (e.g., "Enel", "AAPL") and the user's code
 * @param assetClass - Asset class to filter by
 * @param subCategory - Subcategory to filter by
 * @returns Array of matching assets
 */
function findMatchingAssets(
  assets: Asset[],
  specificAsset: SpecificAssetAllocation,
  assetClass: string,
  subCategory: string
): Asset[] {
  return assets.filter((asset) => matchesSpecificAsset(asset, specificAsset, assetClass, subCategory));
}

/**
 * A single basis (market OR notional) of the exposure snapshot: totals and per-class /
 * per-sub-category / per-specific-asset breakdowns, all in the same unit.
 */
interface AllocationBasisSnapshot {
  totalValue: number;
  byAssetClass: Record<string, number>;
  /** class -> subCategory -> value. */
  bySubCategory: Record<string, Record<string, number>>;
  /** class -> specificAssetKey (asset id/name) -> value. */
  bySpecificAsset: Record<string, Record<string, number>>;
}

/**
 * Current allocation seen on BOTH bases at once: `market` (what it is worth) and `notional`
 * (the risk exposure it carries, market × leverage). For an unleveraged portfolio the two are
 * identical. Produced by `calculateCurrentAllocationSnapshot`, consumed by
 * `toLegacyAllocationResult` and by the instrument-aware planner (via the page).
 */
interface CurrentAllocationSnapshot {
  market: AllocationBasisSnapshot;
  notional: AllocationBasisSnapshot;
  metadata: {
    marketValue: number;
    notionalValue: number;
    leverageRatio: number;
    hasLeveragedExposure: boolean;
  };
}

/** Fixed set of top-level asset classes, used to seed a `CurrentAllocationSnapshot`. */
const ALL_ASSET_CLASSES: AssetClass[] = ASSET_CLASS_SEQUENCE;

/**
 * Expand every asset into per-class market AND notional exposure (`expandAssetExposure`, the
 * single source per invariant #2) and aggregate into a two-basis snapshot. No asset is
 * partitioned out here — the caller decides which set of assets to pass (`compareAllocations`,
 * its only caller, passes the investable base = tradable + frozen).
 */
function calculateCurrentAllocationSnapshot(
  assets: Asset[],
  assetClasses: AssetClass[]
): CurrentAllocationSnapshot {
  const seed = (): Record<string, number> =>
    assetClasses.reduce<Record<string, number>>((acc, assetClass) => {
      acc[assetClass] = 0;
      return acc;
    }, {});

  const marketByAssetClass = seed();
  const notionalByAssetClass = seed();
  const marketBySubCategory: Record<string, Record<string, number>> = {};
  const notionalBySubCategory: Record<string, Record<string, number>> = {};
  const marketBySpecificAsset: Record<string, Record<string, number>> = {};
  const notionalBySpecificAsset: Record<string, Record<string, number>> = {};

  let totalMarketValue = 0;
  let totalNotionalValue = 0;

  const nested = (
    container: Record<string, Record<string, number>>,
    parentKey: string
  ): Record<string, number> => (container[parentKey] ??= {});

  const add = (bucket: Record<string, number>, key: string | undefined, value: number) => {
    if (!key) return;
    bucket[key] = (bucket[key] ?? 0) + value;
  };

  for (const asset of assets) {
    const specificAssetKey = asset.id || asset.name;

    for (const component of expandAssetExposure(asset)) {
      const { marketValue, notionalValue, assetClass } = component;
      const subCategory = component.subCategory?.trim();

      totalMarketValue += marketValue;
      totalNotionalValue += notionalValue;

      add(marketByAssetClass, assetClass, marketValue);
      add(notionalByAssetClass, assetClass, notionalValue);

      // A holding with no subcategory still belongs to the class, so it must land in a bucket:
      // dropping it made the class total (the denominator of every sleeve) larger than the sum of
      // the sleeves, and each targeted sleeve read under target by the unclassified share, with
      // its euros nowhere on screen. `NO_SUBCATEGORY_LABEL` is the residual bucket — it carries no
      // target and receives no verdict; `toLegacyAllocationResult` emits it as a stated row.
      const subCategoryKey = subCategory || NO_SUBCATEGORY_LABEL;
      add(nested(marketBySubCategory, assetClass), subCategoryKey, marketValue);
      add(nested(notionalBySubCategory, assetClass), subCategoryKey, notionalValue);

      if (specificAssetKey) {
        add(nested(marketBySpecificAsset, assetClass), specificAssetKey, marketValue);
        add(nested(notionalBySpecificAsset, assetClass), specificAssetKey, notionalValue);
      }
    }
  }

  const leverageRatio = totalMarketValue > 0 ? totalNotionalValue / totalMarketValue : 1;
  const hasLeveragedExposure =
    totalMarketValue > 0 && Math.abs(totalNotionalValue - totalMarketValue) > 0.01;

  return {
    market: {
      totalValue: totalMarketValue,
      byAssetClass: marketByAssetClass,
      bySubCategory: marketBySubCategory,
      bySpecificAsset: marketBySpecificAsset,
    },
    notional: {
      totalValue: totalNotionalValue,
      byAssetClass: notionalByAssetClass,
      bySubCategory: notionalBySubCategory,
      bySpecificAsset: notionalBySpecificAsset,
    },
    metadata: { marketValue: totalMarketValue, notionalValue: totalNotionalValue, leverageRatio, hasLeveragedExposure },
  };
}

/** Shared ±2 p.p. threshold that decides COMPRA/VENDI/OK everywhere in this file. */
function classifyAction(difference: number): AllocationData['action'] {
  if (difference > 2) return 'VENDI';
  if (difference < -2) return 'COMPRA';
  return 'OK';
}

/**
 * The TARGET leverage a target set encodes. Every target % is a desired notional exposure as a
 * percentage of invested capital, so the SUM over the configured classes is exactly
 * `leverage × 100` (equity 90% + bonds 60% ⇒ 1.50×). Read-only / derived: the app
 * never stores a manual leverage input. Returns 1 for an empty/absent target set (no leverage).
 *
 * No exclusions parameter (D1): exclusions live on the asset (`allocationRole`), not on classes,
 * so every configured class target counts toward the target leverage of the investable base.
 */
export function deriveTargetLeverageRatio(targets: AssetAllocationTarget | null): number {
  if (!targets) return 1;
  let sum = 0;
  for (const [assetClass, data] of Object.entries(targets)) {
    // A fixed-amount cash target keeps a stale `targetPercentage` beside it (Settings sums the
    // other classes «excl. cash»); counting it read a 100% plan as a 1,05× leverage target.
    if (assetClass === 'cash' && data.useFixedAmount) continue;
    sum += Math.max(0, data.targetPercentage || 0);
  }
  return sum > 0 ? sum / 100 : 1;
}

/**
 * Build the `AllocationResult` (current vs target per class / sub-category / specific asset) on
 * the LEVERAGE-AWARE basis: every current/target percentage is a NOTIONAL exposure expressed as
 * a % of the investable MARKET capital, so a leveraged portfolio's weights legitimately sum to
 * MORE than 100% — their sum is the leverage ratio × 100. Current and target sit on the same
 * axis and stay directly comparable (a class's `difference` in p.p. drives COMPRA/VENDI/OK
 * exactly as before).
 *
 *   - current value per class = its NOTIONAL exposure (`snapshot.notional`).
 *   - denominator (`marketBase`) = investable MARKET capital = Σ market of the snapshot classes.
 *   - target value per class = `targetPercentage% × marketBase`, kept as a notional € figure so
 *     `differenceValue` is a real "how many € of exposure to move".
 *
 * For an unleveraged portfolio this reduces to the previous behavior (market == notional,
 * weights sum to 100), so pre-leverage results are unchanged (invariant #1).
 *
 * `assets` is only needed for the specific-asset level (matched by ticker, name or the row's code via
 * `findMatchingAssets`, summing plain market value — specific-asset targets are individual
 * stocks, not leveraged instruments, so market value is an adequate proxy there).
 */
function toLegacyAllocationResult(
  snapshot: CurrentAllocationSnapshot,
  targets: AssetAllocationTarget | null,
  assets: Asset[]
): AllocationResult {
  const marketBase = snapshot.market.totalValue;
  const notionalInvestable = snapshot.notional.totalValue;

  const baseMetadata = {
    totalValue: notionalInvestable,
    marketValue: marketBase,
    notionalValue: notionalInvestable,
    leverageRatio: snapshot.metadata.leverageRatio,
    hasLeveragedExposure: snapshot.metadata.hasLeveragedExposure,
  };

  if (!targets || marketBase === 0) {
    return { byAssetClass: {}, bySubCategory: {}, bySpecificAsset: {}, ...baseMetadata };
  }

  // Fixed-amount cash is a legacy alternative to a percentage target: the reserved € is carved
  // out of the market base before the other classes' targets apply. (Excluding cash from the base
  // is a per-asset `allocationRole` decision now, so there is no class-level cash exclusion here.)
  const cashTarget = targets['cash'];
  const useCashFixedAmount = cashTarget?.useFixedAmount || false;
  const cashFixedAmount = useCashFixedAmount ? (cashTarget?.fixedAmount || 0) : 0;
  const targetBase = useCashFixedAmount ? Math.max(0, marketBase - cashFixedAmount) : marketBase;

  const byAssetClass: AllocationResult['byAssetClass'] = {};
  const bySubCategory: AllocationResult['bySubCategory'] = {};
  const bySpecificAsset: AllocationResult['bySpecificAsset'] = {};

  Object.keys(targets).forEach((assetClass) => {
    const targetData = targets[assetClass];
    const currentValue = snapshot.notional.byAssetClass[assetClass] || 0; // notional exposure
    const currentPercentage = marketBase > 0 ? (currentValue / marketBase) * 100 : 0;

    let targetValue: number;
    let targetPercentage: number;

    if (assetClass === 'cash' && useCashFixedAmount) {
      targetValue = cashFixedAmount;
      targetPercentage = marketBase > 0 ? (targetValue / marketBase) * 100 : 0;
    } else {
      // % of the (possibly fixed-cash-reduced) market base, expressed as a notional € figure —
      // and, as a percentage, re-expressed on the MARKET base like `currentPercentage` is: with
      // a 25k reserve on 200k, a 70% equity target is 61,25% of the market, and the p.p. drift
      // must compare the two on one base or every class reads under target by the cash share.
      targetValue = (targetBase * targetData.targetPercentage) / 100;
      targetPercentage = marketBase > 0 ? (targetValue / marketBase) * 100 : 0;
    }

    const difference = currentPercentage - targetPercentage;
    const differenceValue = currentValue - targetValue;

    byAssetClass[assetClass] = {
      currentPercentage,
      currentValue,
      targetPercentage,
      targetValue,
      difference,
      differenceValue,
      action: classifyAction(difference),
    };

    // Compare sub-categories if they exist (relative to their parent class's notional totals).
    if (targetData.subTargets) {
      const assetClassCurrentTotal = currentValue;
      const assetClassTargetTotal = targetValue;
      const subCurrentValues = snapshot.notional.bySubCategory[assetClass] ?? {};

      Object.keys(targetData.subTargets).forEach((subCategory) => {
        const subTargetData = targetData.subTargets![subCategory];

        // Support both old format (number) and new format (SubCategoryTarget)
        const subTargetPercentage = typeof subTargetData === 'number'
          ? subTargetData
          : subTargetData.targetPercentage;

        // Use composite key "assetClass:subCategory" to avoid collisions
        const subCategoryKey = `${assetClass}:${subCategory}`;
        const subCurrentValue = subCurrentValues[subCategory] || 0;

        // Sub-category percentage is relative to its asset class current value
        const subCurrentPercentage =
          assetClassCurrentTotal > 0 ? (subCurrentValue / assetClassCurrentTotal) * 100 : 0;

        // Target value is percentage of the asset class target value
        const subTargetValue = (assetClassTargetTotal * subTargetPercentage) / 100;
        const subDifferenceValue = subCurrentValue - subTargetValue;
        // The drift that decides the chip is the EURO gap, in points of the class's target — not the
        // difference of the two shares (2026-12-07). The shares are of the class as HELD, the euros of
        // the class as TARGETED: with the class off target a sleeve read «COMPRA · 0 €» or
        // «OK · +12.000 €». On a class sitting on its target the two are the same number. A class
        // with no target value has no such base: there the shares decide, as before.
        const subDifference =
          assetClassTargetTotal > 0
            ? (subDifferenceValue / assetClassTargetTotal) * 100
            : subCurrentPercentage - subTargetPercentage;

        bySubCategory[subCategoryKey] = {
          currentPercentage: subCurrentPercentage,
          currentValue: subCurrentValue,
          targetPercentage: subTargetPercentage,
          targetValue: subTargetValue,
          difference: subDifference,
          differenceValue: subDifferenceValue,
          action: classifyAction(subDifference),
        };

        // Compare specific assets if enabled
        if (typeof subTargetData === 'object' && subTargetData.specificAssetsEnabled && subTargetData.specificAssets) {
          subTargetData.specificAssets.forEach((specificAsset) => {
            // Use composite key "assetClass:subCategory:assetName"
            const specificAssetKey = `${assetClass}:${subCategory}:${specificAsset.name}`;

            // Find matching assets and sum their (market) value. Specific-asset targets are
            // individual unleveraged stocks, so market ≈ notional here.
            const matchingAssets = findMatchingAssets(assets, specificAsset, assetClass, subCategory);
            const specificCurrentValue = matchingAssets.reduce(
              (sum, asset) => sum + calculateAssetValue(asset),
              0
            );

            // Calculate percentage relative to subcategory current value
            const specificCurrentPercentage = subCurrentValue > 0
              ? (specificCurrentValue / subCurrentValue) * 100
              : 0;

            // Target value is percentage of the subcategory target value
            const specificTargetValue = (subTargetValue * specificAsset.targetPercentage) / 100;
            const specificTargetPercentage = specificAsset.targetPercentage;
            const specificDifference = specificCurrentPercentage - specificTargetPercentage;
            const specificDifferenceValue = specificCurrentValue - specificTargetValue;

            bySpecificAsset[specificAssetKey] = {
              currentPercentage: specificCurrentPercentage,
              currentValue: specificCurrentValue,
              targetPercentage: specificTargetPercentage,
              targetValue: specificTargetValue,
              difference: specificDifference,
              differenceValue: specificDifferenceValue,
              action: classifyAction(specificDifference),
            };
          });
        }
      });

      // The class's own euros that carry no sleeve. They are already inside `currentValue`, so
      // without this row the sleeves visibly fail to reach 100% and the reader has no way to see
      // why. It is a STATEMENT, not a verdict: no target, no gap, no action — the answer to
      // «troppo o troppo poco?» would be «classificalo», which no COMPRA/VENDI chip can say.
      //
      // The same holds for a sleeve held under a name NO target carries (2026-12-07) — renamed in
      // Impostazioni, a typo, another case («bitcoin» against «Bitcoin»): it is in the class total and
      // was on no row, so every targeted sleeve read short by its share. It is stated under its own
      // name, beside the target it misses; the match stays exact, so the mismatch is on screen.
      const namedByTargets = new Set(Object.keys(targetData.subTargets));
      for (const [heldSubCategory, heldValue] of Object.entries(subCurrentValues)) {
        if (heldValue <= 0 || namedByTargets.has(heldSubCategory)) continue;
        bySubCategory[`${assetClass}:${heldSubCategory}`] = {
          currentPercentage: assetClassCurrentTotal > 0 ? (heldValue / assetClassCurrentTotal) * 100 : 0,
          currentValue: heldValue,
          targetPercentage: 0,
          targetValue: 0,
          difference: 0,
          differenceValue: 0,
          action: 'OK',
          untargeted: true,
        };
      }
    }
  });

  return { byAssetClass, bySubCategory, bySpecificAsset, ...baseMetadata };
}

/**
 * Compare current allocation against targets and generate rebalancing actions.
 *
 * LEVERAGE-AWARE invariant: current/target percentages
 * are notional exposure over investable MARKET capital, so they sum to `leverageRatio × 100`.
 *
 * The investable base is `tradable + frozen` (invariant #5): `excluded`-role assets (the home
 * you live in) leave num+denom entirely; `frozen` assets (a locked pension fund) stay in the
 * denominator and the percentages but are never traded — the page's planners move the others
 * around them. Partitioning happens HERE (via `partitionByAllocationRole`) so the function is
 * correct whether it is handed the full asset list (e.g. the PDF export) or a pre-filtered one
 * (the Allocazione page already passes tradable + frozen — idempotent).
 */
export function compareAllocations(
  assets: Asset[],
  targets: AssetAllocationTarget | null
): AllocationResult {
  const { tradable, frozen } = partitionByAllocationRole(assets);
  const investable = [...tradable, ...frozen];
  const snapshot = calculateCurrentAllocationSnapshot(investable, ALL_ASSET_CLASSES);
  return toLegacyAllocationResult(snapshot, targets, investable);
}

/**
 * Calculate equity percentage based on age and risk-free rate
 * Formula: 125 - age - (riskFreeRate * 5) — the pure rule lives in
 * `lib/utils/equityBondsAutoTargets.ts`, where the settings draft settles the pair (2026-10-08).
 */
export function calculateEquityPercentage(
  userAge: number,
  riskFreeRate: number
): number {
  return calculateFormulaEquityPercentage(userAge, riskFreeRate);
}

/**
 * Add a new subcategory to an asset class
 *
 * The subcategory is initialized with 0% target allocation.
 * This allows users to create custom sub-categories beyond the defaults.
 *
 * @param userId - The user ID
 * @param assetClass - The asset class to add the subcategory to
 * @param subCategoryName - Name of the new subcategory
 */
export async function addSubCategory(
  userId: string,
  assetClass: string,
  subCategoryName: string
): Promise<void> {
  try {
    // Load current settings
    const settings = await getSettings(userId);

    if (!settings) {
      throw new Error('Settings not found. Please configure allocation targets first.');
    }

    // Verify that the asset class exists
    if (!settings.targets[assetClass]) {
      throw new Error(`Asset class ${assetClass} not found in targets`);
    }

    // Initialize subCategoryConfig if it doesn't exist
    if (!settings.targets[assetClass].subCategoryConfig) {
      settings.targets[assetClass].subCategoryConfig = {
        enabled: true,
        categories: [],
      };
    }

    // Initialize subTargets if it doesn't exist
    if (!settings.targets[assetClass].subTargets) {
      settings.targets[assetClass].subTargets = {};
    }

    // Verify that the subcategory doesn't already exist
    const existingCategories = settings.targets[assetClass].subCategoryConfig!.categories;
    if (existingCategories.includes(subCategoryName)) {
      throw new Error(`Subcategory ${subCategoryName} already exists in ${assetClass}`);
    }

    // Add the new subcategory
    settings.targets[assetClass].subCategoryConfig!.categories.push(subCategoryName);
    settings.targets[assetClass].subCategoryConfig!.enabled = true;

    // Initialize target to 0%
    settings.targets[assetClass].subTargets![subCategoryName] = 0;

    // Save updated settings
    await setSettings(userId, settings);
  } catch (error) {
    console.error('Error adding subcategory:', error);
    throw error;
  }
}

/**
 * Build an AssetAllocationTarget from goal-derived allocation percentages.
 *
 * Overrides targetPercentage at the asset class level with goal-derived values
 * while preserving sub-category structure (subCategoryConfig, subTargets) from
 * existing user targets. This keeps the drill-down experience intact.
 *
 * Asset classes not present in the derived allocation get 0% target.
 */
export function buildTargetsFromGoalAllocation(
  derived: Partial<Record<AssetClass, number>>,
  existingTargets?: AssetAllocationTarget | null
): AssetAllocationTarget {
  // The app-wide enumeration, never a literal: a class missing here keeps whatever target it had
  // while every other class is overwritten, so a goal-derived plan would silently leave a stale
  // trendFollowing/carry weight in a document that claims to describe the goal.
  const allClasses: AssetClass[] = ASSET_CLASS_SEQUENCE;

  const targets: AssetAllocationTarget = {};

  for (const cls of allClasses) {
    const existing = existingTargets?.[cls];
    targets[cls] = {
      // Override asset class percentage with goal-derived value
      targetPercentage: derived[cls] ?? 0,
      // Preserve sub-category structure from user Settings
      ...(existing?.useFixedAmount != null && { useFixedAmount: existing.useFixedAmount }),
      ...(existing?.fixedAmount != null && { fixedAmount: existing.fixedAmount }),
      ...(existing?.subCategoryConfig && { subCategoryConfig: existing.subCategoryConfig }),
      ...(existing?.subTargets && { subTargets: existing.subTargets }),
    };
  }

  return targets;
}

/**
 * Get default allocation targets for a new user
 * Default: 60% equity, 40% bonds
 */
export function getDefaultTargets(): AssetAllocationTarget {
  return {
    equity: {
      targetPercentage: 60,
      subCategoryConfig: {
        enabled: false,
        categories: [],
      },
    },
    bonds: {
      targetPercentage: 40,
      subCategoryConfig: {
        enabled: false,
        categories: DEFAULT_SUB_CATEGORIES.bonds,
      },
    },
    crypto: {
      targetPercentage: 0,
      subCategoryConfig: {
        enabled: false,
        categories: DEFAULT_SUB_CATEGORIES.crypto,
      },
    },
    realestate: {
      targetPercentage: 0,
      subCategoryConfig: {
        enabled: false,
        categories: DEFAULT_SUB_CATEGORIES.realestate,
      },
    },
    cash: {
      targetPercentage: 0,
      useFixedAmount: false,
      fixedAmount: 0,
      subCategoryConfig: {
        enabled: false,
        categories: DEFAULT_SUB_CATEGORIES.cash,
      },
    },
    commodity: {
      targetPercentage: 0,
      subCategoryConfig: {
        enabled: false,
        categories: DEFAULT_SUB_CATEGORIES.commodity,
      },
    },
    trendFollowing: {
      targetPercentage: 0,
      subCategoryConfig: {
        enabled: false,
        categories: DEFAULT_SUB_CATEGORIES.trendFollowing,
      },
    },
    carry: {
      targetPercentage: 0,
      subCategoryConfig: {
        enabled: false,
        categories: DEFAULT_SUB_CATEGORIES.carry,
      },
    },
  };
}

import type { AssetClass } from './assets';
import type { OptimizerSnapshot } from './optimizer';

export type { OptimizerSnapshot } from './optimizer';

export type AccumulationPlanStatus = 'draft' | 'active' | 'completed' | 'cancelled';
export type InstallmentLineStatus = 'planned' | 'executed' | 'skipped';

/** 'YYYY-MM' in Italy time. */
export type MonthKey = string;

/** One target weight: a single instrument, or a proxy group sharing one weight. */
export interface PlanPosition {
  id: string;               // stable inside the plan (crypto.randomUUID())
  label: string;            // defaults to the buy asset's name
  targetPercentage: number; // % of the plan base B; Σ over positions === 100 (±0.01)
  memberAssetIds: string[]; // length 1 = single instrument, ≥ 2 = proxy group
  buyAssetId: string;       // ∈ memberAssetIds; the ONLY member that receives buys
}

/** A held tradable instrument left out of the plan: sold in its month (`monthIndex`, absent = 1), proceeds into L. */
export interface PlanDisposal {
  assetId: string;
  /** Shares to sell (integer > 0); absent = every share held at activation. */
  quantity?: number;
  /**
   * Installment index of the sale, counted from the plan's first month; absent = 1. A revision keeps a new
   * sale's month, never before the first revised one.
   */
  monthIndex?: number;
  estimatedProceedsEur: number; // quantity × price (or the whole position's value) when the plan is activated
  /**
   * The swap (owner, 2026-11-20): the instrument the proceeds buy in the sale's month, whole, never the reserve
   * nor the pool. Ignored when that instrument has no price: the sale goes back to the pool.
   */
  reinvestAssetId?: string;
  status: InstallmentLineStatus;
  transactionIds?: string[];    // ledger `sell` ids linked on confirmation
  executedAmountEur?: number;
}

export interface PlanLiquidity {
  sourceCashAssetIds: string[]; // assets with assetClass === 'cash' (any allocationRole)
  reserveEur: number;           // ≥ 0, never touched
  monthlyInflowEur: number;     // E ≥ 0, recurring every month
}

export interface InstallmentLine {
  positionId: string;
  assetId: string;              // always the position's buyAssetId
  plannedQuantity: number;      // integer ≥ 0
  priceEurAtPlan: number;       // unit price in EUR used for the plan
  plannedAmountEur: number;     // plannedQuantity × priceEurAtPlan (NOT the raw share)
  status: InstallmentLineStatus;
  transactionIds?: string[];
  executedQuantity?: number;
  executedAmountEur?: number;   // Σ quantity × priceEur of linked buys, fees excluded
  /** The purchase of a swap (`PlanDisposal.reinvestAssetId`): a month with only these lines is no instalment. */
  swap?: true;
  /**
   * The month this line is in was rewritten by a recalibration (`applyRecalibration`, 2026-12-08), on every line it
   * leaves: the month no longer matches the schedule's carry (`Installment.carryInEur`). Absent on older plans.
   */
  recalibrated?: true;
}

/** What Allocazione measured when an installment was closed. */
export interface ClassMeasurement {
  measuredAt: Date;
  classNotionalEur: Partial<Record<AssetClass, number>>; // notional € per class (tradable + frozen base)
  marketBaseEur: number;                                  // AllocationResult.marketValue
}

export interface Installment {
  index: number;                // 1..N
  month: MonthKey;
  lines: InstallmentLine[];
  carryInEur: Record<string, number>; // positionId → carry entering this month (planning trace)
  confirmedAt?: Date;           // set when every line is executed or skipped
  measurement?: ClassMeasurement;
  /** The recalibration the reader declined for the current figures: the proposal comes back only if they change. */
  recalibrationDismissed?: { quantities: Record<string, number> };
}

/** One «Rivedi il piano»: what the plan said before the revision. */
export interface PlanRevision {
  at: Date;
  fromIndex: number;
  before: { months: number; monthlyInflowEur: number; reserveEur: number };
}

export interface PlanBaseline {
  capturedAt: Date;
  positionValuesEur: Record<string, number>; // positionId → market value at activation
  sourceCashEur: number;
  pricesEur: Record<string, number>;         // assetId → unit EUR price at activation
  measurement: ClassMeasurement;             // month 0 of the trajectory
}

/** What a caller hands the editor to start a NEW plan from: the model's dialog (the Consulente's hand-off, 2026-11-18, was the second until 2026-11-20). */
export interface PlanSeedDraft {
  positions: PlanPosition[];
  disposals?: PlanDisposal[];
  optimizerSnapshot?: OptimizerSnapshot;
}

export interface AccumulationPlan {
  id: string;
  userId: string;               // ownerId (shared-account convention)
  name: string;
  status: AccumulationPlanStatus;
  startMonth: MonthKey;
  months: number;               // N, integer 1..60
  liquidity: PlanLiquidity;
  positions: PlanPosition[];
  disposals: PlanDisposal[];
  baseline?: PlanBaseline;      // present from 'active'
  installments: Installment[];  // empty in 'draft', the calendar from 'active'
  residualEur?: number;         // planned leftover after the last month (< one share)
  optimizerSnapshot?: OptimizerSnapshot;
  revisions?: PlanRevision[];
  /** The plan month the Consulente asked to look at the plan again (1..months); absent = none. */
  reviewMonthIndex?: number;
  /** The corrections the app made to the Consulente's operating plan when it created this plan, one sentence each. */
  advisorNotes?: string[];
  createdAt: Date;
  updatedAt: Date;
  activatedAt?: Date;
  closedAt?: Date;
}

/** The active plan's month as the Piano's note says it (`summarizePacMonth`). */
export interface PacVerdictInput {
  /** Σ `plannedAmountEur` of the open installment's lines that are not skipped, in cents. */
  monthTotalEur: number;
  /** The distinct positions on those lines. */
  instrumentCount: number;
  /** The month's name in lowercase, «ottobre». */
  monthLabel: string;
  /** Every line of the open installment is closed. */
  allClosed: boolean;
}

/** Draft input edited by the dialog (no system fields). */
export type AccumulationPlanDraft = Pick<
  AccumulationPlan,
  'name' | 'startMonth' | 'months' | 'liquidity' | 'positions' | 'disposals' | 'optimizerSnapshot' | 'reviewMonthIndex' | 'advisorNotes'
>;

/**
 * «Converti in esposizione» of Impostazioni › Allocazione (2026-12-07): targets typed as MONEY read as
 * the EXPOSURE Allocazione measures.
 *
 * The targets are exposure (owner, 2026-12-03; doc/guide/consulente-strumenti.md): 100 € of a fund
 * that invests 90% in equities and 60% in bond futures count 90 € in Azioni and 60 € in Obbligazioni,
 * so a plan holding it has classes that sum to MORE than 100. A reader who types the plan as money —
 * classes summing 100, the fund's sleeve at what it costs — sees a false «vendi» on Obbligazioni and a
 * leverage «above target». The Consulente already writes exposure at «Applica» (`buildAppliedTargets`);
 * this hands the same conversion to targets typed by hand, by reading them as a proposal of their own.
 *
 * What says an instrument's mix: the asset as Patrimonio records it (composition × leverage), found
 * through the «Ticker o ISIN» pinned on the target's row. A row with no code, or a code no instrument
 * carries, is plain.
 *
 * Offered ONLY on money-shaped targets — the classes other than a fixed cash sum to 100: converted
 * targets sum to their leverage, so a second press finds nothing to do. (The one mix that leaves the
 * total at 100 is a composite with no leverage, e.g. a 60/40 fund: there the reader's eye on the
 * figures shown before the press is the guard — doc/guide/impostazioni.md § Per-page blind spots.)
 */
import type { AllocationAdviceProposal } from '@/lib/utils/allocationAdviceProposal';
import { buildAppliedTargets, computeProposalExposure, findAppliedTargetsObstacle, type AppliedTargetsObstacle } from '@/lib/utils/proposalExposure';
import type { Asset, AssetAllocationTarget, AssetClass } from '@/types/assets';

export interface TargetsExposureReading {
  /** The same plan with every class and sleeve as exposure; codes and specific assets where they were. */
  targets: AssetAllocationTarget;
  /** Every class but a fixed cash: what it is as money, what it becomes. */
  rows: Array<{ assetClass: AssetClass; moneyPct: number; exposurePct: number }>;
  /** Σ exposure / Σ money — what the classes will sum to, over 100. */
  leverage: number;
  /** The instruments whose mix moves the figures, by name. */
  instruments: string[];
  /** Why the converted targets must NOT be offered as they are, or null: the note says it in place of the button. */
  obstacle: TargetsExposureObstacle | null;
}

/**
 * What stands between the reading and a document worth writing (review of 2026-12-07):
 *  - `unnamed-leg` — a recorded leg with no sub-category lands in a class the targets divide
 *    (`findAppliedTargetsObstacle`: the first leg the Consulente's «Applica» would NAME, which this note
 *    cannot — it rewrites a form and writes no instrument): the conversion would name a sleeve after the
 *    fund's own, and on a held instrument nothing carries that name. The cure is in Patrimonio: name the leg.
 *  - `below-100` — the converted classes sum under 100, which «Salva» refuses: a leg in a cash held
 *    as a fixed amount has no percentage to land on.
 */
export type TargetsExposureObstacle =
  | { kind: 'unnamed-leg'; assetClass: AssetClass; instrument: string | null }
  | { kind: 'below-100'; total: number };

const round2 = (value: number) => Math.round(value * 100) / 100;

function findObstacle(converted: AssetAllocationTarget, unnamed: AppliedTargetsObstacle | null): TargetsExposureObstacle | null {
  if (unnamed) return { kind: 'unnamed-leg', assetClass: unnamed.assetClass, instrument: unnamed.instrument };
  const total = Object.values(converted).reduce((sum, entry) => sum + (entry.useFixedAmount ? 0 : entry.targetPercentage || 0), 0);
  return total < 100 - 0.01 ? { kind: 'below-100', total: round2(total) } : null;
}

/** The targets as a proposal of their own: the conversion reads classes and sleeves, nothing else. */
function targetsAsProposal(targets: AssetAllocationTarget): AllocationAdviceProposal {
  const classes = (Object.entries(targets) as Array<[AssetClass, AssetAllocationTarget[string]]>).map(([assetClass, entry]) => ({
    assetClass,
    targetPercentage: entry.useFixedAmount ? 0 : entry.targetPercentage,
    ...(entry.useFixedAmount ? { fixedAmount: entry.fixedAmount ?? 0 } : {}),
    rationale: '',
    subTargets: Object.entries(entry.subTargets ?? {}).map(([name, value]) => ({
      name,
      targetPercentage: typeof value === 'number' ? value : value.targetPercentage,
    })),
  }));
  return { summary: '', classes, assetRoles: [], goals: [], reviewByIso: '', reviewReason: '', risks: [] };
}

/**
 * The targets read as exposure, or null when there is nothing to convert: they are not money-shaped,
 * or no instrument pinned on them carries a composition or a leverage.
 */
export function readTargetsAsExposure(targets: AssetAllocationTarget | null | undefined, assets: readonly Asset[]): TargetsExposureReading | null {
  if (!targets) return null;
  const moneyTotal = Object.values(targets).reduce((sum, entry) => sum + (entry.useFixedAmount ? 0 : entry.targetPercentage || 0), 0);
  if (Math.abs(moneyTotal - 100) > 0.01) return null;

  const proposal = targetsAsProposal(targets);
  const sources = { candidates: null, assets, userTargets: targets };
  const exposure = computeProposalExposure(proposal, sources);
  if (!exposure || !exposure.rows.some((row) => Math.abs(row.exposurePct - row.moneyPct) > 0.005)) return null;

  const converted = buildAppliedTargets(proposal, sources);
  // A fixed cash is no percentage: it stays the reader's own entry, stale percentage included.
  for (const [assetClass, entry] of Object.entries(targets)) {
    if (entry.useFixedAmount) converted[assetClass] = entry;
  }
  const instruments = [...new Set(exposure.instruments.map((instrument) => instrument.name))];
  return {
    targets: converted,
    rows: exposure.rows.map((row) => ({ assetClass: row.assetClass, moneyPct: round2(row.moneyPct), exposurePct: round2(row.exposurePct) })),
    leverage: exposure.leverage,
    instruments,
    obstacle: findObstacle(converted, findAppliedTargetsObstacle(proposal, sources)),
  };
}

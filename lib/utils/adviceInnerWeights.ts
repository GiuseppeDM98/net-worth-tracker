/**
 * The inner weights «Applica» rewrites (2026-12-08): the report compared the classes of today with the
 * proposed ones and was silent on the sub-categories, which the click replaces with them. Every
 * sub-category whose weight INSIDE its class changes against today's targets, in percent of the class
 * and in euro on the Allocazione page's base — the app's arithmetic, shown on the book's page and
 * handed to the review and to the supervisor as sentences.
 *
 * Pure and zod-free: the Consulente's book imports it.
 */

import type { AssetAllocationTarget } from '@/types/assets';

export interface InnerWeightChange {
  assetClass: string;
  subCategory: string;
  /** Percent of the class today; null = the sub-category is new. */
  fromPct: number | null;
  /** Percent of the class as «Applica» writes it; null = it leaves the targets. */
  toPct: number | null;
  fromEur: number | null;
  toEur: number | null;
}

/** Below this, in points of the class, a weight has not moved (the targets keep two decimals). */
const MOVED_PP = 0.05;

const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

type ClassTarget = AssetAllocationTarget[string];

function subWeights(target: ClassTarget | undefined): Array<{ name: string; pct: number }> {
  return Object.entries(target?.subTargets ?? {}).map(([name, value]) => ({ name, pct: typeof value === 'number' ? value : value.targetPercentage }));
}

/** A class's target in euro: the fixed reserve as it is, a percentage on the base the fixed reserve leaves. */
function classEur(targets: AssetAllocationTarget, assetClass: string, baseEur: number): number {
  const cash = targets.cash;
  const fixedEur = cash?.useFixedAmount ? (cash.fixedAmount ?? 0) : 0;
  const target = targets[assetClass];
  if (!target) return 0;
  if (assetClass === 'cash' && cash?.useFixedAmount) return fixedEur;
  return (Math.max(0, baseEur - fixedEur) * target.targetPercentage) / 100;
}

/**
 * The changes, class by class in the order «Applica» writes them: the sub-categories it keeps or adds
 * first, then the ones it drops. Empty without today's targets — there is nothing to compare with.
 */
export function innerWeightChanges(today: AssetAllocationTarget | null | undefined, applied: AssetAllocationTarget, baseEur: number): InnerWeightChange[] {
  if (!today || Object.keys(today).length === 0) return [];
  const out: InnerWeightChange[] = [];
  const classes = [...Object.keys(applied), ...Object.keys(today).filter((assetClass) => !(assetClass in applied))];
  for (const assetClass of classes) {
    const before = subWeights(today[assetClass]);
    const after = subWeights(applied[assetClass]);
    const beforeEur = classEur(today, assetClass, baseEur);
    const afterEur = classEur(applied, assetClass, baseEur);
    const euro = (classTotal: number, pct: number) => Math.round((classTotal * pct) / 100);
    for (const sub of after) {
      const was = before.find((row) => norm(row.name) === norm(sub.name));
      if (was && Math.abs(was.pct - sub.pct) < MOVED_PP) continue;
      out.push({
        assetClass,
        subCategory: sub.name,
        fromPct: was ? was.pct : null,
        toPct: sub.pct,
        fromEur: was ? euro(beforeEur, was.pct) : null,
        toEur: euro(afterEur, sub.pct),
      });
    }
    for (const was of before) {
      if (after.some((row) => norm(row.name) === norm(was.name))) continue;
      out.push({ assetClass, subCategory: was.name, fromPct: was.pct, toPct: null, fromEur: euro(beforeEur, was.pct), toEur: null });
    }
  }
  return out;
}

const pct = (value: number) => `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(value)}%`;
const eur = (value: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' }).format(value);

/** «dal 20%», «dall'8%», «dallo 0%»: the article follows the number as it is read. */
function from(value: number): string {
  const text = pct(value);
  const whole = Math.floor(Math.abs(value));
  if (whole === 0) return `dallo ${text}`;
  return whole === 8 || whole === 11 || (whole >= 80 && whole < 90) || (whole >= 800 && whole < 900) ? `dall'${text}` : `dal ${text}`;
}

/** One sentence per change: what the weight was, what it becomes, and the euro both stand for. */
export function describeInnerWeightChange(change: InnerWeightChange, classLabel: (assetClass: string) => string): string {
  const head = `${classLabel(change.assetClass)} › ${change.subCategory}`;
  if (change.fromPct === null) return `${head}: nuovo, ${pct(change.toPct ?? 0)} della classe (${eur(change.toEur ?? 0)}).`;
  if (change.toPct === null) return `${head}: esce dai target (oggi ${pct(change.fromPct)} della classe, ${eur(change.fromEur ?? 0)}).`;
  return `${head}: ${from(change.fromPct)} al ${pct(change.toPct)} della classe, in euro da ${eur(change.fromEur ?? 0)} a ${eur(change.toEur ?? 0)}.`;
}

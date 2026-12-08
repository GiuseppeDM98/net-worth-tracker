/**
 * The inner weights «Applica» rewrites (lib/utils/adviceInnerWeights.ts, 2026-12-08): every sub-category
 * whose weight inside its class changes against today's targets, in percent of the class and in euro.
 * Invented, round figures.
 */

import { describe, expect, it } from 'vitest';
import type { AssetAllocationTarget } from '@/types/assets';
import { describeInnerWeightChange, innerWeightChanges } from '@/lib/utils/adviceInnerWeights';

const TODAY: AssetAllocationTarget = {
  equity: { targetPercentage: 60, subTargets: { Mondo: 80, Emergenti: { targetPercentage: 20 } } },
  bonds: { targetPercentage: 40, subTargets: { Governativi: 100 } },
};

const clean = (text: string) => text.replace(/ /g, ' ');
const label = (cls: string) => ({ equity: 'Azioni', bonds: 'Obbligazioni', cash: 'Liquidità' })[cls] ?? cls;

describe('innerWeightChanges', () => {
  // Mutation that turns it red: the comparison made on the class's weight instead of the sub-category's.
  it('lists a weight that moves, one that appears and one that leaves, each with its euro on the base', () => {
    const applied: AssetAllocationTarget = {
      equity: { targetPercentage: 50, subTargets: { Mondo: 70, 'Small Cap': 30 } },
      bonds: { targetPercentage: 50, subTargets: { Governativi: 100 } },
    };
    const changes = innerWeightChanges(TODAY, applied, 100_000);
    expect(changes).toEqual([
      { assetClass: 'equity', subCategory: 'Mondo', fromPct: 80, toPct: 70, fromEur: 48_000, toEur: 35_000 },
      { assetClass: 'equity', subCategory: 'Small Cap', fromPct: null, toPct: 30, fromEur: null, toEur: 15_000 },
      { assetClass: 'equity', subCategory: 'Emergenti', fromPct: 20, toPct: null, fromEur: 12_000, toEur: null },
    ]);
    expect(changes.map((change) => clean(describeInnerWeightChange(change, label)))).toEqual([
      'Azioni › Mondo: dall\'80% al 70% della classe, in euro da 48.000 € a 35.000 €.',
      'Azioni › Small Cap: nuovo, 30% della classe (15.000 €).',
      'Azioni › Emergenti: esce dai target (oggi 20% della classe, 12.000 €).',
    ]);
  });

  it('is silent on a weight that stays, whatever its class does, and on a name that only changes case', () => {
    const applied: AssetAllocationTarget = {
      equity: { targetPercentage: 70, subTargets: { mondo: 80, Emergenti: 20 } },
      bonds: { targetPercentage: 30, subTargets: { Governativi: 100 } },
    };
    expect(innerWeightChanges(TODAY, applied, 100_000)).toEqual([]);
  });

  it('carves a fixed cash reserve out of the base before the percentages', () => {
    const today: AssetAllocationTarget = { ...TODAY, cash: { targetPercentage: 0, useFixedAmount: true, fixedAmount: 10_000 } };
    const applied: AssetAllocationTarget = {
      equity: { targetPercentage: 60, subTargets: { Mondo: 50, Emergenti: 50 } },
      bonds: { targetPercentage: 40, subTargets: { Governativi: 100 } },
      cash: { targetPercentage: 0, useFixedAmount: true, fixedAmount: 20_000 },
    };
    expect(innerWeightChanges(today, applied, 110_000)).toEqual([
      { assetClass: 'equity', subCategory: 'Mondo', fromPct: 80, toPct: 50, fromEur: 48_000, toEur: 27_000 },
      { assetClass: 'equity', subCategory: 'Emergenti', fromPct: 20, toPct: 50, fromEur: 12_000, toEur: 27_000 },
    ]);
  });

  it('has nothing to compare without today\'s targets', () => {
    expect(innerWeightChanges(null, TODAY, 100_000)).toEqual([]);
    expect(innerWeightChanges({}, TODAY, 100_000)).toEqual([]);
  });

  it('says «dal» before a consonant and «dallo» before zero', () => {
    const sentence = (fromPct: number) => clean(describeInnerWeightChange({ assetClass: 'equity', subCategory: 'Mondo', fromPct, toPct: 50, fromEur: 1000, toEur: 2000 }, label));
    expect(sentence(20)).toContain('dal 20% al 50%');
    expect(sentence(8)).toContain("dall'8% al 50%");
    expect(sentence(11)).toContain("dall'11% al 50%");
    expect(sentence(0)).toContain('dallo 0% al 50%');
  });
});

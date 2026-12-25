/**
 * The FIRE tabs seed their fields ONCE and save the whole settings. A read that failed, or a
 * «Riprova» paused offline, is not «nothing saved»: seeded on it, the saved plan would never be
 * taken, and a save would write the default targets over the owner's. Held on the source, where the
 * guards live.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (tab: string) => readFileSync(`components/fire-simulations/${tab}.tsx`, 'utf8');

describe('a FIRE tab before its reads have answered', () => {
  it.each(['FireCalculatorTab', 'MonteCarloTab', 'WhatIfAnalysisTab', 'CoastFireTab', 'GoalBasedInvestingTab'])(
    'should make %s wait on a pending settings read, paused ones included',
    (tab) => {
      expect(source(tab)).toMatch(/isPending: (isLoadingSettings|loadingSettings),/);
    },
  );

  it.each(['CoastFireTab', 'FireCalculatorTab'])('should keep %s from opening its panel on a failed settings read', (tab) => {
    expect(source(tab)).toMatch(/isLoadingSettings \|\| settingsError \|\| hasUnsavedChanges\) return;/);
  });

  it('should keep the goals tab waiting while the goals read is paused', () => {
    // Every save there rewrites the whole document from memory.
    expect(source('GoalBasedInvestingTab')).toMatch(/isPending: loadingGoals,/);
  });

  it('should keep the Calcolatore history waiting while the older window is paused', () => {
    expect(source('FireCalculatorTab')).toMatch(/expenseWindows\.older !== null && isPendingOlder/);
    expect(source('FireCalculatorTab')).toMatch(/isLoadingSnapshots \|\| isLoadingOlderExpenses\)/);
  });

  it('should not seed Monte Carlo while the settings read is failed', () => {
    expect(source('MonteCarloTab')).toMatch(/isLoadingAssets \|\| isLoadingSettings \|\| settingsError \|\| !assets\) return;/);
  });

  it('should not seed the What If income sources while either read is failed', () => {
    expect(source('WhatIfAnalysisTab')).toMatch(/isLoadingCashflow \|\| settingsError \|\| cashflowError\) return;/);
  });
});

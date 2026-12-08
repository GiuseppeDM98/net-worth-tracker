/**
 * Tests for lib/utils/targetsExposureNarrative.ts — the words of «Soldi o esposizione» (Impostazioni ›
 * Allocazione, 2026-12-07). Invented, round figures. The module takes its two number formats from
 * settingsNarrative, whose chartService chain reaches Firebase: mocked as __tests__/settingsNarrative.test.ts does.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  deleteField: vi.fn(),
}));

import { narrativeToText, type Narrative } from '@/lib/utils/narrative';
import { describeTargetsExposure, describeTargetsExposureObstacle } from '@/lib/utils/targetsExposureNarrative';

const plain = (n: Narrative | null) => (n ? narrativeToText(n).replace(/\u00a0/g, ' ') : null);

describe('describeTargetsExposure', () => {
  // 2026-12-07 — the line over «Converti in esposizione».
  const rows = [
    { assetClass: 'equity' as const, moneyPct: 60, exposurePct: 57 },
    { assetClass: 'bonds' as const, moneyPct: 40, exposurePct: 58 },
    { assetClass: 'commodity' as const, moneyPct: 0, exposurePct: 0 },
  ];

  it('names the instrument, the classes that move and the leverage they sum to', () => {
    expect(plain(describeTargetsExposure({ instruments: ['ETF ornitorinco 90/60'], rows, leverage: 1.15 }))).toBe(
      "I target sono scritti come soldi: sommano 100%. Ma «ETF ornitorinco 90/60» non espone quello che costa: come esposizione Azioni passa da 60% a 57%, Obbligazioni da 40% a 58%, e il totale è una leva di 1,15×. Allocazione misura l'esposizione."
    );
  });

  it('counts the instruments when they are more than one, and says nothing of a leverage that is not there', () => {
    const neutral = [{ assetClass: 'equity' as const, moneyPct: 60, exposurePct: 56 }, { assetClass: 'bonds' as const, moneyPct: 40, exposurePct: 44 }];
    expect(plain(describeTargetsExposure({ instruments: ['Alfa', 'Beta'], rows: neutral, leverage: 1 }))).toBe(
      "I target sono scritti come soldi: sommano 100%. Ma 2 strumenti non espongono quello che costano: come esposizione Azioni passa da 60% a 56%, Obbligazioni da 40% a 44%. Allocazione misura l'esposizione."
    );
  });
});

describe('describeTargetsExposureObstacle', () => {
  it('names the instrument and the class of a leg with no sub-category, and where to cure it', () => {
    expect(describeTargetsExposureObstacle({ kind: 'unnamed-leg', assetClass: 'bonds', instrument: 'ETF ornitorinco 90/60' })).toBe(
      'Qui non si converte: la parte di «ETF ornitorinco 90/60» in Obbligazioni non ha una sottocategoria, e nei target Obbligazioni è divisa in sottocategorie. Dalle un nome in Patrimonio, poi torna qui.',
    );
  });

  it('says it without a name when the instrument is not found', () => {
    expect(describeTargetsExposureObstacle({ kind: 'unnamed-leg', assetClass: 'bonds', instrument: null })).toBe(
      'Qui non si converte: la parte di uno strumento in Obbligazioni non ha una sottocategoria, e nei target Obbligazioni è divisa in sottocategorie. Dalle un nome in Patrimonio, poi torna qui.',
    );
  });

  it('says what the converted targets would sum to when a leg is cash held as a fixed amount', () => {
    expect(describeTargetsExposureObstacle({ kind: 'below-100', total: 80 })).toBe(
      'Qui non si converte: una parte dello strumento è liquidità, che nei target è una cifra fissa. Convertiti sommerebbero 80%, e «Salva» li rifiuterebbe: vanno riscritti a mano.',
    );
  });
});

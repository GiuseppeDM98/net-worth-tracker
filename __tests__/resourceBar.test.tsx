/**
 * Orbita's piece on the Panoramica (DESIGN.md → The Costume Rule, 2026-11-22; a piece since 2027-01-01): a `dl` named
 * «Quadro rapido» with the four figures of `selectResourceBar`. Where it is drawn is `CostumePieceSlot`'s
 * (`costumePieceSlot.test.tsx`), what it reads `costumePiece.test.ts`'s.
 *
 * And the three tiles the bar repeats print the bar's text (The Lifted-Figure Rule): a negative total or cash with
 * the typographic minus, a year at zero as «0,00%» — the text of `formatStripFigure`, not Intl's hyphen.
 *
 * Seen red (2026-11-22) with the hero, the Sintesi rows and the year's chip back on `cachedFormatCurrencyEUR(value)` /
 * `formatPercentage(Math.abs(…))`; (2027-01-01) with `h-full` taken off the `dl`.
 */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: vi.fn(async () => ({})),
  setUserPreferences: vi.fn(async () => undefined),
}));

import { ResourceBar } from '@/components/dashboard/overview/ResourceBar';
import { SintesiTile } from '@/components/dashboard/overview/SintesiTile';
import { VariationChip } from '@/components/dashboard/overview/PatrimonioTile';
import { OverviewAnimatedCurrency } from '@/components/dashboard/OverviewAnimatedCurrency';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';
import { overviewPayload } from './overviewFixtures';

const plain = (text: string | null) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ');

/** The page's words, not the clock's: a tab opened on 31 December and left there (seen red on 2027-01-01 with the bar on `new Date()`). */
const LAST_YEAR = { isThisMonth: false, inMonth: 'a dicembre', ofMonth: 'dicembre', inYear: 'nel 2026' };

describe('ResourceBar', () => {
  it('lists the four figures of the payload in a dl named «Quadro rapido», as tall as its slot', () => {
    const payload = overviewPayload();
    const overview: DashboardOverviewPayload = {
      ...payload,
      metrics: { ...payload.metrics, totalValue: 250000, cashNetWorth: 25000 },
      variations: { monthly: null, yearly: null },
    };
    render(<ResourceBar overview={overview} words={LAST_YEAR} />);
    const bar = document.querySelector('dl[aria-label="Quadro rapido"]')!;
    expect(bar.className.split(' ')).toContain('h-full');
    // The width is the slot's to decide: a class of its own would be a second gate.
    expect(bar.className).not.toMatch(/hidden|desktop:/);
    expect([...bar.querySelectorAll('dt')].map((term) => term.textContent)).toEqual(['Patrimonio', 'Liquidità', 'Risparmio', 'Nel 2026']);
    const values = [...bar.querySelectorAll('dd')].map((value) => plain(value.textContent));
    // The unit sits in its own span (a margin, no space character): the figures read as the tiles do, spaces aside.
    expect(values.slice(0, 3).map((value) => value.replace(/ /g, ''))).toEqual(['250.000,00€', '25.000,00€', '2000€']);
    // A figure that cannot be measured prints its reason, never a zero.
    expect(values[3]).toBe("nessuno snapshot da cui contare l'anno");
  });
});

describe('the tiles print the bar\'s text', () => {
  const metrics = (overrides: Partial<DashboardOverviewPayload['metrics']>): DashboardOverviewPayload['metrics'] => ({
    totalValue: 250000,
    liquidNetWorth: 0,
    illiquidNetWorth: 1000,
    cashNetWorth: 25000,
    liquidInvestmentsNetWorth: 0,
    netTotal: 250000,
    liquidNetTotal: 0,
    unrealizedGains: 0,
    estimatedTaxes: 0,
    liquidEstimatedTaxes: 0,
    portfolioTER: 0,
    annualPortfolioCost: 0,
    annualStampDuty: 0,
    ...overrides,
  });

  it('prints the hero of a negative value with the typographic minus', () => {
    render(<OverviewAnimatedCurrency value={-1200} animateOnMount={false} />);
    expect(plain(document.body.textContent)).toBe('−1200,00 €');
  });

  it("prints Sintesi's «Liquidità» row of a negative cash with the typographic minus", () => {
    render(<SintesiTile metrics={metrics({ cashNetWorth: -1200 })} hasCostBasisTracking={false} />);
    expect(plain(screen.getByText('Liquidità').nextElementSibling?.firstElementChild?.textContent ?? null)).toBe('−1200,00 €');
  });

  it("prints the year's chip at zero as «0,00%», without a sign", () => {
    render(<VariationChip value={0} percentage={0} caption="da inizio anno" />);
    expect(plain(document.body.textContent)).toContain('(0,00%)');
    expect(plain(document.body.textContent)).not.toContain('(+0,00%)');
  });

  it("prints the year's chip of a negative percentage with the typographic minus", () => {
    render(<VariationChip value={-300} percentage={-1.5} caption="da inizio anno" />);
    const chip = within(document.body);
    expect(plain(chip.getByText(/\(/).textContent)).toContain('(−1,50%)');
  });
});

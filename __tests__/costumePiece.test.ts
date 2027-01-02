/**
 * What a costume's piece on the Panoramica reads (`lib/utils/costumePiece.ts`, DESIGN.md → The Costume Rule): the gate every
 * piece shares, and the resource bar's four figures, each the text a tile prints for the same quantity. Invented, round figures.
 *
 * Falsified on 2026-11-22, one at a time, on `selectResourceBar`: `decimals: 0` on «Patrimonio» → the identity with the
 * hero's text red. On 2027-01-01, when the gate became every piece's: `>= 0` in `hasCostumePiece` → the total at zero red;
 * a static import of the verdict's builder → the module's case red.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));

import { COSTUME_THEMES } from '@/lib/constants/colorTheme';
import { hasCostumePiece, selectResourceBar } from '@/lib/utils/costumePiece';
import { selectOverviewStrip } from '@/lib/utils/overviewSummary';
import { cachedFormatCurrencyEUR, formatEuroMinus, formatSignedPercentIt, withTypographicMinus } from '@/lib/utils/formatters';
import { narrativeToText } from '@/lib/utils/overviewNarrative';
import { formatStripFigure, type StripFigure } from '@/lib/utils/verdictStrip';
import type { DashboardOverviewExpenseStats, DashboardOverviewPayload } from '@/types/dashboardOverview';
import { overviewPayload } from './overviewFixtures';
import { staticFilesOf } from './staticImportGraph';

const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');
const cellText = (figure: StripFigure) => plain(narrativeToText([formatStripFigure(figure)!]));

const STATS = overviewPayload().expenseStats!;
const makeOverview = (overrides: Partial<DashboardOverviewPayload> = {}): DashboardOverviewPayload => ({ ...overviewPayload(), ...overrides });

const THIS_MONTH = { isThisMonth: true, inMonth: 'questo mese', ofMonth: 'questo mese', inYear: 'da inizio anno' };
const LAST_MONTH = { isThisMonth: false, inMonth: 'a dicembre', ofMonth: 'dicembre', inYear: 'nel 2026' };

describe('selectResourceBar', () => {
  const bar = (overrides: Partial<DashboardOverviewPayload> = {}, metrics: Partial<DashboardOverviewPayload['metrics']> = {}) =>
    selectResourceBar(makeOverview({ metrics: { ...makeOverview().metrics, totalValue: 250000, cashNetWorth: 25000, ...metrics }, ...overrides }), THIS_MONTH);
  const savings = (net: number): DashboardOverviewExpenseStats => ({ ...STATS, currentMonth: { ...STATS.currentMonth, net } });
  const yearly = (percentage: number) => ({ monthly: { value: 3000, percentage: 1.6 }, yearly: { value: 15000, percentage } });
  const cells = (figures: ReturnType<typeof selectResourceBar>) => figures.map((figure) => cellText(figure as StripFigure));
  // What each tile's own formatter prints: the hero's and Sintesi's form, the Cashflow tile's, the year's chip.
  const heroText = (value: number) => plain(withTypographicMinus(value, cachedFormatCurrencyEUR(Math.abs(value))));

  it('prints the four figures in the order of the bar, with the invented figures of the spec', () => {
    const figures = bar({ expenseStats: savings(900), variations: yearly(6.4) });
    expect(figures.map((figure) => figure.label)).toEqual(['Patrimonio', 'Liquidità', 'Risparmio', 'Da inizio anno']);
    expect(cells(figures)).toEqual(['250.000,00 €', '25.000,00 €', '900 €', '+6,40%']);
  });

  it("repeats each tile's text: the hero, the Sintesi row, the Cashflow figure and the year's chip", () => {
    const figures = bar({ expenseStats: savings(900), variations: yearly(6.4) });
    expect(cells(figures)).toEqual([heroText(250000), heroText(25000), plain(formatEuroMinus(900)), plain(formatSignedPercentIt(6.4, 2))]);
  });

  it('prints a negative liquidity with the typographic minus, as the Sintesi row does', () => {
    const figures = bar({}, { cashNetWorth: -1200 });
    expect(cells(figures)[1]).toBe('−1200,00 €');
    expect(cells(figures)[1]).toBe(heroText(-1200));
  });

  it('prints a year at zero as «0,00%», in the cell and in the chip', () => {
    const figures = bar({ variations: yearly(0) });
    expect(cells(figures)[3]).toBe('0,00%');
    expect(cells(figures)[3]).toBe(plain(formatSignedPercentIt(0, 2)));
  });

  it('prints a negative saving as «−1200 €» (Intl groups from five digits), uncoloured', () => {
    const figures = bar({ expenseStats: savings(-1200) });
    expect(cells(figures)[2]).toBe('−1200 €');
    expect(cells(figures)[2]).toBe(plain(formatEuroMinus(-1200)));
    expect(formatStripFigure(figures[2] as StripFigure)).not.toHaveProperty('sign');
  });

  it('names the reason of a figure it cannot measure, never a zero', () => {
    const figures = bar({ expenseStats: null, variations: { monthly: null, yearly: null } });
    expect(figures[2]).toMatchObject({ value: null, reason: 'nessun movimento nel mese' });
    expect(figures[3]).toMatchObject({ value: null, reason: "nessuno snapshot da cui contare l'anno" });
    expect(bar({ variations: { monthly: null, yearly: { value: 1e9, percentage: null } } })[3]).toMatchObject({ value: null, reason: "l'anno parte da sotto zero" });
    expect(figures[3].reason).toBe(selectOverviewStrip(makeOverview({ variations: { monthly: null, yearly: null } }), THIS_MONTH)[1].reason);
  });

  it('is absent with no asset, and with a total at or below zero (Sintesi prints no rows there)', () => {
    expect(selectResourceBar(makeOverview({ flags: { ...makeOverview().flags, assetCount: 0 } }), THIS_MONTH)).toEqual([]);
    expect(bar({}, { totalValue: -5000 })).toEqual([]);
    expect(bar({}, { totalValue: 0 })).toEqual([]);
  });

  // Seen red (2026-12-30) with the label left at «da inizio anno».
  it('names the year of a payload restored from last month', () => {
    expect(selectResourceBar(makeOverview(), LAST_MONTH)[3].label).toBe('Nel 2026');
  });
});

describe('hasCostumePiece', () => {
  const withTotal = (totalValue: number, assetCount: number) => makeOverview({ metrics: { ...makeOverview().metrics, totalValue }, flags: { ...makeOverview().flags, assetCount } });

  it.each([
    ['an asset and a total above zero', 1000, 1, true],
    ['no asset', 1000, 0, false],
    ['a total of zero', 0, 1, false],
    ['a total below zero', -5000, 1, false],
  ])('should answer for %s, and the bar with it', (_case, totalValue, assetCount, expected) => {
    const overview = withTotal(totalValue, assetCount);
    expect(hasCostumePiece(overview)).toBe(expected);
    expect(selectResourceBar(overview, THIS_MONTH)).toHaveLength(expected ? 4 : 0);
  });
});

// Whoever wears the costume fetches its chunk on every page, the access pages included.
describe('the modules a costume brings with it', () => {
  it('should be neither the Panoramica’s summary, nor a verdict’s builder, nor the tile', () => {
    expect(staticFilesOf('components/costumes/orbita.tsx')).toContain('lib/utils/costumePiece.ts');
    // What the root layout already brings to every page weighs nothing here (the two account contexts).
    const everywhere = new Set(staticFilesOf('app/layout.tsx'));
    for (const costume of COSTUME_THEMES) {
      const files = staticFilesOf(`components/costumes/${costume}.tsx`).filter((file) => !everywhere.has(file));
      expect(files.filter((file) => /Narrative\.ts$|overviewSummary|components\/ui\/tile\.tsx|contexts\/|lib\/services\//.test(file)), costume).toEqual([]);
    }
  });
});

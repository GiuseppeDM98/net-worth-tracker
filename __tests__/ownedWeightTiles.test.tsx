/**
 * The weight of a list by asset, as three surfaces print it (owner, 2026-12-28; lib/utils/ownedWeight.ts):
 * a share of what is owned, «debito» for a debt, and the words that count the rows. Patrimonio's own is
 * strumentiTile.test.tsx. Beside them the PDF's sections drawn for real: a figure nobody measured says so. Invented figures: a house of 200.000 with a mortgage of 150.000, a fund of 100.000.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { MonthlySnapshot } from '@/types/assets';
import type { CashflowData, FireData, HistoryData, PerformanceData, PortfolioData, SummaryData } from '@/types/pdf';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@react-pdf/renderer', () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { View: Pass, Text: Pass, Page: Pass, Document: Pass, Svg: Pass, Path: Pass, Rect: Pass, Line: Pass, Circle: Pass, G: Pass, StyleSheet: { create: (styles: unknown) => styles }, Font: { register: () => {}, registerHyphenationCallback: () => {} } };
});

import { AssetPrincipaliTile } from '@/components/dashboard/overview/AssetPrincipaliTile';
import { ValoreStrumentoTile } from '@/components/history/tiles/ValoreStrumentoTile';
import { SummarySection } from '@/components/pdf/sections/SummarySection';
import { CashflowSection } from '@/components/pdf/sections/CashflowSection';
import { FireSection } from '@/components/pdf/sections/FireSection';
import { HistorySection } from '@/components/pdf/sections/HistorySection';
import { PerformanceSection } from '@/components/pdf/sections/PerformanceSection';
import { PortfolioSection } from '@/components/pdf/sections/PortfolioSection';
import { buildMonthAssetBreakdown, summarizeSelection } from '@/lib/utils/snapshotAssetBreakdown';
import { describeMonthBreakdown } from '@/lib/utils/storicoNarrative';

afterEach(cleanup);
const plain = (text: string | null) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ');

describe('Storico › Valore per strumento', () => {
  const row = (assetId: string, totalValue: number) => ({ assetId, ticker: '', name: assetId, quantity: 1, price: totalValue, totalValue });
  const month = { userId: 'u1', year: 2026, month: 7, totalNetWorth: 150000, byAsset: [row('Casa', 200000), row('Mutuo', -150000), row('Fondo', 100000)] } as unknown as MonthlySnapshot;
  const breakdown = buildMonthAssetBreakdown([month], '2026-7')!;
  const textWith = (ticked: string[]) => {
    const selected = new Set(ticked);
    const { container } = render(
      <ValoreStrumentoTile
        months={[breakdown.month]} reading={describeMonthBreakdown(breakdown)} activeMonthKey="2026-7" onMonthChange={() => {}} breakdown={breakdown} displayTickerByAssetId={new Map()}
        selectedAssetIds={selected} onToggleAsset={() => {}} onToggleAllInMonth={() => {}} selection={summarizeSelection(breakdown, selected)} trend={[]}
      />,
    );
    return plain(container.textContent);
  };

  it('reads «debito» for the mortgage and weighs the house on what was owned', () => {
    const text = textWith([]);
    expect(text).toContain('su 2 voci e 1 debito');
    expect(text).toContain('66,7%');
    // The two cells of the mortgage's share (the column, and folded under the value), and nothing else in its row.
    const row = [...document.querySelectorAll('tr')].find((tr) => tr.textContent?.includes('Mutuo'))!;
    expect(plain(row.textContent).match(/debito/g)).toHaveLength(2);
    expect(row.textContent).not.toContain('%');
  });

  it('says the same of a selection', () => {
    expect(textWith(['Casa'])).toContain('66,7% di ciò che possedevi a luglio 2026');
    cleanup();
    expect(textWith(['Casa', 'Mutuo'])).toMatch(/2 righe.*al netto dei debiti/);
    cleanup();
    expect(textWith(['Mutuo'])).toMatch(/1 riga.*debito/);
  });

  it('names the debts alone in a month without anything owned', () => {
    const debts = buildMonthAssetBreakdown([{ ...month, totalNetWorth: -150000, byAsset: [row('Mutuo', -150000), row('Conto', 0)] } as unknown as MonthlySnapshot], '2026-7')!;
    expect(plain(describeMonthBreakdown(debts)!.map((s) => s.text).join(''))).toContain('su 1 debito;');
  });
});

describe('Panoramica › Asset principali', () => {
  const asset = (id: string, totalValue: number, portfolioPercent: number | null) => ({ id, name: id, assetType: 'etf', assetClass: 'equity', totalValue, portfolioPercent, returnPercent: null });
  it('names the base of the weight, and prints a debt as one', () => {
    const { container } = render(<AssetPrincipaliTile topAssets={[asset('Fondo', 100000, 100), asset('Prestito', -40000, null)]} assetCount={2} />);
    expect(plain(container.textContent)).toContain('Il peso è la quota di ciò che possiedi: debiti esclusi, immobili al netto del mutuo.');
    expect(plain(container.textContent)).toMatch(/Prestito.*-40.000 €debito/);
  });
});

describe('PDF › Riepilogo', () => {
  const summary = {
    totalNetWorth: 50000, liquidNetWorth: 12300, holdings: { instruments: 1, accounts: 0, loans: 1 }, topAssetClass: 'Immobiliare', weightedTER: null, unrealizedGains: null,
    allocationScore: null, fireProgress: null, incomeToExpenseRatio: null, generatedAt: new Date(2026, 6, 15, 12), sectionsIncluded: ['Riepilogo'],
    dataCompleteness: { snapshotCount: 3, assetCount: 2, expenseCount: null },
  } as SummaryData;
  const textOf = (data: SummaryData) => plain(renderToStaticMarkup(<SummarySection data={data} reportScope="luglio" />).replace(/<[^>]+>/g, '|'));

  it('says why a figure is not there, never a measure nobody made', () => {
    const text = textOf(summary);
    expect(text).not.toMatch(/100 \/ 100|0,0%|0,00|N\/A|\+0/);
    for (const why of ['sezione FIRE non inclusa', 'sezione Cashflow non inclusa', 'nessuna quota da confrontare con un obiettivo', 'nessuna posizione con un prezzo di carico', 'nessuno strumento ha un TER', 'contati con la sezione Cashflow']) expect(text).toContain(why);
  });

  it('prints a measured zero, and the other reason with the section in', () => {
    const text = textOf({ ...summary, sectionsIncluded: ['Cashflow', 'FIRE', 'Riepilogo'], fireProgress: 0, unrealizedGains: 0, allocationScore: 50 });
    expect(text).toContain('0,0%');
    expect(text).toContain('50 / 100');
    expect(text).toContain('nessuna uscita, o entrate sotto zero');
  });
});

describe('PDF › Cashflow', () => {
  const data = { totalIncome: 2000, totalExpenses: 0.3, netCashflow: 2000, incomeToExpenseRatio: 0, byCategory: [], monthlyTrend: [], numberOfMonthsTracked: 1, averageMonthlySavings: 2000, windowMonths: ['2026-07'], historyFloorYear: null, scheduledCount: 0 } as unknown as CashflowData;
  const flat = (over: Partial<CashflowData>) => plain(renderToStaticMarkup(<CashflowSection data={{ ...data, ...over }} reportScope="luglio" />).replace(/<[^>]+>/g, '|'));

  it('declares what is in the calendar, and prints no minus on a zero', () => {
    expect(flat({})).not.toMatch(/calendario|−0 €|-0 €/);
    expect(flat({ scheduledCount: 12 })).toContain('12 movimenti già in calendario, con una data successiva a quella del report, non sono contati.');
    expect(flat({ scheduledCount: 1 })).toContain('Un movimento già in calendario');
    expect(flat({ totalIncome: 10, totalExpenses: 10.3, netCashflow: -0.3, averageMonthlySavings: -0.3 }).match(/.{30}[−-]0 €/)).toBeNull();
    // Nothing but instalments to come: they are recorded, and the section says so.
    const ahead = flat({ totalIncome: 0, totalExpenses: 0, netCashflow: 0, windowMonths: [], numberOfMonthsTracked: 0, scheduledCount: 1 });
    expect(ahead).toContain('Un movimento già in calendario');
    expect(ahead).toContain('ancora avvenuto');
    expect(ahead).toContain('nessun mese ancora trascorso');
    expect(ahead).not.toMatch(/registrato/);
  });
});

describe('PDF › FIRE', () => {
  it('states the three allowances on the FIRE number', () => {
    const data = { fireNumber: 1000000, currentNetWorth: 500000, progressToFI: 50, annualExpenses: 40000, annualIncome: 60000, cashflowBasis: { wholeYear: true, months: 12 }, safeWithdrawalRate: 4, yearsOfExpensesCovered: 12.5 } as unknown as FireData;
    const text = plain(renderToStaticMarkup(<FireSection data={data} reportScope="luglio" />).replace(/<[^>]+>/g, '|'));
    expect(text).toMatch(/Annuale\|+40.000 €[^]*Mensile\|+3333 €[^]*Giornaliera\|+110 €/);
  });
});

describe('PDF › Storico e Rendimenti', () => {
  const flat = (node: React.ReactElement) => plain(renderToStaticMarkup(node).replace(/<[^>]+>/g, '|'));

  it('prints the euro alone when there is no base for a percentage', () => {
    const point = (date: string, totalNetWorth: number) => ({ date, totalNetWorth, liquidNetWorth: 0, illiquidNetWorth: 0 });
    const data = { netWorthEvolution: [point('2026-01', -20000), point('2026-06', 10000)], assetClassEvolution: [], yoyComparison: [{ year: 2026, startValue: -20000, endValue: 10000, growth: 30000, growthPercent: null }], totalGrowth: null, totalGrowthAbsolute: 30000 } as unknown as HistoryData;
    const text = flat(<HistorySection data={data} reportScope="luglio" />);
    expect(text).toContain('Variazione del periodo');
    expect(text).not.toContain('0,0%');
  });

  it('says when the dividends were never counted', () => {
    const data = (dividendsTracked: boolean) => ({ metrics: { sharpeRatio: null, volatility: null, maxDrawdown: null, drawdownDuration: null, recoveryTime: null, numberOfMonths: 6, totalDividendIncome: 0, netCashFlow: 0, totalIncome: 0, totalExpenses: 0, flowSource: 'cashflow' }, periodLabel: 'YTD 2026', baseLabel: 'Base', dividendsTracked }) as unknown as PerformanceData;
    expect(flat(<PerformanceSection data={data(false)} reportScope="luglio" />)).toContain('nessuna categoria dei dividendi impostata');
    expect(flat(<PerformanceSection data={data(true)} reportScope="luglio" />)).toContain('lordi, nel periodo');
  });
});

describe('PDF › Patrimonio', () => {
  it('prints the weights and the counts of the page, a debt never among the main entries', () => {
    const line = (name: string, totalValue: number, weight: number | null) => ({ ticker: '', name, assetClass: 'equity', assetType: 'etf', quantity: 1, currentPrice: 1, totalValue, weight, isLiquid: true });
    const data = {
      assets: [line('Casa', 200000, 66.67), line('Fondo', 100000, 33.33), line('Mutuo', -150000, null)],
      holdings: { instruments: 2, accounts: 0, loans: 1 },
      totalValue: 150000, liquidValue: 100000, illiquidValue: 50000, weightedTER: 0, totalUnrealizedGains: 5000, totalUnrealizedGainsPercent: 12.5, annualCost: 0,
    } as PortfolioData;
    const text = plain(renderToStaticMarkup(<PortfolioSection data={data} reportScope="luglio" />).replace(/<[^>]+>/g, '|'));
    expect(text).toContain('2 strumenti e 1 prestito');
    expect(text).toContain('prime 2 di 2 per valore');
    expect(text).toContain('debito');
    expect(text).toContain('+12,50% sul prezzo di carico');
    expect(text).toContain('66,7%');
    expect(text.split('Mutuo').length - 1).toBe(1);
  });
});

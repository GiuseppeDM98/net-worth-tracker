/**
 * Patrimonio › Andamento at 1440 (components/assets/AndamentoTab.tsx and its matrix): what the reader
 * sees in each of the two measures, the three absences as three cells, the month in progress, the
 * year picker and the selected row. Invented instruments and round figures; the layout and the
 * Radix Select are mocked (a native select with the same props stands in).
 *
 * Each block was seen red with its mutation (2026-11-29): «Prezzo %» with no text in the cell, and
 * one rendering for the three absences; «Valore €» (the euro view coloured and net of the trades
 * since 2026-11-29) left uncoloured with the flows left in; `inProgress` on every month; the
 * selection by click only (no roving focus); «Storico» drawing the year's twelve columns.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { drawSeries } from '@/components/assets/AndamentoLine';
import { buildInstrumentLine } from '@/components/assets/andamentoLineModel';
import type { AndamentoRow } from '@/lib/utils/andamentoMatrix';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));
vi.mock('@/lib/hooks/useCompactLayout', () => ({ useCompactLayout: () => false }));
const navigation = vi.hoisted(() => ({ search: '', replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: navigation.replace }),
  usePathname: () => '/dashboard/assets',
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) => (
    <select aria-label="Anno" value={value} onChange={(event) => onValueChange(event.target.value)}>
      {children}
    </select>
  ),
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => <option value={value}>{children}</option>,
  SelectTrigger: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  SelectValue: () => null,
  SelectContent: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/lib/services/dailySnapshotService', () => ({ getDailySnapshotMonth: vi.fn(async () => null) }));
vi.mock('@/lib/services/pensionContributionReads', () => ({ getPensionContributions: vi.fn(async () => []) }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getPensionContributions } from '@/lib/services/pensionContributionReads';
import { AndamentoTab } from '@/components/assets/AndamentoTab';

type Row = MonthlySnapshot['byAsset'][number];

function asset(id: string, name: string, overrides: Partial<Asset> = {}): Asset {
  return {
    id, userId: 'u1', ticker: `${id.toUpperCase()}.MI`, name, type: 'etf', assetClass: 'equity', currency: 'EUR',
    quantity: 10, currentPrice: 100, lastPriceUpdate: new Date(0), createdAt: new Date(0), updatedAt: new Date(0),
    ...overrides,
  } as Asset;
}

function row(a: Asset, quantity: number, unit: number): Row {
  return { assetId: a.id, ticker: a.ticker, name: a.name, quantity, price: unit, totalValue: quantity * unit };
}

function snapshot(year: number, month: number, byAsset: Row[]): MonthlySnapshot {
  return {
    userId: 'u1', year, month, totalNetWorth: 0, liquidNetWorth: 0, illiquidNetWorth: 0,
    byAssetClass: {}, byAsset, assetAllocation: {}, createdAt: new Date(0),
  } as MonthlySnapshot;
}

const alfa = asset('alfa', 'ETF Alfa');
const beta = asset('beta', 'Azione Beta');
const gamma = asset('gamma', 'ETF Gamma');
const casa = asset('casa', 'Casa al mare', { type: 'realestate', assetClass: 'realestate', quantity: 1, currentPrice: 300000 });

// 2025: Gamma alone, sold before December. 2026, today March: Alfa 100 → 102 in January, bought more in
// February at the same price (the value rises, the price does not); Beta first held in February; the house.
const SNAPSHOTS: MonthlySnapshot[] = [
  snapshot(2025, 6, [row(gamma, 10, 50)]),
  snapshot(2025, 7, [row(gamma, 10, 55)]),
  snapshot(2025, 12, [row(alfa, 10, 100), row(casa, 1, 300000)]),
  snapshot(2026, 1, [row(alfa, 10, 102), row(casa, 1, 300000)]),
  snapshot(2026, 2, [row(alfa, 20, 102), row(beta, 5, 40), row(casa, 1, 300000)]),
  snapshot(2026, 3, [row(alfa, 20, 102), row(beta, 5, 40), row(casa, 1, 300000)]),
];
const TRADES = [
  { id: 't1', assetId: 'alfa', type: 'buy', date: new Date('2026-02-10T12:00:00'), isBaseline: false, quantity: 10, priceEur: 102 },
] as unknown as AssetTransaction[];

function query(data: MonthlySnapshot[]): UseQueryResult<MonthlySnapshot[]> {
  return { data, isLoading: false, isError: false, refetch: vi.fn() } as unknown as UseQueryResult<MonthlySnapshot[]>;
}

function renderTab(overrides: { trades?: AssetTransaction[] | null; today?: { year: number; month: number } } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
    <AndamentoTab
      assets={[alfa, beta, gamma, casa]}
      snapshotsQuery={query(SNAPSHOTS)}
      trades={overrides.trades === undefined ? TRADES : overrides.trades}
      performance={{}}
      today={overrides.today ?? { year: 2026, month: 3 }}
      ownerId={undefined}
    />
    </QueryClientProvider>,
  );
}

const matrixRegion = () => screen.getByRole('region', { name: /Matrice di Andamento/ });
/** The twelve month cells of the row whose name is `label`, as their blocks. */
function cellsOf(label: string): HTMLElement[] {
  const header = within(matrixRegion()).getByRole('button', { name: new RegExp(label) }).closest('tr') as HTMLElement;
  return [...header.querySelectorAll<HTMLElement>('td > span')].slice(0, 12);
}
function chooseMeasure(name: 'Prezzo %' | 'Valore €') {
  fireEvent.click(screen.getByRole('radio', { name }));
}

beforeEach(() => {
  window.localStorage.clear();
  navigation.search = '';
  navigation.replace.mockClear();
});

describe('Andamento — «Prezzo %»', () => {
  it('prints the change on the scale\'s fill and keeps the three absences apart', () => {
    renderTab();
    const alfaCells = cellsOf('ETF Alfa');
    expect(alfaCells[0].textContent).toBe('+2,0');
    expect(alfaCells[0].getAttribute('style') ?? '').toMatch(/background/);
    // The figure sits on a chip of the card's surface, never on the fill (AA on every theme, 2026-11-29).
    const chip = alfaCells[0].querySelector('.bg-card.text-foreground');
    expect(chip?.textContent).toBe('+2,0');
    // February holds a buy: the price is untouched, the trades are read aloud in the cell.
    expect(alfaCells[1].querySelector('.bg-card')?.textContent).toBe('0,0');
    expect(alfaCells[1].textContent).toMatch(/operazioni nel mese: Comprati 1020\s€/);
    // April: no snapshot yet — the muted surface, titled.
    expect(alfaCells[3].getAttribute('title')).toBe('nessuno snapshot');
    expect(alfaCells[3].textContent).toBe('');

    const betaCells = cellsOf('Azione Beta');
    // January: not held — nothing at all, no title.
    expect(betaCells[0].textContent).toBe('');
    expect(betaCells[0].getAttribute('title')).toBeNull();
    // February: held, no month before it — «—».
    expect(betaCells[1].textContent).toBe('—');
    expect(betaCells[1].getAttribute('title')).toBe('nessun mese prima');
  });

  it('gives a row without a market price its sentence, and the legend names «senza prezzo»', () => {
    renderTab();
    const house = within(matrixRegion()).getByRole('button', { name: /Casa al mare/ }).closest('tr') as HTMLElement;
    expect(house.textContent).toMatch(/Senza prezzo di mercato/);
    expect(screen.getByText('senza prezzo')).toBeTruthy();
  });
});

describe('Andamento — «Valore €»', () => {
  it('colours the gain net of the month\'s buy, marks the month with trades and shows the method note', async () => {
    renderTab();
    chooseMeasure('Valore €');
    const [january, february] = cellsOf('ETF Alfa');
    // January: 1000 → 1020 €, a +2% gain on the heat scale, on its chip.
    expect(january.textContent?.replace(/\s/g, ' ')).toBe('+20 €');
    expect(january.getAttribute('style') ?? '').toMatch(/positive/);
    expect(january.querySelector('.bg-card')?.textContent?.replace(/\s/g, ' ')).toBe('+20 €');
    // February: 1020 → 2040 € with 1020 € bought at 102 — the market did nothing.
    expect(february.textContent).toMatch(/•/);
    expect(february.textContent).toMatch(/^•0\s€/);
    expect(february.textContent).toMatch(/operazioni nel mese: Comprati 1020\s€/);
    // The net YTD keeps its sign token: 1000 → 2040 € with 1020 € bought is +20 €.
    expect(cellsOf('ETF Alfa')[0].closest('tr')?.querySelector('.text-positive')?.textContent?.replace(/\s/g, ' ')).toBe('+20 €');
    // The month's trades on hover, the app's tooltip: what was bought and the gross change the net comes from.
    fireEvent.focus(february);
    await waitFor(() => expect(document.querySelector('[data-month-trades]')).not.toBeNull());
    const tip = document.querySelector('[data-month-trades]')?.textContent ?? '';
    expect(tip).toMatch(/^Febbraio 2026/);
    expect(tip).toMatch(/Comprati 1020\s€/);
    expect(tip).toMatch(/Variazione lorda \+1020\s€/);
    expect(screen.getByText(/Al netto di acquisti e vendite/)).toBeTruthy();
    expect(screen.queryByText('senza prezzo')).toBeNull();
  });

  it('reads the gross change and says the ledger was not read when there are no trades', () => {
    renderTab({ trades: null });
    chooseMeasure('Valore €');
    const february = cellsOf('ETF Alfa')[1];
    expect(february.textContent?.replace(/\s/g, ' ')).toBe('+1020 €');
    expect(screen.getByText(/Operazioni non lette/)).toBeTruthy();
    // A figure that includes a purchase takes neither the scale nor a sign token (2026-11-29; seen red
    // with the cell styled on the gross change and the YTD toned by its sign).
    expect(february.getAttribute('style') ?? '').not.toMatch(/background/);
    expect(february.closest('tr')?.querySelector('.text-positive, .text-destructive')).toBeNull();
  });
});

describe('Andamento — the bounds of the price YTD', () => {
  // Seen red (2026-11-29) with `ytdBounds` returning null.
  it('says «da feb» under one first held in February and «da giu · fino a lug» under one held June to July, in «Prezzo %» only', () => {
    renderTab();
    const betaRow = () => within(matrixRegion()).getByRole('button', { name: /Azione Beta/ }).closest('tr') as HTMLElement;
    expect(betaRow().textContent).toMatch(/da feb/);
    chooseMeasure('Valore €');
    expect(betaRow().textContent).not.toMatch(/da feb/);
    chooseMeasure('Prezzo %');

    fireEvent.change(screen.getAllByLabelText('Anno')[0], { target: { value: '2025' } });
    const gammaRow = within(matrixRegion()).getByRole('button', { name: /ETF Gamma/ }).closest('tr') as HTMLElement;
    expect(gammaRow.textContent).toMatch(/da giu · fino a lug/);
  });
});

describe('Andamento — the line draws the measure on screen', () => {
  // Seen red (2026-11-29) with the line drawing `unitPrice` whatever the measure.
  it('draws the unit price in «Prezzo %», the value in «Valore €», and the value for a row with no market price', () => {
    const cell = { year: 2026, month: 1, snapshot: true, held: true, pricePct: 0, value: 1000, valueDelta: 0, valuePct: 0, unitPrice: 100, inProgress: false, grossValueDelta: 0, traded: false, boughtEur: 0, soldEur: 0, stale: false, incomplete: false };
    const archive = { reach: 'window', enabled: false, isPending: false, isError: false, days: [], firstMonth: null } as unknown as Parameters<typeof buildInstrumentLine>[2]['archive'];
    const line = (measure: 'price' | 'value', priced: boolean) =>
      buildInstrumentLine({ id: 'etf', priced, cells: [cell] } as unknown as AndamentoRow, measure, { period: 2026, todayIso: '2026-02-10', archive, grain: 'daily', trades: null });
    expect(line('price', true)).toMatchObject({ title: 'Prezzo unitario', note: null, points: [{ point: 100 }] });
    expect(line('value', true)).toMatchObject({ title: 'Valore', note: null, points: [{ point: 1000 }] });
    expect(line('price', false)).toMatchObject({ title: 'Valore', note: 'Senza prezzo di mercato: la linea è il valore.', points: [{ point: 1000 }] });
  });
});

describe('Andamento — the year', () => {
  it('reads «in corso» on the current month of the current year only, and rebuilds the rows per year', () => {
    renderTab();
    expect(within(matrixRegion()).getAllByText('in corso')).toHaveLength(1);
    expect(within(matrixRegion()).queryByRole('button', { name: /ETF Gamma/ })).toBeNull();

    fireEvent.change(screen.getAllByLabelText('Anno')[0], { target: { value: '2025' } });
    expect(within(matrixRegion()).queryByText('in corso')).toBeNull();
    expect(within(matrixRegion()).getByRole('button', { name: /ETF Gamma/ })).toBeTruthy();
    expect(within(matrixRegion()).queryByRole('button', { name: /Azione Beta/ })).toBeNull();
  });

  it('opens the newest year when the current one has no snapshot', () => {
    renderTab({ today: { year: 2027, month: 1 } });
    expect((screen.getAllByLabelText('Anno')[0] as HTMLSelectElement).value).toBe('2026');
    expect(within(matrixRegion()).queryByText('in corso')).toBeNull();
  });
});

describe('Andamento — «Storico»', () => {
  it('draws a column per month with a snapshot across the years, ends on «Da sempre» and writes the choice in the URL', () => {
    renderTab();
    fireEvent.change(screen.getAllByLabelText('Anno')[0], { target: { value: 'storico' } });

    const headers = within(matrixRegion()).getAllByRole('columnheader').map((th) => th.textContent ?? '');
    expect(headers.slice(1, 7)).toEqual(['Giu 25', 'Lug 25', 'Dic 25', 'Gen 26', 'Feb 26', 'Mar 26in corso']);
    expect(headers[7]).toBe('Da sempre %');
    expect(within(matrixRegion()).getByRole('button', { name: /ETF Gamma/ })).toBeTruthy();
    expect(navigation.replace).toHaveBeenCalledWith('/dashboard/assets?tab=andamento&anno=storico', { scroll: false });
    expect(screen.getByRole('heading', { name: /Da giugno 2025/ })).toBeTruthy();
  });

  it('opens on «Storico» from the URL', () => {
    navigation.search = 'tab=andamento&anno=storico';
    renderTab();
    expect((screen.getAllByLabelText('Anno')[0] as HTMLSelectElement).value).toBe('storico');
  });
});

describe('Andamento — the line marks the months with trades', () => {
  it('draws ▼ on a month that sold more than it bought, ▲ on a buy, a dot elsewhere', () => {
    const base = { year: 2026, snapshot: true, held: true, pricePct: 0, value: 1000, valueDelta: 0, valuePct: 0, unitPrice: 100, inProgress: false, grossValueDelta: 0, stale: false, incomplete: false };
    const cells = [
      { ...base, month: 1, traded: false, boughtEur: 0, soldEur: 0 },
      { ...base, month: 2, traded: true, boughtEur: 0, soldEur: 50_000 },
      { ...base, month: 3, traded: true, boughtEur: 1000, soldEur: 200 },
    ];
    const series = ['2026-01-31', '2026-02-28', '2026-03-31'].map((iso) => ({ iso, value: 100 }));
    const points = drawSeries(series, 'monthly', { history: false, cells });
    expect(points.map((p) => p.mark)).toEqual([null, 'sell', 'buy']);
    expect(points[1].trades).toMatch(/^Venduti 50\.000\s€$/);
    expect(points[2].trades).toMatch(/^Venduti 200\s€ · Comprati 1000\s€$/);
  });
});

describe('Andamento — the selected row', () => {
  it('selects the first priced row, and the keyboard moves the selection and the line', () => {
    renderTab();
    // The house is the largest row, first in the list — but it has no price to draw.
    const names = within(matrixRegion()).getAllByRole('button');
    expect(names[0].textContent).toMatch(/Casa al mare/);
    expect(names[1].closest('tr')?.getAttribute('aria-current')).toBe('true');
    expect(screen.getByRole('region', { name: 'Andamento di ETF Alfa' })).toBeTruthy();

    names[1].focus();
    fireEvent.keyDown(names[1], { key: 'ArrowDown' });
    const focused = document.activeElement as HTMLElement;
    expect(focused.textContent).toMatch(/Azione Beta/);
    fireEvent.click(focused);
    expect(focused.closest('tr')?.getAttribute('aria-current')).toBe('true');
    expect(names[1].closest('tr')?.getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('region', { name: 'Andamento di Azione Beta' })).toBeTruthy();
  });
});

// ─── A pension fund read net of its contributions (owner, 2026-11-30) ───
// Seen red with the stale month coloured, and with the contributions never read by the tab.
describe('Andamento — a pension fund net of its contributions', () => {
  const fondo = asset('fondo', 'Fondo Gamma', { type: 'pensionFund', assetClass: 'bonds', quantity: 1 });
  const FUND_SNAPSHOTS: MonthlySnapshot[] = [
    snapshot(2026, 1, [row(fondo, 1, 10_000), row(casa, 1, 300_000)]),
    snapshot(2026, 2, [row(fondo, 1, 10_450), row(casa, 1, 300_000)]),
    snapshot(2026, 3, [row(fondo, 1, 10_750), row(casa, 1, 300_000)]),
  ];
  const tfr = (month: number) => ({ id: `c${month}`, userId: 'u1', assetId: 'fondo', source: 'tfr', amount: 300, date: new Date(2026, month - 1, 10, 12), taxYear: 2026, deductible: false, createdAt: new Date(2026, month - 1, 10, 12) });

  async function renderFund() {
    vi.mocked(getPensionContributions).mockResolvedValue([tfr(2), tfr(3)] as never);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <AndamentoTab assets={[fondo, casa]} snapshotsQuery={query(FUND_SNAPSHOTS)} trades={[]} performance={{}} today={{ year: 2026, month: 3 }} ownerId="owner-1" />
      </QueryClientProvider>,
    );
    // The row is a plain value row until the contributions are read.
    await waitFor(() => expect(cellsOf('Fondo Gamma')[1].textContent).toBe('+1,5'));
  }

  it('draws a month with a statement as a coloured percent, a month moved by its contribution alone as «valore non aggiornato», uncoloured', async () => {
    await renderFund();
    const cells = cellsOf('Fondo Gamma');
    expect(cells[1].style.backgroundColor).not.toBe('');
    expect(cells[2].textContent).toContain('valore non aggiornato');
    expect(cells[2].getAttribute('title')).toBe('valore non aggiornato');
    expect(cells[2].style.backgroundColor).toBe('');
  });

  it('keeps «nessun prezzo di mercato» for the property', async () => {
    await renderFund();
    const house = within(matrixRegion()).getByRole('button', { name: /Casa al mare/ }).closest('tr') as HTMLElement;
    expect(house.textContent).toContain('Senza prezzo di mercato');
  });
});

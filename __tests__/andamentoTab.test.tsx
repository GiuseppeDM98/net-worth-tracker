/**
 * Patrimonio › Andamento (2026-11-30): the view switch «Strumenti» | «Classi», the line's two grains and
 * its captions, the window of the daily read, and the days of a past year and of «Storico» (2027-01-01). The
 * service of the daily archive and the compact layout are mocked — never the hook: the service's calls
 * are what the window and the period blocks assert. Invented, round figures; the Radix Select is a native one.
 *
 * Each block was seen red with its mutation (2026-11-30): the view not read from storage (the view switch); the tab
 * failing with the daily read, and `measure` passed straight for a row with no market price (the line's caption); `days`
 * = the day of the year alone (the window); the months before the archive's first asked for, the December before not asked, the months of a failed read still drawn (the period); `hasRest` taken off
 * `handleStripOpen` (the cell that opens «Il perché», 2026-12-23: the focus stayed on the cell).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider, type UseQueryResult } from '@tanstack/react-query';
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { DailySnapshotDay, DailySnapshotMonth } from '@/lib/utils/dailySnapshot';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));
const layout = vi.hoisted(() => ({ compact: false }));
vi.mock('@/lib/hooks/useCompactLayout', () => ({ useCompactLayout: () => layout.compact }));
const archive = vi.hoisted(() => ({ read: vi.fn(), first: vi.fn() }));
vi.mock('@/lib/services/dailySnapshotService', () => ({ getDailySnapshotMonth: archive.read, getFirstDailySnapshotMonth: archive.first }));
vi.mock('@/lib/services/pensionContributionReads', () => ({ getPensionContributions: vi.fn(async () => []) }));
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

const verdictOverride = vi.hoisted(() => ({ noPrice: false }));
vi.mock('@/lib/utils/andamentoNarrative', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/utils/andamentoNarrative')>();
  return {
    ...real,
    // Rows and no price: one line that stays whole, nothing behind «Il perché».
    buildAndamentoVerdict: (...args: Parameters<typeof real.buildAndamentoVerdict>) =>
      verdictOverride.noPrice
        ? real.buildAndamentoVerdict({ priced: 0, up: 0, down: 0, best: null, worst: null }, args[1], args[2], args[3])
        : real.buildAndamentoVerdict(...args),
  };
});

import { AndamentoTab } from '@/components/assets/AndamentoTab';

type Row = MonthlySnapshot['byAsset'][number];

function asset(id: string, name: string, overrides: Partial<Asset> = {}): Asset {
  return {
    id, userId: 'u1', ticker: id.toUpperCase(), name, type: 'etf', assetClass: 'equity', currency: 'EUR',
    quantity: 10, currentPrice: 100, lastPriceUpdate: new Date(0), createdAt: new Date(0), updatedAt: new Date(0),
    ...overrides,
  } as Asset;
}
const row = (a: Asset, quantity: number, unit: number): Row => ({ assetId: a.id, ticker: a.ticker, name: a.name, quantity, price: unit, totalValue: quantity * unit });
function snapshot(year: number, month: number, byAsset: Row[], byAssetClass: Record<string, number>): MonthlySnapshot {
  return { userId: 'u1', year, month, totalNetWorth: 0, liquidNetWorth: 0, illiquidNetWorth: 0, byAssetClass, byAsset, assetAllocation: {}, createdAt: new Date(0) } as MonthlySnapshot;
}

const alfa = asset('alfa', 'ETF Alfa');
const fondo = asset('fondo', 'Fondo Gamma', { type: 'pensionFund', assetClass: 'bonds', quantity: 1 });

/** Every month of 2026 (and December 2025): ETF Alfa 100 → grows, the fund beside it; classes 60/30/10 → equity gaining weight. */
function year2026(): MonthlySnapshot[] {
  const snapshots = [snapshot(2025, 12, [row(alfa, 10, 100), row(fondo, 1, 5000)], { equity: 60_000, bonds: 30_000, cash: 10_000 })];
  for (let month = 1; month <= 12; month++) {
    snapshots.push(snapshot(2026, month, [row(alfa, 10, 100 + month), row(fondo, 1, 5000 + month * 10)], { equity: 60_000 + month * 1000, bonds: 30_000, cash: 10_000 }));
  }
  return snapshots;
}

function query(data: MonthlySnapshot[]): UseQueryResult<MonthlySnapshot[]> {
  return { data, isLoading: false, isError: false, refetch: vi.fn() } as unknown as UseQueryResult<MonthlySnapshot[]>;
}

function renderTab(today: { year: number; month: number }, snapshotsQuery = query(year2026())) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = (
    <QueryClientProvider client={client}>
      <AndamentoTab assets={[alfa, fondo]} snapshotsQuery={snapshotsQuery} trades={[]} performance={{}} today={today} ownerId="owner-1" />
    </QueryClientProvider>
  );
  return { ...render(view), rerenderTab: () => render(view) };
}

const dayRow = (assets: DailySnapshotDay['assets'], iso: string): DailySnapshotDay => ({ netWorth: 100_000, liquid: 10_000, byClass: { equity: 60_000 + Number(iso.slice(8, 10)) * 1_000, bonds: 30_000, cash: 10_000 }, assets, at: `${iso}T20:00:00Z` });

/** Plants `count` consecutive days ending on `endIso` (a day each), ETF Alfa held on the last `heldDays` of them. */
function plantArchive(endIso: string, count: number, heldDays = count, extra: (back: number) => DailySnapshotDay['assets'] = () => ({})) {
  const months: Record<string, DailySnapshotMonth> = {};
  const end = new Date(`${endIso}T12:00:00Z`);
  for (let back = count - 1; back >= 0; back--) {
    const date = new Date(end.getTime() - back * 86_400_000);
    const iso = date.toISOString().slice(0, 10);
    const key = iso.slice(0, 7);
    const held = back < heldDays;
    months[key] ??= { userId: 'owner-1', month: key, days: {} };
    months[key].days[iso.slice(8, 10)] = dayRow(held ? { alfa: { q: 10, v: 1000 + (count - back) * 10 }, ...extra(back) } : {}, iso);
  }
  archive.read.mockImplementation(async (_owner: string, key: string) => months[key] ?? null);
  archive.first.mockResolvedValue(Object.keys(months).sort()[0] ?? null);
}

function setClock(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${iso}T11:00:00Z`));
}
const readKeys = () => [...new Set(archive.read.mock.calls.map((call) => call[1] as string))].sort();
const caption = () => document.querySelector('[data-line-caption]')?.textContent ?? null;

beforeEach(() => {
  window.localStorage.clear();
  navigation.search = '';
  layout.compact = false;
  verdictOverride.noPrice = false;
  archive.read.mockReset();
  archive.read.mockResolvedValue(null);
  archive.first.mockReset();
  archive.first.mockResolvedValue(null);
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('the view switch', () => {
  it('switches the matrix and the verdict; the choice survives a remount; each view keeps its selection', () => {
    const { unmount } = renderTab({ year: 2026, month: 3 });
    expect(screen.getByRole('region', { name: /Matrice di Andamento/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /Matrice delle classi/ })).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Classi' }));
    expect(screen.getByRole('region', { name: /Matrice delle classi/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /Matrice di Andamento/ })).toBeNull();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/il peso che si è mosso di più è/);

    // Selection of the classes' view: the second class.
    const classRegion = screen.getByRole('region', { name: /Matrice delle classi/ });
    fireEvent.click(within(classRegion).getByRole('button', { name: 'Obbligazioni' }));
    expect(within(classRegion).getByRole('button', { name: 'Obbligazioni' }).closest('tr')?.getAttribute('aria-current')).toBe('true');

    // The instruments' view keeps its own selection, and the classes' one is still there on the way back.
    fireEvent.click(screen.getByRole('radio', { name: 'Strumenti' }));
    const instruments = screen.getByRole('region', { name: /Matrice di Andamento/ });
    fireEvent.click(within(instruments).getByRole('button', { name: /Fondo Gamma/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Classi' }));
    const back = screen.getByRole('region', { name: /Matrice delle classi/ });
    expect(within(back).getByRole('button', { name: 'Obbligazioni' }).closest('tr')?.getAttribute('aria-current')).toBe('true');

    unmount();
    renderTab({ year: 2026, month: 3 });
    expect(screen.getByRole('region', { name: /Matrice delle classi/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Classi' }).getAttribute('aria-checked')).toBe('true');
  });
});

describe('the strip cell that opens «Il perché»', () => {
  const cell = () => within(screen.getByRole('list', { name: 'Le cifre del verdetto' })).getByRole('button', { name: /, apre il perché$/ });

  it('opens it when the verdict has a rest', () => {
    layout.compact = true;
    renderTab({ year: 2026, month: 3 });
    const perche = screen.getByRole('button', { name: /^Il perché/ });
    expect(perche.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(cell());
    expect(perche.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.id).not.toBe('and-verdetto');
  });

  it('hands the focus to the verdict when there is none', () => {
    layout.compact = true;
    verdictOverride.noPrice = true;
    renderTab({ year: 2026, month: 3 });
    expect(screen.getByText(/Guarda il Valore €\./)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Il perché/ })).toBeNull();
    fireEvent.click(cell());
    expect(document.activeElement?.id).toBe('and-verdetto');
  });
});

describe('the line\'s grain and its caption', () => {
  it('25 daily points: «Giornaliero dal …», the month so far as a percent in «Prezzo %» and as euro, operations included, in «Valore €»', async () => {
    setClock('2026-03-25');
    plantArchive('2026-03-25', 25);
    renderTab({ year: 2026, month: 3 });
    await waitFor(() => expect(caption()).toMatch(/^Giornaliero dal 1 mar/));
    expect(caption()).toMatch(/Da inizio mese: \+\d+,\d%/);
    expect(caption()).toMatch(/Escursione/);
    expect(caption()).not.toMatch(/operazioni comprese/);

    fireEvent.click(screen.getByRole('radio', { name: 'Valore €' }));
    await waitFor(() => expect(caption()).toMatch(/Da inizio mese: \+[\d.]+\s€.*operazioni comprese$/));
  });

  it('the read pending: the monthly line, no caption — a wait is not an absence', () => {
    setClock('2026-03-25');
    archive.read.mockImplementation(() => new Promise(() => {}));
    renderTab({ year: 2026, month: 3 });
    expect(caption()).toBeNull();
    expect(screen.getByRole('img', { name: /Prezzo unitario di ETF Alfa/ })).toBeTruthy();
  });

  it('an archive of 25 days and an instrument held for 5: monthly, with the count', async () => {
    setClock('2026-03-25');
    plantArchive('2026-03-25', 25, 5);
    renderTab({ year: 2026, month: 3 });
    await waitFor(() => expect(caption()).toBe("Mensile · 5 giorni nell'archivio per questa riga, ne servono 20"));
  });

  it('an empty archive says it has no days yet', async () => {
    setClock('2026-03-25');
    renderTab({ year: 2026, month: 3 });
    await waitFor(() => expect(caption()).toBe("Mensile · l'archivio giornaliero non ha ancora giorni"));
  });

  it('a failed read does not fail the tab: the monthly line, «non letto» and the notice', async () => {
    setClock('2026-03-25');
    archive.read.mockRejectedValue(new Error('denied'));
    renderTab({ year: 2026, month: 3 });
    await waitFor(() => expect(caption()).toBe('Mensile · archivio giornaliero non letto'));
    expect(screen.getByText(/Archivio giornaliero · lettura fallita/)).toBeTruthy();
    expect(screen.getByRole('region', { name: /Matrice di Andamento/ })).toBeTruthy();
  });

  it('a pension fund selected in «Prezzo %» draws its value under the title «Valore»', async () => {
    setClock('2026-03-25');
    renderTab({ year: 2026, month: 3 });
    fireEvent.click(within(screen.getByRole('region', { name: /Matrice di Andamento/ })).getByRole('button', { name: /Fondo Gamma/ }));
    const tile = screen.getByLabelText('Andamento di Fondo Gamma');
    expect(within(tile).getByText('Valore')).toBeTruthy();
    expect(within(tile).getByText('Senza prezzo di mercato: la linea è il valore.')).toBeTruthy();
    expect(within(tile).getByRole('img', { name: /^Valore di Fondo Gamma/ })).toBeTruthy();
  });
});

describe('the daily window', () => {
  it('compact layout: the months of the last 90 days', async () => {
    setClock('2026-03-25');
    layout.compact = true;
    renderTab({ year: 2026, month: 3 });
    await waitFor(() => expect(readKeys()).toEqual(['2025-12', '2026-01', '2026-02', '2026-03']));
  });

  it('1440 on 10 January: still 90 days, never ten days\'; on 1 July: from January', async () => {
    setClock('2026-01-10');
    renderTab({ year: 2026, month: 1 });
    await waitFor(() => expect(readKeys()).toEqual(['2025-10', '2025-11', '2025-12', '2026-01']));
    cleanup();
    archive.read.mockClear();
    setClock('2026-07-01');
    renderTab({ year: 2026, month: 7 });
    await waitFor(() => expect(readKeys()).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07']));
  });

  it('an opened row below desktop is titled «Ultimi 90 giorni» when its first point is 89 days back', async () => {
    setClock('2026-03-25');
    layout.compact = true;
    plantArchive('2026-03-25', 90);
    renderTab({ year: 2026, month: 3 });
    const item = document.querySelector('[data-andamento-row="alfa"]') as HTMLElement;
    fireEvent.click(within(item).getAllByRole('button')[0]);
    await waitFor(() => expect(within(item).getByText('Ultimi 90 giorni')).toBeTruthy());
  });
});

describe('the days of a past year and of «Storico» (owner, 2027-01-01)', () => {
  it('the service is not called while the snapshots load, whatever year the URL names', async () => {
    setClock('2026-03-12');
    navigation.search = 'tab=andamento&anno=2025';
    const loading = { ...query([]), data: undefined, isLoading: true } as unknown as UseQueryResult<MonthlySnapshot[]>;
    renderTab({ year: 2026, month: 3 }, loading);
    await Promise.resolve();
    expect(archive.read).not.toHaveBeenCalled();
    expect(archive.first).not.toHaveBeenCalled();
  });

  /** January 2027 with the archive since 12 November 2026: the owner's own case, on invented figures. */
  const january = [...year2026(), snapshot(2027, 1, [row(alfa, 10, 113), row(fondo, 1, 5130)], { equity: 73_000, bonds: 30_000, cash: 10_000 })];
  const open = (search: string, endIso = '2027-01-15', count = 65) => {
    setClock('2027-01-15');
    plantArchive(endIso, count);
    navigation.search = search;
    return renderTab({ year: 2027, month: 1 }, query(january));
  };
  const strips = (name: string) => [...within(screen.getByRole('region', { name: /Matrice/ })).getByRole('button', { name: new RegExp(`^${name}`) }).closest('tr')!.querySelectorAll('[data-day-strip]')];

  it('«Storico» reads from the archive\'s first month, and draws the months, then the days', async () => {
    open('anno=storico');
    await waitFor(() => expect(caption()).toMatch(/^Mensile fino a ott 2026, giornaliero dal 12 nov 2026 · Da inizio mese/));
    expect(readKeys()).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(screen.getByRole('img', { name: /Prezzo unitario di ETF Alfa: Dic 25 .*Ott 26 .*, 65 giorni, dal 12 nov 2026 .* al 15 gen 2027/ })).toBeTruthy();
    expect(strips('ETF Alfa').map((strip) => strip.querySelectorAll('[data-day]').length)).toEqual([19, 31, 15]);
    // 1 January is measured on 31 December.
    expect(strips('ETF Alfa')[2].querySelector('[data-day]')?.getAttribute('title')).toMatch(/^1 gen · \+/);
  });

  it('a past year ends on its 31 December, and its first day is measured on the December before, which the line leaves out', async () => {
    open('anno=2026');
    await waitFor(() => expect(caption()).toMatch(/^Mensile fino a ott 2026, giornaliero dal 12 nov 2026/));
    expect(readKeys()).toEqual(['2026-11', '2026-12']);
    expect(screen.getByRole('img', { name: /50 giorni, dal 12 nov 2026 .* al 31 dic 2026/ })).toBeTruthy();
    cleanup();
    archive.read.mockClear();

    setClock('2028-02-10');
    plantArchive('2028-02-10', 456);
    navigation.search = 'anno=2027';
    renderTab({ year: 2028, month: 2 }, query([...january, snapshot(2028, 2, [row(alfa, 10, 120)], { equity: 1 })]));
    await waitFor(() => expect(caption()).toMatch(/^Giornaliero dal 1 gen 2027/));
    expect(readKeys()[0]).toBe('2026-12');
    expect(readKeys().at(-1)).toBe('2027-12');
    expect(strips('ETF Alfa')[0].querySelector('[data-day]')?.getAttribute('title')).toMatch(/^1 gen · \+/);
  });

  it('a year gone before the archive reads no month, and says when the archive begins; the switch stays', async () => {
    open('anno=2025');
    await waitFor(() => expect(caption()).toBe("Mensile · l'archivio giornaliero comincia a novembre 2026"));
    expect(archive.read).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Mensile' })).toBeTruthy();
  });

  it('an empty archive reads no month either, and says so; the three states are three', async () => {
    setClock('2027-01-15');
    navigation.search = 'anno=storico';
    renderTab({ year: 2027, month: 1 }, query(january));
    expect(caption()).toBeNull();
    await waitFor(() => expect(caption()).toBe("Mensile · l'archivio giornaliero non ha ancora giorni"));
    expect(archive.read).not.toHaveBeenCalled();
  });

  it('a month that cannot be read: the monthly line, «non letto», the notice and no squares', async () => {
    setClock('2027-01-15');
    plantArchive('2027-01-15', 65);
    const answer = archive.read.getMockImplementation()!;
    archive.read.mockImplementation(async (owner: string, key: string) => {
      if (key === '2026-12') throw new Error('denied');
      return answer(owner, key);
    });
    navigation.search = 'anno=storico';
    renderTab({ year: 2027, month: 1 }, query(january));
    await waitFor(() => expect(caption()).toBe('Mensile · archivio giornaliero non letto'));
    expect(screen.getByText(/Archivio giornaliero · lettura fallita/)).toBeTruthy();
    expect(document.querySelector('[data-day-strip]')).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Giornaliero' })).toBeNull();
  });

  // Seen red with the first month's failure told as an empty archive.
  it('the archive that does not say its first month is a failed read, not an empty archive', async () => {
    setClock('2027-01-15');
    archive.first.mockRejectedValue(new Error('denied'));
    navigation.search = 'anno=storico';
    renderTab({ year: 2027, month: 1 }, query(january));
    await waitFor(() => expect(caption()).toBe('Mensile · archivio giornaliero non letto'));
    expect(screen.getByText(/Archivio giornaliero · lettura fallita/)).toBeTruthy();
    expect(archive.read).not.toHaveBeenCalled();
  });

  it('what has no market price draws its value, with its days from when it has them', async () => {
    setClock('2027-01-15');
    plantArchive('2027-01-15', 65, 65, (back): DailySnapshotDay['assets'] => (back < 15 ? { fondo: { q: 1, v: 5130 + (15 - back) * 10 } } : {}));
    navigation.search = 'anno=storico';
    renderTab({ year: 2027, month: 1 }, query(january));
    await waitFor(() => expect(caption()).toMatch(/giornaliero dal/));
    fireEvent.click(screen.getByRole('button', { name: /^Fondo Gamma/ }));
    expect(caption()).toMatch(/^Mensile fino a dic 2026, giornaliero dal 1 gen 2027.*operazioni comprese$/);
    expect(screen.getByText('Senza prezzo di mercato: la linea è il valore.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Valore €' }));
    expect(strips('Fondo Gamma').map((strip) => strip.querySelectorAll('[data-day]').length)).toEqual([15]);
  });

  it('a row none of whose days are in the archive says so; a class draws its weight with its days', async () => {
    open('anno=storico');
    await waitFor(() => expect(caption()).toMatch(/giornaliero dal/));
    fireEvent.click(screen.getByRole('button', { name: /^Fondo Gamma/ }));
    expect(caption()).toBe("Mensile · nessun giorno nell'archivio per questa riga");
    fireEvent.click(screen.getByRole('radio', { name: 'Classi' }));
    await waitFor(() => expect(caption()).toMatch(/^Mensile fino a ott 2026, giornaliero dal 12 nov 2026/));
    expect(strips('Azioni').length).toBe(3);
  });

  // Seen red with the squares built on the days without their breaks: the first day back read a month and a half as one day's move.
  it('sold and bought again: the first day back is grey, as the line starts again there', async () => {
    setClock('2027-01-15');
    plantArchive('2027-01-15', 65);
    const answer = archive.read.getMockImplementation()!;
    archive.read.mockImplementation(async (owner: string, key: string) => {
      const month = structuredClone(await answer(owner, key)) as DailySnapshotMonth | null;
      if (key === '2026-12' && month) for (const day of Object.values(month.days)) day.assets = {};
      return month;
    });
    navigation.search = 'anno=storico';
    renderTab({ year: 2027, month: 1 }, query(january));
    await waitFor(() => expect(strips('ETF Alfa').length).toBe(2));
    const back = strips('ETF Alfa')[1].querySelector('[data-day]')!;
    expect(back.getAttribute('title')).toBe('1 gen · variazione non misurabile');
    expect(back.getAttribute('data-day')).toBe('flat');
  });

  // Seen red with the classes' squares built on the days without their breaks.
  it('a whole month the archive lacks: a class\'s first day after it is not measured across', async () => {
    setClock('2027-01-15');
    plantArchive('2027-01-15', 65);
    const answer = archive.read.getMockImplementation()!;
    archive.read.mockImplementation(async (owner: string, key: string) => (key === '2026-12' ? null : answer(owner, key)));
    navigation.search = 'anno=storico';
    renderTab({ year: 2027, month: 1 }, query(january));
    fireEvent.click(screen.getByRole('radio', { name: 'Classi' }));
    await waitFor(() => expect(strips('Azioni').length).toBe(2));
    expect(strips('Azioni')[1].querySelector('[data-day]')?.getAttribute('title')).toBe('1 gen · variazione non misurabile');
  });

  it('a month with days and no snapshot is no column on «Storico»; a year has its twelve, and the days under the empty cell', async () => {
    const noDecember = query(january.filter((item) => !(item.year === 2026 && item.month === 12)));
    setClock('2027-01-15');
    plantArchive('2027-01-15', 65);
    navigation.search = 'anno=storico';
    renderTab({ year: 2027, month: 1 }, noDecember);
    await waitFor(() => expect(caption()).toMatch(/giornaliero dal/));
    expect(strips('ETF Alfa').length).toBe(2);
    expect(screen.getByRole('img', { name: /65 giorni, dal 12 nov 2026/ })).toBeTruthy();
    cleanup();
    navigation.search = 'anno=2026';
    renderTab({ year: 2027, month: 1 }, noDecember);
    await waitFor(() => expect(strips('ETF Alfa').length).toBe(2));
    const december = strips('ETF Alfa')[1];
    expect(december.querySelectorAll('[data-day]').length).toBe(31);
    expect(december.parentElement?.querySelector('[data-absence="snapshot"]')).toBeTruthy();
  });

  it('«Mensile» is the choice already remembered, and draws the months alone', async () => {
    window.localStorage.setItem('patrimonio.andamento.grana', 'monthly');
    open('anno=storico');
    await waitFor(() => expect(caption()).toBe('Mensile'));
    expect(screen.queryByRole('img', { name: /giorni, dal/ })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Giornaliero' }));
    expect(caption()).toMatch(/giornaliero dal/);
  });

  it('an opened row below desktop is titled by the period, not by a window of days', async () => {
    layout.compact = true;
    open('anno=storico');
    const item = document.querySelector('[data-andamento-row="alfa"]') as HTMLElement;
    fireEvent.click(within(item).getAllByRole('button')[0]);
    await waitFor(() => expect(within(item).getByText(/^Mensile fino a/)).toBeTruthy());
    expect(within(item).getByText('Storico')).toBeTruthy();
    expect(within(item).queryByText('Ultimi 90 giorni')).toBeNull();
  });
});

describe('«Raggruppa per classe» (owner, 2026-11-30)', () => {
  it('puts a closable header with the class chip over its instruments, in the matrix and in the phone\'s rows, remembered', () => {
    const { unmount } = renderTab({ year: 2026, month: 3 });
    expect(document.querySelector('[data-andamento-group]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Raggruppa per classe/ }));
    const headers = [...document.querySelectorAll('[data-andamento-group]')];
    expect(headers.map((h) => h.textContent)).toEqual(['Obbligazioni1 strumento', 'Azioni1 strumento']);

    // Closing a group hides its instruments, and only its.
    const region = screen.getByRole('region', { name: /Matrice di Andamento/ });
    expect(within(region).getByRole('button', { name: /ETF Alfa/ })).toBeTruthy();
    fireEvent.click(within(document.querySelector('[data-andamento-group="equity"]') as HTMLElement).getByRole('button'));
    expect(within(region).queryByRole('button', { name: /ETF Alfa/ })).toBeNull();
    expect(within(region).getByRole('button', { name: /Fondo Gamma/ })).toBeTruthy();
    unmount();

    // The choice is remembered; below desktop the rows get the same headers.
    layout.compact = true;
    renderTab({ year: 2026, month: 3 });
    expect([...document.querySelectorAll('[data-andamento-group]')].map((h) => h.textContent)).toEqual(['Obbligazioni1 strumento', 'Azioni1 strumento']);
    expect(document.querySelector('[data-andamento-row="alfa"]')).not.toBeNull();
    fireEvent.click(within(document.querySelector('[data-andamento-group="equity"]') as HTMLElement).getByRole('button'));
    expect(document.querySelector('[data-andamento-row="alfa"]')).toBeNull();
  });
});

describe('the days in the cells and the grain switch (owner, 2026-11-30)', () => {
  it('draws a square per archive day under the month\'s figure, red or green, and all in one strip', async () => {
    setClock('2026-03-25');
    plantArchive('2026-03-25', 25);
    renderTab({ year: 2026, month: 3 });
    await waitFor(() => expect(document.querySelector('[data-day-strip]')).not.toBeNull());
    const strip = document.querySelector('[data-day-strip]') as HTMLElement;
    expect(strip.querySelectorAll('[data-day]').length).toBe(25);
    // The price rises every planted day: green, but the first one, which has no day before it.
    expect(strip.querySelectorAll('[data-day="up"]').length).toBe(24);
    expect(strip.querySelector('[data-day]')?.getAttribute('title')).toBe('1 mar · primo giorno in archivio');
  });

  it('«Mensile» draws the months only and remembers it; «Giornaliero» brings the days back', async () => {
    setClock('2026-03-25');
    plantArchive('2026-03-25', 25);
    const { unmount } = renderTab({ year: 2026, month: 3 });
    await waitFor(() => expect(caption()).toMatch(/^Giornaliero dal/));
    expect(screen.getByRole('img', { name: /giorni, dal/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Mensile' }));
    expect(caption()).toBe('Mensile');
    // The line itself is the months', not the days under a «Mensile» caption.
    expect(screen.queryByRole('img', { name: /giorni, dal/ })).toBeNull();
    unmount();
    renderTab({ year: 2026, month: 3 });
    await waitFor(() => expect(caption()).toBe('Mensile'));
    fireEvent.click(screen.getByRole('radio', { name: 'Giornaliero' }));
    await waitFor(() => expect(caption()).toMatch(/^Giornaliero dal/));
  });

  it('a class\'s days are neutral: no red or green', async () => {
    setClock('2026-03-25');
    plantArchive('2026-03-25', 25);
    renderTab({ year: 2026, month: 3 });
    fireEvent.click(screen.getByRole('radio', { name: 'Classi' }));
    await waitFor(() => expect(document.querySelector('[data-day-strip]')).not.toBeNull());
    const html = [...document.querySelectorAll('[data-day-strip]')].map((el) => el.innerHTML).join('');
    expect(html).not.toMatch(/bg-positive|bg-destructive/);
  });
});

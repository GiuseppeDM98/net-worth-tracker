/**
 * The risk-free reference where the reader meets it (owner, 2026-12-07):
 *  - Rendimenti › Rischio: the aside names the rate the period read and where it came from — the BTP
 *    averaged over its months, the fixed value, or the fixed value because the BTP was not read — and
 *    «Come si calcola» shows the BTP over those months;
 *  - Impostazioni › Allocazione › Auto-calcolo: «BTP a 10 anni | Un mio valore»; on the BTP the
 *    formula's rate stands still until «Aggiorna» copies the last published yield into the draft.
 * Figures invented.
 */

import { useReducer } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));
// The method note's popover reads the costume scope from ColorThemeContext, whose module imports AuthContext.
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({ getUserPreferences: vi.fn(async () => ({})), setUserPreferences: vi.fn() }));

import { Tabs } from '@/components/ui/tabs';
import { RischioTile } from '@/components/performance/tiles/RischioTile';
import { RiskFreeTrend, type RiskFreeTrendPoint } from '@/components/performance/RiskFreeTrend';
import { AllocazioneTab } from '@/components/settings/tabs/AllocazioneTab';
import { DEFAULT_IDEAL_ALLOCATION } from '@/lib/constants/idealAllocation';
import { createSettingsDraft, settingsDraftReducer } from '@/lib/utils/settingsDraft';
import type { RiskFreeMonth } from '@/lib/utils/riskFreeRate';
import type { AssetAllocationSettings } from '@/types/assets';
import { FULL_PAGE_SETTINGS } from './fixtures/storedSettings';

const flat = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ');

const TILE = {
  reading: [{ text: 'Il rischio è pagato.' }],
  monthsMeasured: 4,
  volatility: 8,
  sharpeRatio: 1.1,
  sortinoRatio: 1.5,
  drawdown: null,
};

const TREND: RiskFreeTrendPoint[] = [
  { year: 2026, month: 6, rate: 3, carried: false },
  { year: 2026, month: 7, rate: 4, carried: false },
  { year: 2026, month: 8, rate: 5, carried: false },
  { year: 2026, month: 9, rate: 5, carried: true },
];

function openNote() {
  fireEvent.click(screen.getByRole('button', { name: 'Come si calcola: Rischio' }));
  return screen.getByRole('dialog');
}

describe('RischioTile — the risk-free rate of the period', () => {
  it('on the BTP: the aside says «BTP medio», the note the method, the series and the months carried', () => {
    const { container } = render(<RischioTile {...TILE} riskFreeRate={4.25} riskFreeSource="btp10y" riskFreeCarriedMonths={1} riskFreeTrend={TREND} />);
    expect(flat(container.textContent)).toContain('4 mesi · BTP medio 4,25%');
    expect(flat(container.textContent)).not.toContain('RF');

    const note = openNote();
    expect(flat(note.textContent)).toContain('il rendimento medio del BTP a 10 anni nei mesi misurati (serie mensile della BCE)');
    expect(flat(note.textContent)).toContain("L'ultimo mese non è ancora pubblicato: vale l'ultimo rendimento noto.");
    const trend = note.querySelector('[data-risk-free-trend]');
    expect(trend).not.toBeNull();
    expect(flat(trend!.textContent)).toContain('3,00% – 5,00%');
  });

  it('on the fallback: the fixed rate, and both the aside and the note say the BTP was not read', () => {
    const { container } = render(<RischioTile {...TILE} riskFreeRate={2.5} riskFreeSource="fallback" riskFreeTrend={[]} />);
    expect(flat(container.textContent)).toContain('4 mesi · RF 2,5% · BTP non letto');

    const note = openNote();
    expect(flat(note.textContent)).toContain('Il rendimento del BTP non è stato letto: Sharpe e Sortino usano il valore fisso delle Impostazioni (RF)');
    expect(note.querySelector('[data-risk-free-trend]')).toBeNull();
  });

  it('on a fixed value, and on a payload that names no source: «RF», the method of before, no series', () => {
    const custom = render(<RischioTile {...TILE} riskFreeRate={2} riskFreeSource="custom" />);
    expect(flat(custom.container.textContent)).toContain('4 mesi · RF 2,0%');
    expect(flat(custom.container.textContent)).not.toContain('BTP');
    custom.unmount();

    const { container } = render(<RischioTile {...TILE} riskFreeRate={2} />);
    expect(flat(container.textContent)).toContain('4 mesi · RF 2,0%');
    const note = openNote();
    expect(flat(note.textContent)).toContain('Sharpe e Sortino usano il tasso privo di rischio (RF) delle Impostazioni');
    expect(note.querySelector('[data-risk-free-trend]')).toBeNull();
  });
});

describe('RiskFreeTrend', () => {
  it('names every month in a title, the carried ones as such, and prints the two ends', () => {
    const { container } = render(<RiskFreeTrend months={TREND} />);
    const titles = [...container.querySelectorAll('title')].map((title) => flat(title.textContent));
    expect(titles).toEqual(['giu 26: 3,00%', 'lug 26: 4,00%', 'ago 26: 5,00%', 'set 26: 5,00% (ultimo dato pubblicato)']);
    expect(container.querySelector('svg')!.getAttribute('aria-label')).toBe('Rendimento del BTP a 10 anni da giu 26 a set 26: 3,00% – 5,00%');
    expect(flat(container.textContent)).toContain('giu 26');
    expect(flat(container.textContent)).toContain('set 26');
    expect(container.querySelector('polyline')!.getAttribute('points')!.split(' ')).toHaveLength(4);
  });

  it('one month is a level across the plot, a flat series one figure, no month nothing', () => {
    const one = render(<RiskFreeTrend months={TREND.slice(0, 1)} />);
    expect(one.container.querySelector('polyline')!.getAttribute('points')).toBe('0,20 100,20');
    expect(flat(one.container.textContent)).toContain('3,00%');
    expect(flat(one.container.textContent)).not.toContain('–');
    one.unmount();

    expect(render(<RiskFreeTrend months={[]} />).container.innerHTML).toBe('');
  });
});

const OCTOBER: RiskFreeMonth = { year: 2026, month: 10, rate: 4.684 };
// 41 years, the formula on, 3,25% stored; the mode never chosen.
const ON_BTP: AssetAllocationSettings = { ...FULL_PAGE_SETTINGS, riskFreeMode: undefined, autoCalculateEquityBonds: true };

function Harness({ document, latestBtp }: { document: AssetAllocationSettings; latestBtp: RiskFreeMonth | null | undefined }) {
  const [draft, dispatch] = useReducer(settingsDraftReducer, undefined, () =>
    settingsDraftReducer(createSettingsDraft(), { type: 'reset', document, fallbackTargets: document.targets }),
  );
  return (
    <Tabs value="allocazione">
      <AllocazioneTab
        slice={draft.slices.allocazione}
        onChange={(patch) => dispatch({ type: 'allocazione/set', patch })}
        onClassChange={(assetClass, patch) => dispatch({ type: 'allocazione/setClass', assetClass, patch })}
        pendingFocus={null}
        onFocusConsumed={() => undefined}
        idealAllocation={DEFAULT_IDEAL_ALLOCATION}
        latestBtp={latestBtp}
      />
      <output data-testid="draft">{JSON.stringify({ rate: draft.slices.allocazione.riskFreeRate, mode: draft.slices.allocazione.riskFreeMode, equity: draft.slices.allocazione.classes.equity.targetPercentage })}</output>
    </Tabs>
  );
}

const draftOf = () => JSON.parse(screen.getByTestId('draft').textContent ?? '{}') as { rate?: number; mode: string; equity: number };

function autoCalcTile(): HTMLElement {
  let tile: HTMLElement = screen.getByText('Risk-free di riferimento');
  while (tile.parentElement && !within(tile).queryByRole('switch', { name: 'Calcolo automatico' })) tile = tile.parentElement;
  return tile;
}

const referenceSelect = () => within(autoCalcTile()).getByRole('combobox', { name: 'Risk-free di riferimento' });

/** Opens the Select and takes an option, the way a keyboard does (jsdom has no pointer capture). */
async function pickReference(label: string) {
  fireEvent.pointerDown(referenceSelect(), { button: 0, ctrlKey: false, pointerType: 'mouse' });
  const option = await screen.findByRole('option', { name: label });
  option.focus();
  fireEvent.keyDown(option, { key: 'Enter' });
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
}

describe('Impostazioni › Auto-calcolo — the risk-free reference', () => {
  beforeEach(() => {
    HTMLElement.prototype.hasPointerCapture ??= () => false;
    HTMLElement.prototype.releasePointerCapture ??= () => undefined;
    HTMLElement.prototype.scrollIntoView ??= () => undefined;
  });

  it('an account that never chose is on the BTP: no field, the stored rate standing, the BTP of now beside it', () => {
    render(<Harness document={ON_BTP} latestBtp={OCTOBER} />);
    const tile = autoCalcTile();

    expect(referenceSelect().textContent).toBe('BTP a 10 anni');
    expect(tile.querySelector('#riskFreeRate')).toBeNull();
    expect(flat(tile.querySelector('#riskFreeFormulaRate')!.textContent)).toBe('3,25%');
    expect(flat(tile.textContent)).toContain('BTP ora 4,68% (ottobre 2026)');
    expect(flat(tile.textContent)).toContain('Sharpe e Sortino di ogni periodo leggono il rendimento medio del BTP in quei mesi');
    // Nothing moved by itself: the draft still holds the stored rate.
    expect(draftOf().rate).toBe(3.25);
  });

  it('«Aggiorna» copies the last yield into the draft, the pair follows, and the button leaves', () => {
    render(<Harness document={ON_BTP} latestBtp={OCTOBER} />);
    const before = draftOf().equity;

    fireEvent.click(within(autoCalcTile()).getByRole('button', { name: 'Aggiorna il risk-free della formula al 4,68%' }));

    expect(draftOf().rate).toBe(4.68);
    expect(draftOf().equity).not.toBe(before);
    expect(flat(autoCalcTile().querySelector('#riskFreeFormulaRate')!.textContent)).toBe('4,68%');
    expect(within(autoCalcTile()).queryByRole('button', { name: /^Aggiorna il risk-free/ })).toBeNull();
  });

  it('«Un mio valore» brings the field back with the stored rate, and the reading says what it now measures', async () => {
    render(<Harness document={ON_BTP} latestBtp={OCTOBER} />);

    await pickReference('Un mio valore');
    expect(referenceSelect().textContent).toBe('Un mio valore');

    const tile = autoCalcTile();
    expect(draftOf().mode).toBe('custom');
    expect((tile.querySelector('#riskFreeRate') as HTMLInputElement).value).toBe('3.25');
    expect(tile.querySelector('#riskFreeFormulaRate')).toBeNull();
    expect(flat(tile.textContent)).toContain('Sharpe e Sortino leggono il tuo valore, lo stesso per ogni periodo');
    expect(within(tile).queryByRole('button', { name: /^Aggiorna il risk-free/ })).toBeNull();
  });

  it('a BTP that cannot be read, or is not read yet, offers nothing to copy', () => {
    const unread = render(<Harness document={ON_BTP} latestBtp={null} />);
    expect(flat(autoCalcTile().textContent)).toContain('Il rendimento del BTP non è leggibile ora: la formula resta sul valore salvato');
    expect(within(autoCalcTile()).queryByRole('button', { name: /^Aggiorna il risk-free/ })).toBeNull();
    unread.unmount();

    render(<Harness document={ON_BTP} latestBtp={undefined} />);
    expect(flat(autoCalcTile().textContent)).toContain('Resta fermo finché non lo aggiorni');
    expect(within(autoCalcTile()).queryByRole('button', { name: /^Aggiorna il risk-free/ })).toBeNull();
  });

  it('an account with no rate on the BTP shows a dash and can take the yield', () => {
    render(<Harness document={{ ...ON_BTP, riskFreeRate: undefined }} latestBtp={OCTOBER} />);
    expect(flat(autoCalcTile().querySelector('#riskFreeFormulaRate')!.textContent)).toBe('—');

    fireEvent.click(within(autoCalcTile()).getByRole('button', { name: 'Aggiorna il risk-free della formula al 4,68%' }));
    expect(draftOf().rate).toBe(4.68);
  });
});

/**
 * Allocazione › Accumulo, the strip cell that opens the verdict's «Il perché» (2026-12-23): it opens it when the
 * verdict has one, and hands the focus to the verdict when it has none. The reads are mocked at their hooks and the
 * tiles at their files (each has its own tests); the verdict and the strip are planted, the controller is real.
 *
 * Seen red with `hasRest` taken off `handleStripOpen` (the focus stayed on the cell).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PageVerdictModel } from '@/lib/utils/narrative';

const planted = vi.hoisted(() => ({ verdict: null as PageVerdictModel | null }));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => '/dashboard/allocation', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/hooks/useCompactLayout', () => ({ useCompactLayout: () => true }));
vi.mock('@/lib/hooks/useOpenAccumuloPlan', () => ({
  useOpenAccumuloPlan: () => ({ plansQuery: { data: [], isLoading: false, isError: false, refetch: vi.fn() }, plan: null, today: new Date('2026-12-15T12:00:00'), currentIndex: 0 }),
}));
vi.mock('@/lib/hooks/useModelPortfolio', () => ({ useModelPortfolio: () => ({ data: null, isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useAssetTransactions', () => ({ useAssetTransactions: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/lib/services/assetService', () => ({ calculateAssetValue: () => 0 }));
vi.mock('@/lib/services/assetAllocationService', () => ({ compareAllocations: () => ({ byAssetClass: {}, bySubCategory: {}, bySpecificAsset: {}, totalValue: 0, marketValue: 0 }) }));
vi.mock('@/components/allocation/tiles/AccumuloVuotoTile', () => ({ AccumuloVuotoTile: () => null, COMPOSITION_ANCHOR_ID: 'composizione' }));
vi.mock('@/components/allocation/tiles/PortafoglioModelloTile', () => ({ PortafoglioModelloTile: () => null }));
vi.mock('@/components/allocation/tiles/ObiettiviTile', () => ({ ObiettiviTile: () => null }));
vi.mock('@/lib/utils/accumulationNarrative', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils/accumulationNarrative')>()),
  describeAccumuloVerdict: () => planted.verdict,
}));
vi.mock('@/lib/utils/accumuloSummary', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils/accumuloSummary')>()),
  selectAccumuloStrip: () => [{ label: 'Azioni sopra', value: 3, format: 'pp', tone: 'neutral', opens: 'perche' }],
}));

import { AccumuloTab } from '@/components/allocation/AccumuloTab';

const renderTab = () =>
  render(
    <AccumuloTab
      ownerId="owner-1"
      allAssets={[]}
      targets={null}
      hasTargets={false}
      band={{ mode: 'relative', value: 20 } as never}
      targetLeverageRatio={1}
      idealAllocation={null}
      onAssetsChanged={vi.fn()}
      reviewByIso={null}
      settings={null}
      goals={[]}
    />,
  );
const pressCell = () => fireEvent.click(screen.getByRole('button', { name: /, apre il perché$/ }));

beforeEach(() => localStorage.clear());

describe('the strip cell that opens «Il perché»', () => {
  it('opens it when the verdict has a rest', () => {
    planted.verdict = { headline: 'Il piano è in corso', tone: 'neutral', sentence: [{ text: 'Prima frase. ' }, { text: 'Il rientro.' }], leadLength: 1, restLabel: 'il rientro nella banda' };
    renderTab();
    const perche = screen.getByRole('button', { name: /^Il perché/ });
    expect(perche.getAttribute('aria-expanded')).toBe('false');
    pressCell();
    expect(perche.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.id).not.toBe('acc-verdetto');
  });

  // Seen red on 2026-12-24 with `hasRest` read from the builder's verdict instead of the composed one.
  it('opens it when only the composition sends the sentence behind it', () => {
    // The strip prints the sentence's one figure: the builder has no cut, the page has.
    planted.verdict = { headline: 'Il piano è in corso', tone: 'neutral', sentence: [{ text: 'Le azioni sono ' }, { text: '3,0 pp', mono: true }, { text: ' sopra.' }], titleOnlyRestLabel: 'quanto hai investito' };
    renderTab();
    const perche = screen.getByRole('button', { name: 'Il perché · quanto hai investito' });
    pressCell();
    expect(perche.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.id).not.toBe('acc-verdetto');
  });

  it('hands the focus to the verdict when there is none', () => {
    planted.verdict = { headline: 'Il piano è in corso', tone: 'neutral', sentence: [{ text: 'Investiti finora ' }, { text: '2500 €', mono: true }, { text: '.' }] };
    renderTab();
    expect(screen.queryByRole('button', { name: /^Il perché/ })).toBeNull();
    pressCell();
    expect(document.activeElement?.id).toBe('acc-verdetto');
  });
});

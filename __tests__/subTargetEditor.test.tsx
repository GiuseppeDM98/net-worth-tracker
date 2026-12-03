/**
 * «Ticker o ISIN» in Impostazioni › Allocazione › Target per classe (2026-11-23): the field sits on
 * the LEAF of the targets and moves with it, the help line stands once per open class, the text is
 * upper-cased on blur. The class editor is mounted over a live draft, as the tab does.
 *
 * Mutation seen red (2026-12-02): the field left on the sub-category while it tracks specific assets.
 */
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { AllocationClassEditor } from '@/components/settings/allocation/AllocationClassEditor';
import type { AssetClassDraft, SubTargetDraft } from '@/lib/utils/settingsDraft';
import type { AssetClass } from '@/types/assets';

const sub = (name: string, overrides: Partial<SubTargetDraft> = {}): SubTargetDraft => ({
  name, percentage: 50, specificAssetsEnabled: false, specificAssets: [], instrument: '', expanded: false, ...overrides,
});
const draftOf = (overrides: Partial<AssetClassDraft> = {}): AssetClassDraft => ({
  targetPercentage: 60, subCategoryEnabled: false, categories: [], subTargets: [], instrument: '', expanded: true, ...overrides,
});

function Host({ assetClass = 'equity', initial }: { assetClass?: AssetClass; initial: AssetClassDraft }) {
  const [draft, setDraft] = useState(initial);
  return <AllocationClassEditor assetClass={assetClass} draft={draft} isAutoCalculated={false} onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))} />;
}

const help = () => screen.queryAllByText(/^Facoltativo: lo strumento che vuoi qui/);
const codeFields = () => screen.queryAllByLabelText(/^Ticker o ISIN/).map((field) => field.id);

describe('the «Ticker o ISIN» field', () => {
  it('is the class’s own while it has no subcategories, and upper-cases on blur', () => {
    render(<Host initial={draftOf()} />);
    const field = screen.getByLabelText<HTMLInputElement>('Ticker o ISIN');
    expect(field.maxLength).toBe(20);
    fireEvent.change(field, { target: { value: ' alfa.mi ' } });
    fireEvent.blur(field);
    expect(field.value).toBe('ALFA.MI');
    expect(help()).toHaveLength(1);
  });

  it('leaves the class when its subcategories open, and the subcategory when its specific assets do', () => {
    render(<Host initial={draftOf({ subTargets: [sub('Tematici', { specificAssets: [{ name: 'Alfa', targetPercentage: 100, instrument: 'ALFA.MI' }], expanded: true }), sub('Mondo')] })} />);
    expect(codeFields()).toEqual(['target-equity-instrument']);

    fireEvent.click(screen.getByLabelText('Abilita sottocategorie'));
    // Listed by name: Mondo, then Tematici.
    expect(codeFields()).toEqual(['target-equity-sub-1-instrument', 'target-equity-sub-0-instrument']);
    expect(help()).toHaveLength(1);

    fireEvent.click(screen.getAllByLabelText('Traccia asset specifici')[1]);
    expect(codeFields()).toEqual(['target-equity-sub-1-instrument', 'target-equity-sub-0-asset-0-instrument']);
    expect(screen.getByLabelText<HTMLInputElement>('Ticker o ISIN di Alfa').value).toBe('ALFA.MI');
    expect(help()).toHaveLength(1);

    // With every row tracking specific assets the help follows the first field left.
    fireEvent.click(screen.getAllByLabelText('Traccia asset specifici')[0]);
    expect(codeFields()).toEqual(['target-equity-sub-0-asset-0-instrument']);
    expect(help()).toHaveLength(1);
  });

  it('is never on Liquidità, and not in the DOM while the class is closed', () => {
    const { unmount } = render(<Host assetClass="cash" initial={draftOf({ subCategoryEnabled: true, subTargets: [sub('Conto corrente', { percentage: 100 })] })} />);
    expect(codeFields()).toEqual([]);
    expect(help()).toHaveLength(0);
    unmount();
    render(<Host initial={draftOf({ expanded: false })} />);
    expect(codeFields()).toEqual([]);
  });
});

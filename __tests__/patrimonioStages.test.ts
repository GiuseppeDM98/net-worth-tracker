/**
 * The two stages of Patrimonio › Posizioni (lib/utils/patrimonioStages.ts, 2026-12): the verdict after
 * the assets and the overview, the grid after the other three reads; and when the whole
 * page, tab bar included, is a skeleton.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isPatrimonioWaiting, resolvePatrimonioStage, type PatrimonioReads } from '@/lib/utils/patrimonioStages';

const NOTHING_PENDING: PatrimonioReads = {
  loadingAssets: false,
  loadingOverview: false,
  loadingSnapshots: false,
  loadingLedgerMeta: false,
  loadingMortgage: false,
};
const FLAGS = Object.keys(NOTHING_PENDING) as (keyof PatrimonioReads)[];
const VERDICT_READS: readonly (keyof PatrimonioReads)[] = ['loadingAssets', 'loadingOverview'];

/** Every combination of the flags: the bits of the index. */
const COMBINATIONS: PatrimonioReads[] = Array.from({ length: 2 ** FLAGS.length }, (_, bits) =>
  FLAGS.reduce((reads, flag, position) => ({ ...reads, [flag]: Boolean(bits & (1 << position)) }), NOTHING_PENDING),
);

const pendingOf = (reads: PatrimonioReads) => FLAGS.filter((flag) => reads[flag]);
const named = (combinations: PatrimonioReads[]) => combinations.map((reads) => [pendingOf(reads).join(', ') || 'nothing', reads] as const);
const waitsForVerdict = (reads: PatrimonioReads) => VERDICT_READS.some((flag) => reads[flag]);

describe('resolvePatrimonioStage', () => {
  it.each(named(COMBINATIONS.filter(waitsForVerdict)))('waits whole while the assets or the overview load (loading: %s)', (_, reads) => {
    expect(resolvePatrimonioStage(reads)).toBe('loading');
  });

  it.each(named(COMBINATIONS.filter((reads) => !waitsForVerdict(reads) && pendingOf(reads).length > 0)))(
    'shows the verdict alone while another read is pending (loading: %s)',
    (_, reads) => {
      expect(resolvePatrimonioStage(reads)).toBe('verdict');
    },
  );

  it('shows the grid only with every read in', () => {
    expect(COMBINATIONS.filter((reads) => resolvePatrimonioStage(reads) === 'ready')).toEqual([NOTHING_PENDING]);
  });
});

describe('isPatrimonioWaiting', () => {
  it('on Posizioni is the first stage', () => {
    for (const reads of COMBINATIONS) expect(isPatrimonioWaiting('posizioni', reads)).toBe(resolvePatrimonioStage(reads) === 'loading');
  });

  it('on Andamento never waits for the overview or the instalments alone', () => {
    expect(isPatrimonioWaiting('andamento', { ...NOTHING_PENDING, loadingAssets: true })).toBe(true);
    expect(isPatrimonioWaiting('andamento', { ...NOTHING_PENDING, loadingOverview: true, loadingSnapshots: true })).toBe(true);
    expect(isPatrimonioWaiting('andamento', { ...NOTHING_PENDING, loadingOverview: true, loadingMortgage: true })).toBe(false);
  });

  // A press on «Andamento» beside the verdict: the bar just pressed stays, and the focus with it.
  it('never takes back a tab bar that Posizioni has already shown', () => {
    const shown = COMBINATIONS.filter((reads) => !isPatrimonioWaiting('posizioni', reads));
    expect(shown.filter((reads) => isPatrimonioWaiting('andamento', reads))).toEqual([]);
  });
});

/**
 * The page's wiring, read from the source: the rule above says nothing of a flag handed `false`, and
 * the browser can hold only a read sent apart from the others (e2e/patrimonio.stages.spec.ts).
 */
describe('app/dashboard/assets/page.tsx', () => {
  const page = readFileSync('app/dashboard/assets/page.tsx', 'utf8');

  it('hands the rule the loading flag of each query', () => {
    expect(page).toContain(
      'const reads = { loadingAssets, loadingOverview, loadingSnapshots, loadingLedgerMeta: isLedgerMetaLoading, loadingMortgage };',
    );
    for (const query of [
      /isLoading: loadingAssets, .*\} = assetsQuery/,
      /isLoading: readingOverview, .*\} = overviewQuery/,
      /const loadingOverview = readingOverview && overviewQuery\.errorUpdateCount === 0;/,
      /isLoading: loadingSnapshots \} = snapshotsQuery/,
      /isLoading: isLedgerMetaLoading, .*\} = useEnsureAssetLedger\(/,
      /isLoading: loadingMortgage,[\s\S]{0,60}\} = mortgageQuery/,
    ])
      expect(page).toMatch(query);
  });

  // The browser holds it too (e2e/patrimonio.stages.spec.ts): shown first, the notice pushed the skeleton down.
  it('keeps the notice of a failed overview for the grid', () => {
    expect(page).toContain('{!(overviewUnavailable && gridPending) && (');
    expect(page).toContain('<TileGridSkeleton verdict={overviewUnavailable} cells={SKELETON_CELLS} />');
  });

  it('weighs the instruments on every asset, accounts included', () => {
    expect(page).toContain('const ownedValue = useMemo(() => sumOwnedValue(assets), [assets]);');
    // The table and the tablet index's answer, on the same base.
    expect(page.split('ownedValue={ownedValue}').length - 1).toBe(1);
    expect(page).toMatch(/instruments,\s+ownedValue,/);
  });

  // The dialogs' code is asked once the shown tab has its reads (`usePreloadWhenIdle`, lazyDialogs.test.ts).
  it('counts the snapshots Andamento still waits for', () => {
    expect(page).toContain("const andamentoPending = activeTab === 'andamento' && loadingSnapshots;");
  });
});

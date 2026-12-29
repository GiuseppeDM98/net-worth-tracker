import type { AssetsTabId } from '@/lib/utils/assetsTabs';

/**
 * What «Posizioni» can show, from what has been read (2026-12): the verdict needs the assets and the
 * overview; the grid needs every flag below — a tile is never drawn on one of these reads still pending
 * (a cold ledger meta would flash «registro non attivo», a cold snapshot read empty Δ columns).
 *
 * An overview that cannot be read has no verdict to anticipate: in the stage between, the page keeps the
 * whole skeleton under its live tab bar and the notice comes WITH the grid. Shown first, it pushed the
 * skeleton down by its own height and called up to date what was still on its way.
 *
 * Two reads are left out. The trades, asked only once the meta is in: «Movimenti del mese» says for a
 * moment «Lettura del registro…», because holding every tile for them brought the grid 372 ms later
 * than before on a slow phone link (measured on 2026-12-28, over the 300 ms allowed). The settings:
 * «Intestatari» takes the household's members when they arrive.
 */
export type PatrimonioStage = 'loading' | 'verdict' | 'ready';

export interface PatrimonioReads {
  loadingAssets: boolean;
  loadingOverview: boolean;
  loadingSnapshots: boolean;
  loadingLedgerMeta: boolean;
  loadingMortgage: boolean;
}

export function resolvePatrimonioStage(reads: PatrimonioReads): PatrimonioStage {
  if (reads.loadingAssets || reads.loadingOverview) return 'loading';
  if (reads.loadingSnapshots || reads.loadingLedgerMeta || reads.loadingMortgage) return 'verdict';
  return 'ready';
}

/**
 * Whether the whole page is still a skeleton, tab bar included. Andamento reads the assets and the
 * snapshots alone; once Posizioni has shown its verdict the bar and the actions are live, and a press
 * on «Andamento» must not take them away: from there its own panel waits for the snapshots.
 */
export function isPatrimonioWaiting(tab: AssetsTabId, reads: PatrimonioReads): boolean {
  const loading = resolvePatrimonioStage(reads) === 'loading';
  return tab === 'andamento' ? loading && (reads.loadingAssets || reads.loadingSnapshots) : loading;
}

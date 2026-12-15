/**
 * The first steps of a new account, derived from the overview payload and never stored: a step is done
 * because its data exist, so an account older than this module reads «done» with nothing to migrate.
 *
 * `null` means UNKNOWN (a summary computed before the flags existed, a failed probe): every reader then
 * renders as if this module did not exist. Unknown is never «to do» — a dropped read is byte-identical to
 * an empty account, and a restored copy of the cache would flash the steps at every returning user.
 */

export type PrimoPassoId = 'strumento' | 'voce' | 'snapshot';

/**
 * - `created-not-bought`: instruments exist, all at quantity 0 (created empty, the purchase not recorded yet);
 * - `after-instrument`: the snapshot waits for the instrument — a snapshot of nothing is a measured zero, not a step.
 */
export type PrimoPassoState = 'done' | 'todo' | 'created-not-bought' | 'after-instrument';

/**
 * A loan is not an instrument here: `instrumentDocCount` and `instrumentHeldCount` leave it out, so an
 * account that recorded only a mortgage still has its first instrument to add. `assetDocCount` counts it:
 * that account's net worth is a measured negative, not «nothing recorded».
 */
export interface PrimiPassiFlags {
  assetDocCount?: number;
  instrumentDocCount?: number;
  instrumentHeldCount?: number;
  snapshotCount?: number;
  hasExpenses?: boolean;
}

export interface PrimoPasso {
  id: PrimoPassoId;
  state: PrimoPassoState;
}

export interface PrimiPassi {
  /** Always the three steps, in the order they are asked. */
  steps: readonly [PrimoPasso, PrimoPasso, PrimoPasso];
  /** The first step not done, in order; null when every step is done. */
  next: PrimoPassoId | null;
  /**
   * No asset document and no snapshot: the account's net worth was never recorded, not zero. An account that
   * deleted every instrument keeps its history, so it keeps today's verdict (a measured zero).
   */
  nothingRecorded: boolean;
}

/** The tile ends by itself once the account holds this many monthly snapshots, whatever is left to do. */
export const PRIMI_PASSI_AUTO_END_SNAPSHOTS = 3;

export function resolvePrimiPassi(flags: PrimiPassiFlags | null | undefined): PrimiPassi | null {
  if (!flags) return null;
  const { assetDocCount, instrumentDocCount, instrumentHeldCount, snapshotCount, hasExpenses } = flags;
  if (
    assetDocCount === undefined ||
    instrumentDocCount === undefined ||
    instrumentHeldCount === undefined ||
    snapshotCount === undefined ||
    hasExpenses === undefined
  ) {
    return null;
  }

  const strumento: PrimoPassoState =
    instrumentHeldCount > 0 ? 'done' : instrumentDocCount > 0 ? 'created-not-bought' : 'todo';
  const voce: PrimoPassoState = hasExpenses ? 'done' : 'todo';
  const snapshot: PrimoPassoState =
    strumento !== 'done' ? 'after-instrument' : snapshotCount > 0 ? 'done' : 'todo';

  const steps = [
    { id: 'strumento', state: strumento },
    { id: 'voce', state: voce },
    { id: 'snapshot', state: snapshot },
  ] as const;
  const next = steps.find((step) => step.state !== 'done')?.id ?? null;

  return {
    steps,
    next,
    nothingRecorded: assetDocCount === 0 && snapshotCount === 0,
  };
}

export interface PrimiPassiVisibility {
  passi: PrimiPassi | null;
  snapshotCount: number | undefined;
  /** The viewer's stored choice; undefined while it is being read. */
  hidden: boolean | undefined;
  isDemo: boolean;
}

/**
 * Whether «Primi passi» shows. Hidden whenever anything is unknown; hidden for good once every step is
 * done, once the viewer hid it, once the account holds `PRIMI_PASSI_AUTO_END_SNAPSHOTS` monthly snapshots
 * (an account that follows its net worth alone never records a cashflow row), and in the demo.
 */
export function shouldShowPrimiPassi({ passi, snapshotCount, hidden, isDemo }: PrimiPassiVisibility): boolean {
  if (isDemo || !passi || snapshotCount === undefined || hidden !== false) return false;
  if (passi.next === null) return false;
  return snapshotCount < PRIMI_PASSI_AUTO_END_SNAPSHOTS;
}

/**
 * A bond's final premium follows the trade ledger (lib/server/assetTransactionUseCase.ts, 2026-11-23): the count of
 * the units it is owed on is stored by the first trade created on it, lowered by a sale, never raised, and written by
 * dotted path with the trade.
 *
 * The REAL transaction body on a copy of the write test's fake Firestore (`assetTransactionWriteTx.test.ts`), whose
 * `update` applies a dotted key as a nested path. «BTP Prova 2032» is invented. Seen red on 2026-12-04 with the count
 * computed on prepare's copy, raised on a delete, and with the premium-bond test dropped.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── In-memory Firestore, keyed by `${collection}/${id}` ────────────────────
// Hoisted so the vi.mock factory (also hoisted) can reference it before the imports run.
const mocks = vi.hoisted(() => ({
  store: new Map<string, Record<string, unknown>>(),
  counter: { next: 0 },
  invalidate: vi.fn().mockResolvedValue(undefined),
  // The asset's announced dividends, read and written after the commit (2026-11-23).
  getDividendsByAsset: vi.fn(async (): Promise<unknown[]> => []),
  updateDividend: vi.fn(async () => undefined),
  deleteDividend: vi.fn(async () => undefined),
  // Runs when a transaction starts, before its closure: what another tab wrote since `prepare`.
  beforeTransaction: undefined as (() => void) | undefined,
  // The fields of every update, as the use case sent them.
  updates: [] as { key: string; data: Record<string, unknown> }[],
}));
const store = mocks.store;
const docKey = (collection: string, id: string) => `${collection}/${id}`;

vi.mock('server-only', () => ({}));

// FX is network-bound: mock it away. EUR trades → priceEur === pricePerUnit (identity).
vi.mock('@/lib/server/tradeFxService', () => ({
  resolveTradePriceEur: vi.fn(async (_currency: string, pricePerUnit: number) => pricePerUnit),
  resolveEcbRateToEur: vi.fn(async () => ({ rate: 1, isLatest: false })),
  resolveBaselinePriceEur: vi.fn(
    async (asset: { averageCost?: number; currentPrice: number }) => asset.averageCost ?? asset.currentPrice
  ),
  TradeFxUnavailableError: class TradeFxUnavailableError extends Error {},
}));

vi.mock('@/lib/services/dashboardOverviewInvalidation.server', () => ({
  invalidateDashboardOverviewSummaryServer: (...args: unknown[]) => mocks.invalidate(...args),
}));

vi.mock('@/lib/server/assetAdminRepository', () => ({
  getUserAssetsAdmin: vi.fn(async () => []),
  // The committed ledger of one asset, read back from the in-memory store as the real reader would.
  getAssetTransactionsForAssetAdmin: vi.fn(async (userId: string, assetId: string) =>
    [...mocks.store.entries()]
      .filter(([k, v]) => k.startsWith('assetTransactions/') && v.userId === userId && v.assetId === assetId)
      .map(([k, v]) => ({ ...v, id: k.split('/')[1] }))
  ),
}));

vi.mock('@/lib/services/dividendService', () => ({
  getDividendsByAsset: (...args: unknown[]) => mocks.getDividendsByAsset(...(args as [])),
  updateDividend: (...args: unknown[]) => mocks.updateDividend(...(args as [])),
  deleteDividend: (...args: unknown[]) => mocks.deleteDividend(...(args as [])),
}));

vi.mock('@/lib/firebase/admin', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { FieldValue } = require('firebase-admin/firestore');
  const key = (collection: string, id: string) => `${collection}/${id}`;
  type Filter = { field: string; value: unknown };
  const { store, counter } = mocks;

  const makeDocRef = (collection: string, id: string) => ({
    id,
    _collection: collection,
    get: async () => {
      const data = store.get(key(collection, id));
      return { exists: data !== undefined, id, data: () => data };
    },
  });
  const makeQuery = (collection: string, filters: Filter[]): Record<string, unknown> => ({
    _collection: collection,
    _filters: filters,
    where: (field: string, _op: string, value: unknown) =>
      makeQuery(collection, [...filters, { field, value }]),
    run: () => {
      const docs: { id: string; ref: unknown; data: () => Record<string, unknown> }[] = [];
      for (const [k, value] of store) {
        if (!k.startsWith(`${collection}/`)) continue;
        if (filters.every((f) => value[f.field] === f.value)) {
          const id = k.slice(collection.length + 1);
          docs.push({ id, ref: makeDocRef(collection, id), data: () => value });
        }
      }
      return { docs };
    },
  });

  const adminDb = {
    collection: (name: string) => ({
      doc: (id?: string) => makeDocRef(name, id ?? `auto-${++counter.next}`),
      where: (field: string, _op: string, value: unknown) => makeQuery(name, [{ field, value }]),
    }),
    batch: () => {
      const ops: { collection: string; id: string; data: Record<string, unknown> }[] = [];
      return {
        set: (ref: { _collection: string; id: string }, data: Record<string, unknown>) =>
          ops.push({ collection: ref._collection, id: ref.id, data }),
        commit: async () => {
          for (const op of ops) store.set(key(op.collection, op.id), { ...op.data });
        },
      };
    },
    runTransaction: async <T,>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      mocks.beforeTransaction?.();
      let hasWritten = false;
      const pending: { type: 'set' | 'update' | 'delete'; collection: string; id: string; data?: Record<string, unknown> }[] = [];
      const tx = {
        get: async (refOrQuery: { _collection: string; id?: string; _filters?: Filter[]; run?: () => unknown }) => {
          if (hasWritten) {
            throw new Error('Firestore transactions require all reads to be executed before all writes.');
          }
          if (refOrQuery._filters) {
            return refOrQuery.run!();
          }
          const data = store.get(key(refOrQuery._collection, refOrQuery.id as string));
          return { exists: data !== undefined, id: refOrQuery.id, data: () => data };
        },
        set: (ref: { _collection: string; id: string }, data: Record<string, unknown>) => {
          hasWritten = true;
          pending.push({ type: 'set', collection: ref._collection, id: ref.id, data });
        },
        update: (ref: { _collection: string; id: string }, data: Record<string, unknown>) => {
          hasWritten = true;
          pending.push({ type: 'update', collection: ref._collection, id: ref.id, data });
          mocks.updates.push({ key: key(ref._collection, ref.id), data });
        },
        delete: (ref: { _collection: string; id: string }) => {
          hasWritten = true;
          pending.push({ type: 'delete', collection: ref._collection, id: ref.id });
        },
      };

      const result = await fn(tx);

      for (const write of pending) {
        const k = key(write.collection, write.id);
        if (write.type === 'delete') {
          store.delete(k);
          continue;
        }
        if (write.type === 'set') {
          store.set(k, { ...(write.data as Record<string, unknown>) });
          continue;
        }
        // update: merge, honoring FieldValue.delete() sentinels as key removals, and a dotted key as
        // the nested path it is in Firestore (the write test's fake takes it as a literal field).
        const merged = { ...(store.get(k) ?? {}) };
        for (const [field, value] of Object.entries(write.data as Record<string, unknown>)) {
          if (value instanceof FieldValue) delete merged[field];
          else if (field.includes('.')) {
            const [parent, child] = field.split('.');
            merged[parent] = { ...((merged[parent] as Record<string, unknown>) ?? {}), [child]: value };
          } else merged[field] = value;
        }
        store.set(k, merged);
      }
      return result;
    },
  };

  return { adminDb };
});

import { createAssetTransaction, deleteAssetTransaction } from '@/lib/server/assetTransactionUseCase';

const OWNER = 'owner-1';
const BOND = docKey('assets', 'bond-1');
const MATURITY = new Date('2026-03-16T12:00:00Z'); // a Monday, already past: the ledger takes no future trade
const FAR_MATURITY = new Date('2032-03-15T12:00:00Z');

const bondDetails = (over: Record<string, unknown> = {}) => ({
  couponRate: 2,
  couponFrequency: 'semiannual',
  issueDate: new Date('2024-03-15T12:00:00Z'),
  maturityDate: FAR_MATURITY,
  finalPremiumRate: 1,
  ...over,
});

function seedPosition(id: string, quantity: number, overrides: Record<string, unknown> = {}) {
  store.set(docKey('assets', id), {
    userId: OWNER, type: 'bond', assetClass: 'bonds', currency: 'EUR', name: 'BTP Prova 2032', quantity, averageCost: 1, ...overrides,
  });
  const day = new Date('2024-06-03T12:00:00Z');
  store.set(docKey('assetTransactions', `open-${id}`), {
    userId: OWNER, assetId: id, type: 'buy', date: day, quantity, pricePerUnit: 1, priceEur: 1, createdAt: day, updatedAt: day,
  });
}

const trade = (type: 'buy' | 'sell', quantity: number, assetId = 'bond-1', date = new Date()) =>
  createAssetTransaction(OWNER, { assetId, type, date, quantity, pricePerUnit: 1 });
const storedDetails = () => store.get(BOND)!.bondDetails as Record<string, unknown>;

describe('assetTransactionUseCase — the units a final premium is owed on', () => {
  beforeEach(() => {
    store.clear();
    mocks.updates.length = 0;
    mocks.beforeTransaction = undefined;
    store.set(docKey('assetTransactionsMeta', OWNER), { userId: OWNER, baselineDate: new Date('2024-01-01T12:00:00Z') });
  });

  it('stores what was held before the first trade created on the bond, and rewrites nothing else of it', async () => {
    seedPosition('bond-1', 1000, { bondDetails: bondDetails() });

    const result = await trade('buy', 500);

    expect(store.get(BOND)!.quantity).toBe(1500);
    expect(storedDetails()).toEqual(bondDetails({ finalPremiumQuantity: 1000 }));
    expect(result).not.toHaveProperty('premium');
  });

  it('reads the quantity inside the transaction, not the one prepare saw', async () => {
    seedPosition('bond-1', 1000, { bondDetails: bondDetails() });
    // Another tab bought 200 between prepare and the transaction.
    mocks.beforeTransaction = () => {
      const day = new Date('2024-07-01T12:00:00Z');
      store.set(docKey('assetTransactions', 'other-tab'), {
        userId: OWNER, assetId: 'bond-1', type: 'buy', date: day, quantity: 200, pricePerUnit: 1, priceEur: 1, createdAt: day, updatedAt: day,
      });
      store.set(BOND, { ...store.get(BOND)!, quantity: 1200 });
    };

    await trade('buy', 500);

    expect(store.get(BOND)!.quantity).toBe(1700);
    expect(storedDetails().finalPremiumQuantity).toBe(1200);
  });

  it('lowers the count to what a sale leaves, says it, and does not give it back when the sale is deleted', async () => {
    seedPosition('bond-1', 1000, { bondDetails: bondDetails() });

    const sale = await trade('sell', 400);
    expect(storedDetails().finalPremiumQuantity).toBe(600);
    expect(sale.premium).toEqual({ entitled: 600, lost: 400 });

    const undone = await deleteAssetTransaction(OWNER, sale.transactionId);
    expect(store.get(BOND)!.quantity).toBe(1000);
    expect(storedDetails().finalPremiumQuantity).toBe(600);
    expect(undone).not.toHaveProperty('premium');
  });

  it('leaves the count alone when the bond is redeemed on its maturity', async () => {
    seedPosition('bond-1', 1000, { bondDetails: bondDetails({ maturityDate: MATURITY, finalPremiumQuantity: 600 }) });

    const redemption = await trade('sell', 1000, 'bond-1', MATURITY);

    expect(store.get(BOND)!.quantity).toBe(0);
    expect(storedDetails().finalPremiumQuantity).toBe(600);
    expect(redemption).not.toHaveProperty('premium');
  });

  it('writes what it always wrote on anything that is not a premium bond', async () => {
    seedPosition('share-1', 100, { type: 'stock', assetClass: 'equity', name: 'Azione Alfa' });
    // A type changed by hand keeps its bond details: an ETF pays no premium.
    seedPosition('etf-1', 100, { type: 'etf', assetClass: 'equity', name: 'ETF fenicottero', bondDetails: bondDetails() });

    const onShare = await trade('buy', 10, 'share-1');
    const onEtf = await trade('sell', 10, 'etf-1');

    for (const update of mocks.updates) {
      expect(Object.keys(update.data).filter((field) => field.startsWith('bondDetails'))).toEqual([]);
    }
    expect(mocks.updates.map((update) => update.key)).toEqual([docKey('assets', 'share-1'), docKey('assets', 'etf-1')]);
    expect(onShare).not.toHaveProperty('premium');
    expect(onEtf).not.toHaveProperty('premium');
    expect(store.get(docKey('assets', 'etf-1'))!.bondDetails).toEqual(bondDetails());
  });
});

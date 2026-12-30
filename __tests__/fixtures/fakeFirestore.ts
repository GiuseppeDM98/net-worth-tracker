import { vi } from 'vitest';

/**
 * An in-memory Firestore for the services that write in ONE transaction: it commits whole or not at all, refuses a read
 * after a write as the SDK does, and answers a document that is not there as the rules do (refused, not «not found»), so
 * the figures are counted on the documents left behind.
 */
export const store = new Map<string, Record<string, unknown>>();
/** `refuse`: the commit fails (`true`, or the number of the one that does), with `failure`. `losesAnswer`: the first commit lands and, its answer lost, the client runs the transaction again; `meanwhile` is what another writer does before that. `beforeRead`: another window writes just before the transaction reads. `committed`: how many landed. */
export const transaction = { refuse: false as boolean | number, failure: new Error('refused') as Error, losesAnswer: false, meanwhile: () => {}, beforeRead: () => {}, committed: 0 };

export const refused = () => Object.assign(new Error('refused by the rules'), { code: 'permission-denied' });

export function resetFakeFirestore(): void {
  store.clear();
  Object.assign(transaction, { refuse: false, failure: new Error('refused'), losesAnswer: false, meanwhile: () => {}, beforeRead: () => {}, committed: 0 });
}

/** Class instances, like the SDK's: `removeUndefinedDeep` rebuilds a plain object and would lose the sentinel. */
class FieldDelete {}
const DELETED = new FieldDelete();

/** Told apart by its nanoseconds, as Firestore's. */
class FakeTimestamp {
  constructor(readonly seconds: number, readonly nanoseconds: number) {}
  static now = () => FakeTimestamp.fromDate(new Date());
  static fromDate = (date: Date) => new FakeTimestamp(Math.floor(date.getTime() / 1000), (date.getTime() % 1000) * 1e6);
  toDate = () => new Date(this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6));
}

function isRefusedNow(): boolean {
  if (typeof transaction.refuse === 'boolean') return transaction.refuse;
  if (transaction.refuse !== transaction.committed + 1) return false;
  transaction.refuse = false;
  return true;
}

const snapshotOf = (path: string) => ({ id: path.split('/')[1], exists: () => store.has(path), data: () => store.get(path) });

function apply(path: string, data: Record<string, unknown>): void {
  const next = { ...store.get(path), ...data };
  for (const key of Object.keys(next)) {
    const value = next[key];
    if (value === DELETED) delete next[key];
    else if (value instanceof Date) next[key] = { toDate: () => value };
  }
  store.set(path, next);
}

type Filter = [field: string, op: string, value: unknown];
const matches = (row: Record<string, unknown>, [field, op, value]: Filter) => (op === 'in' ? (value as unknown[]).includes(row[field]) : row[field] === value);

let created = 0;

export const fakeFirestore = {
  collection: (_db: unknown, name: string) => ({ name }),
  doc: (target: { name?: string }, name?: string, id?: string) => {
    const path = name ? `${name}/${id}` : `${target.name}/new-${(created += 1)}`;
    return { path, id: path.split('/')[1], parent: { id: path.split('/')[0] } };
  },
  query: (source: { name: string }, ...filters: Filter[]) => ({ name: source.name, filters: filters.filter(Array.isArray) }),
  where: (field: string, op: string, value: unknown): Filter => [field, op, value],
  orderBy: vi.fn(),
  limit: vi.fn(),
  writeBatch: () => {
    const writes: Array<() => void> = [];
    return {
      set: (ref: { path: string }, data: Record<string, unknown>) => writes.push(() => apply(ref.path, data)),
      update: (ref: { path: string }, data: Record<string, unknown>) => writes.push(() => apply(ref.path, data)),
      delete: (ref: { path: string }) => writes.push(() => store.delete(ref.path)),
      commit: async () => {
        if (isRefusedNow()) throw transaction.failure;
        writes.forEach((write) => write());
        transaction.committed += 1;
      },
    };
  },
  addDoc: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
  getDoc: async (ref: { path: string }) => {
    if (!store.has(ref.path)) throw refused();
    return snapshotOf(ref.path);
  },
  getDocFromServer: async (ref: { path: string }) => {
    if (!store.has(ref.path)) throw refused();
    return snapshotOf(ref.path);
  },
  getDocsFromServer: async () => ({ docs: [] }),
  getDocs: async ({ name, filters }: { name: string; filters: Filter[] }) => ({
    metadata: { fromCache: false },
    docs: [...store.keys()].filter((path) => path.startsWith(`${name}/`) && filters.every((filter) => matches(store.get(path)!, filter))).map(snapshotOf),
  }),
  deleteField: () => DELETED,
  Timestamp: FakeTimestamp,
  runTransaction: async (db: unknown, run: (tx: unknown) => Promise<unknown>): Promise<unknown> => {
    transaction.beforeRead();
    const writes: Array<() => void> = [];
    const result = await run({
      get: async (ref: { path: string }) => {
        if (writes.length > 0) throw new Error('all reads before all writes');
        if (!store.has(ref.path)) throw refused();
        return snapshotOf(ref.path);
      },
      set: (ref: { path: string }, data: Record<string, unknown>) => writes.push(() => apply(ref.path, data)),
      update: (ref: { path: string }, data: Record<string, unknown>) => writes.push(() => apply(ref.path, data)),
      delete: (ref: { path: string }) => writes.push(() => store.delete(ref.path)),
    });
    if (isRefusedNow()) throw transaction.failure;
    writes.forEach((write) => write());
    transaction.committed += 1;
    if (transaction.losesAnswer) {
      transaction.losesAnswer = false;
      transaction.meanwhile();
      return fakeFirestore.runTransaction(db, run);
    }
    return result;
  },
};

/** The presence check on the same documents (its own test: accountPresence.test.ts). */
export const goneFromStore = async (_owner: string, ids: ReadonlyArray<string | null | undefined>) => new Set(ids.filter((id) => id && !store.has(`assets/${id}`)));

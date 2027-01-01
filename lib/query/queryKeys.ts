// WARNING: a key that starts with one of `PERSISTED_QUERY_PREFIXES` (lib/constants/persistCache.ts)
// is written to IndexedDB and kept for seven days, and the segment RIGHT AFTER the prefix is read as
// the owner's uid — it is what keeps the demo account's data off a visitor's disk. So under those
// prefixes the owner comes first (`['expenses', uid, …]`, never `['expenses', 'range', uid]`), and a
// new builder there is declared in `__tests__/persistCache.test.ts` (`OWNER_KEYED_BUILDERS`).
export const queryKeys = {
  // Dashboard
  dashboard: {
    overview: (userId: string) => ['dashboard', 'overview', userId] as const,
  },

  // Assets
  assets: {
    all: (userId: string) => ['assets', userId] as const,
  },

  // Settings — the ONE key for the owner's settings document (assetAllocationTargets/{uid}):
  // every reader goes through `useSettings`, every writer invalidates this key (2026-09-29).
  settings: {
    all: (userId: string) => ['settings', userId] as const,
  },

  // Goal-based investing — the owner's goals and assignments (goalBasedInvesting/{uid}).
  goals: {
    all: (userId: string) => ['goal-data', userId] as const,
  },

  // The Consulente's last run (allocationAdvice/{uid}, 2026-10-20): the report, the proposal
  // and the date to review it by. Not persisted to IndexedDB: a run is read on the page.
  allocationAdvice: {
    all: (userId: string) => ['allocation-advice', userId] as const,
  },

  // Dividend receipts — the owner's dividend records as receipts (Rendimenti's attribution).
  dividendReceipts: {
    all: (userId: string) => ['dividend-receipts', userId] as const,
  },

  // Rendimenti — the pre-computed metrics, named by the service's own cache key (every input they
  // depend on: a changed snapshot, base or setting is a new key), and the dividend yields, named by
  // the windows asked. Both persisted (lib/constants/persistCache.ts): a reload paints the last
  // known figures and rereads behind them.
  performance: {
    data: (userId: string, cacheKey: string) => ['performance', 'data', userId, cacheKey] as const,
    yields: (userId: string, periodsSignature: string) => ['performance', 'yields', userId, periodsSignature] as const,
  },

  // The ten-year BTP's monthly yield, the default risk-free rate (2026-12-07). Public data, yet
  // keyed by the OWNER whose page reads it: Rendimenti's persisted metrics are named by a cache key
  // that includes this series, so it must be restored with them — and a persisted prefix carries the
  // uid right after it (lib/constants/persistCache.ts). Without it a reload would wait on the route
  // under figures it already holds.
  riskFree: {
    btpYield: (userId: string) => ['btp-yield', userId] as const,
  },

  // Hall of Fame — the pre-computed rankings document (hall-of-fame/{uid}).
  hallOfFame: {
    all: (userId: string) => ['hall-of-fame', userId] as const,
  },

  // Storico's first screen as the server keeps it (GET /api/history/summary): never persisted.
  history: {
    summary: (userId: string) => ['history', 'summary', userId] as const,
  },

  // Analisi's first screen as the server keeps it (GET /api/analisi/summary): never persisted.
  analisi: {
    summary: (userId: string) => ['analisi', 'summary', userId] as const,
  },

  // The app's notes on the months that jolted (monthNotes/{uid}/months), read by Hall of Fame and Storico.
  monthNotes: {
    all: (userId: string) => ['month-notes', userId] as const,
  },

  // Snapshots
  snapshots: {
    all: (userId: string) => ['snapshots', userId] as const,
    summaries: (userId: string) => ['snapshot-summaries', userId] as const,
    range: (userId: string, startYear: number, startMonth: number, endYear: number, endMonth: number) =>
      ['snapshots', userId, 'range', startYear, startMonth, endYear, endMonth] as const,
  },

  // The daily archive, one query per month and one for its first (lib/hooks/useDailySnapshots.ts). `all` is
  // the prefix of them all, what «Crea snapshot» invalidates.
  dailySnapshots: {
    all: (userId: string) => ['daily-snapshots', userId] as const,
    month: (userId: string, monthKey: string) => ['daily-snapshots', userId, monthKey] as const,
    first: (userId: string) => ['daily-snapshots', userId, 'first'] as const,
  },

  // Expenses
  expenses: {
    all: (userId: string) => ['expenses', userId] as const,
    // A window of the collection, both bounds as ISO instants (lib/utils/expenseWindows.ts is the
    // ONE source of the windows, since 2026-09-30). `all` is its prefix, so every expense write —
    // they all invalidate `all` — reaches every window a page holds, whatever its bounds.
    range: (userId: string, fromIso: string, toIso: string) => ['expenses', userId, 'range', fromIso, toIso] as const,
    // The dates of the oldest and of the newest row: what a page that reads a window still has to
    // know about the rest of the collection (the years a picker offers, an account with no rows).
    bounds: (userId: string) => ['expenses', userId, 'bounds'] as const,
    month: (userId: string, year: number, month: number) =>
      ['expenses', userId, year, month] as const,
    categories: (userId: string) => ['expense-categories', userId] as const,
  },

  // Budget — the configuration document, budgets/{ownerId}. NOT persisted (lib/constants/persistCache.ts): the
  // Budget tab's form replaces the document whole and is seeded only from a read made after its mount.
  budgetConfig: {
    byOwner: (ownerId: string) => ['budget-config', ownerId] as const,
  },

  // Budget — the monthly records of the configuration, written only by the cron
  budgetHistory: {
    months: (userId: string, monthKeys: string[]) => ['budget-history', userId, ...monthKeys] as const,
  },

  // Assistant
  assistant: {
    threads: (userId: string) => ['assistant', 'threads', userId] as const,
    // With the owner: a thread read on one account is never served on another (the address can carry its id there).
    thread: (userId: string, threadId: string) => ['assistant', 'thread', userId, threadId] as const,
    memory: (userId: string) => ['assistant', 'memory', userId] as const,
    // Month-level context (month_analysis, chat)
    context: (userId: string, year: number, month: number) =>
      ['assistant', 'context', userId, year, month] as const,
    // Year-level context (year_analysis). month=0 signals year period.
    contextYear: (userId: string, year: number) =>
      ['assistant', 'context', userId, year, 0] as const,
    // YTD context. month=-1 signals YTD period.
    contextYtd: (userId: string, year: number) =>
      ['assistant', 'context', userId, year, -1] as const,
    // History context. month=-2 signals history period.
    contextHistory: (userId: string, startYear: number) =>
      ['assistant', 'context', userId, startYear, -2] as const,
  },
  // Benchmarks
  benchmarks: {
    returns: (benchmarkId: string) => ['benchmarks', 'returns', benchmarkId] as const,
    fxRates: () => ['benchmarks', 'fx-rates'] as const,
  },

  // The ECB rate of one currency on one trade day (2026-11-23): a public figure, not the owner's, so
  // it carries no uid and stays outside the persisted prefixes.
  fx: {
    rate: (currency: string, isoDay: string) => ['fx', 'rate', currency, isoDay] as const,
  },

  // Portfolio — the Esposizione's Yahoo profiles, keyed by the OWNER and by the signature of the
  // tickers in view («AAPL:stock|VWCE.DE:fund»): a new ticker is a new key, so the read restarts
  // by itself (doc/guide/allocazione.md § Esposizione). The weighing happens in the browser, outside the cache.
  portfolio: {
    instrumentProfiles: (ownerId: string, signature: string) => ['portfolio', 'instrument-profiles', ownerId, signature] as const,
  },

  // Asset trade ledger (Registro operazioni asset).
  // `all` is a prefix of `byAsset` so invalidating `all` refreshes any open movements list
  // (the costCenters prefix-invalidation precedent).
  assetTransactions: {
    all: (userId: string) => ['asset-transactions', userId] as const,
    byAsset: (userId: string, assetId: string) => ['asset-transactions', userId, assetId] as const,
    meta: (userId: string) => ['asset-transactions-meta', userId] as const,
  },

  // Fondo pensione — contributions in the dedicated `pensionContributions` collection.
  // `all` is a prefix of `byAsset` so invalidating `all` also refreshes any per-fund view.
  pensionContributions: {
    all: (userId: string) => ['pension-contributions', userId] as const,
    byAsset: (userId: string, assetId: string) =>
      ['pension-contributions', userId, assetId] as const,
  },

  // Accumulation plans — one document per plan, filtered by userId only (no composite index); persisted.
  accumulationPlans: {
    all: (userId: string) => ['accumulation-plans', userId] as const,
  },

  // The quotes of the instruments the Consulente's «Applica» would create (2026-11-20): by the sorted
  // symbols joined by `,`; never persisted (a price read from a restored cache is not today's).
  adviceQuotes: (symbolsKey: string) => ['advice-quotes', symbolsKey] as const,

  // The quote of ONE ticker a trade card of the Assistente names (2026-11-30): does Yahoo know it, in
  // which currency. Never persisted, for the same reason.
  prices: {
    quote: (ticker: string) => ['price-quote', ticker] as const,
  },

  // Model portfolio (PAC / Accumulo) — one document per account, `modelPortfolios/{ownerId}`.
  modelPortfolio: {
    byOwner: (userId: string) => ['model-portfolio', userId] as const,
  },

  // Cost centers: the centres ALONE (since 2026-09-29 — the key used to carry one query per
  // centre for its rows, and the detail had a `expenses(userId, centerId)` key of its own; the rows
  // are now grouped in memory from `useExpenses`, lib/utils/costCenterUtils.ts).
  costCenters: {
    all: (userId: string) => ['cost-centers', userId] as const,
  },

  // The signed-in user's OWN preferences document (userPreferences/{uid}), by the viewer's uid — never
  // the owner's of a shared account. Persisted: the Panoramica's «Primi passi» waits on it.
  userPreferences: {
    byUser: (userId: string) => ['user-preferences', userId] as const,
  },
} as const;

/**
 * The Dividendi tab's one request (`lib/hooks/useDividendStats.ts`, which re-exports it). Here so a
 * trade's invalidation names it without loading the hook's module (2026-11-23).
 */
export function dividendStatsQueryKey(ownerId: string | null | undefined) {
  return ['dividend-stats', ownerId ?? ''] as const;
}

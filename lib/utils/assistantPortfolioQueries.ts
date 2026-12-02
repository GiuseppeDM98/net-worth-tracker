/**
 * What the Assistente's portfolio tools compute (2026-11-23): the trade ledger, the dividends and
 * the net-worth history, asked by period and by instrument name. Pure — the documents come in.
 * Amounts are EUR; a day is the Italian day.
 */
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction, AssetTransactionType } from '@/types/assetTransactions';
import type { Dividend } from '@/types/dividend';
import { dividendTypeLabels } from '@/lib/constants/dividendTypes';
import { ASSET_CLASS_LABELS } from '@/lib/utils/allocationUtils';
import { roundToCents } from '@/lib/utils/cents';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import { getAssetDisplayTicker } from '@/lib/utils/assetDisplay';
import { foldName } from '@/lib/utils/assistantExpenseQueries';
import { replayTransactionsWithEffects } from '@/lib/utils/assetTransactionUtils';
import { accruedInterestOf, signedAccrued } from '@/lib/utils/accruedRows';
import { hasNoMarketPrice, snapshotUnitPrice } from '@/lib/utils/assetPerformanceDeltas';
import { grossEur, netEur } from '@/lib/utils/dividendAnalytics';
import { DELETED_INSTRUMENT_NAME } from '@/lib/utils/instrumentArchive';
import { dailyUnitPrice, type DailyPoint } from '@/lib/utils/dailySnapshot';

export const TRADES_CAP = 100;
export const DAYS_CAP = 120;
export const MONTHS_CAP = 60;

type Named = Pick<Asset, 'id' | 'name' | 'ticker' | 'displayTicker'>;

/** A map by class keyed by the label the app shows («Azioni»), not by the stored key. */
const labelled = (byClass: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(byClass).map(([cls, value]) => [ASSET_CLASS_LABELS[cls] ?? cls, value]));

/** A ticker before its exchange suffix («MOND.DE» → «MOND»); a ticker without one is itself. */
const tickerStem = (ticker: string | undefined): string => {
  const value = ticker ?? '';
  const dot = value.lastIndexOf('.');
  return dot > 0 ? value.slice(0, dot) : value;
};

/** The instruments a name or a ticker points at; the misses come back to be told to the model. */
export function resolveInstruments(names: readonly string[] | undefined, assets: readonly Named[]): { ids: Set<string> | null; unknown: string[] } {
  if (!names || names.length === 0) return { ids: null, unknown: [] };
  const ids = new Set<string>();
  const unknown: string[] = [];
  for (const name of names) {
    const wanted = foldName(name);
    // An empty name would match every instrument without a ticker, and `includes('')` everything.
    if (wanted === '') {
      unknown.push(name);
      continue;
    }
    // A ticker also answers without its exchange («MOND» for «MOND.DE»: the owner's collaudo, 2026-11-30).
    const hits = assets.filter((asset) =>
      foldName(asset.name) === wanted || foldName(asset.ticker ?? '') === wanted || foldName(tickerStem(asset.ticker)) === wanted
      || foldName(asset.displayTicker ?? '') === wanted);
    const loose = hits.length > 0 ? hits : assets.filter((asset) => foldName(asset.name).includes(wanted));
    if (loose.length === 0) unknown.push(name);
    for (const asset of loose) ids.add(asset.id);
  }
  return { ids, unknown };
}

export interface TradeLine {
  date: string;
  instrument: string;
  ticker: string;
  type: AssetTransactionType;
  /** Buy and sell: the quantity traded. Adjustment: the NEW total quantity. */
  quantity: number;
  /** Buy and sell: the price. Adjustment: the new average cost. */
  priceEur: number;
  /** quantity × priceEur, before fees; null for an adjustment, which trades nothing. */
  totalEur: number | null;
  /** The statement's euro total, when the trade recorded one (a trade in a foreign currency). */
  settledEur: number | null;
  feesEur: number;
  withheldTaxEur: number | null;
  /** Sell only: against the average cost at the sale, fees apart; null when the history does not replay. */
  realizedEur: number | null;
  /** A bond's accrued interest (2026-12-01): negative when paid on a purchase, positive when cashed on a sale; null when none. */
  accruedEur: number | null;
}

export interface TradesResult {
  rows: number;
  omitted: number;
  lines: TradeLine[];
  totals: {
    boughtEur: number;
    soldEur: number;
    feesEur: number;
    realizedEur: number;
    /** The sales whose realised result could not be rebuilt: they are not in `realizedEur`. */
    realizedUnknown: number;
    withheldTaxEur: number;
  };
}

export function listTrades(
  trades: readonly AssetTransaction[],
  assets: readonly Named[],
  query: { from: string; to: string; instrumentIds: Set<string> | null; types?: readonly AssetTransactionType[] },
  limit = TRADES_CAP
): TradesResult {
  const names = new Map(assets.map((asset) => [asset.id, asset]));

  // The realised result of a sale depends on every trade before it: replay each instrument whole.
  const realized = new Map<string, number>();
  const byAsset = new Map<string, AssetTransaction[]>();
  for (const trade of trades) byAsset.set(trade.assetId, [...(byAsset.get(trade.assetId) ?? []), trade]);
  for (const list of byAsset.values()) {
    try {
      for (const effect of replayTransactionsWithEffects(list).effects) {
        if (effect.realizedPnlEur !== undefined) realized.set(effect.transactionId, effect.realizedPnlEur);
      }
    } catch {
      // An invalid history has no realised figures; its rows are still listed.
    }
  }

  const matching = trades
    .filter((trade) => !trade.isBaseline)
    .map((trade) => ({ trade, iso: getItalyDateIso(trade.date) }))
    .filter(({ trade, iso }) => iso >= query.from && iso <= query.to
      && (!query.instrumentIds || query.instrumentIds.has(trade.assetId))
      && (!query.types || query.types.includes(trade.type)))
    // Newest first; two trades of one day keep a fixed order.
    .sort((a, b) => b.iso.localeCompare(a.iso) || b.trade.id.localeCompare(a.trade.id));

  const totals = { boughtEur: 0, soldEur: 0, feesEur: 0, realizedEur: 0, realizedUnknown: 0, withheldTaxEur: 0 };
  const lines: TradeLine[] = matching.map(({ trade, iso }) => {
    // An adjustment resets the position: its quantity × price is the whole position's cost, not an amount traded.
    const totalEur = trade.type === 'adjustment' ? null : roundToCents(trade.quantity * trade.priceEur);
    const realizedEur = trade.type === 'sell' ? (realized.get(trade.id) ?? null) : null;
    if (trade.type === 'buy') totals.boughtEur += totalEur ?? 0;
    if (trade.type === 'sell') {
      totals.soldEur += totalEur ?? 0;
      if (realizedEur === null) totals.realizedUnknown++;
    }
    totals.feesEur += trade.fees ?? 0;
    totals.realizedEur += realizedEur ?? 0;
    totals.withheldTaxEur += trade.withheldTaxEur ?? 0;
    const asset = names.get(trade.assetId);
    return {
      date: iso,
      instrument: asset?.name ?? DELETED_INSTRUMENT_NAME,
      ticker: asset ? getAssetDisplayTicker(asset) : '',
      type: trade.type,
      quantity: trade.quantity,
      priceEur: trade.priceEur,
      totalEur,
      settledEur: trade.settledTotalEur ?? null,
      feesEur: trade.fees ?? 0,
      withheldTaxEur: trade.type === 'sell' ? (trade.withheldTaxEur ?? null) : null,
      realizedEur: realizedEur === null ? null : roundToCents(realizedEur),
      accruedEur: accruedInterestOf(trade) > 0 ? signedAccrued(trade) : null,
    };
  });
  const shown = Math.max(1, Math.min(limit, TRADES_CAP));
  return {
    rows: lines.length,
    omitted: Math.max(0, lines.length - shown),
    lines: lines.slice(0, shown),
    totals: {
      boughtEur: roundToCents(totals.boughtEur),
      soldEur: roundToCents(totals.soldEur),
      feesEur: roundToCents(totals.feesEur),
      realizedEur: roundToCents(totals.realizedEur),
      realizedUnknown: totals.realizedUnknown,
      withheldTaxEur: roundToCents(totals.withheldTaxEur),
    },
  };
}

export type DividendGroupBy = 'instrument' | 'month' | 'year' | 'kind';

export interface DividendGroup {
  /** What the group is called: the instrument's name today, the month, the year, the kind's Italian label. */
  key: string;
  /** Payment day today or before. */
  received: { gross: number; tax: number; net: number; count: number };
  /** Payment day after today: announced, not money yet. */
  announced: { gross: number; tax: number; net: number; count: number };
}

const emptySide = () => ({ gross: 0, tax: 0, net: 0, count: 0 });

export function dividendTotals(
  dividends: readonly Dividend[],
  assets: readonly Named[],
  query: { from: string; to: string; instrumentIds: Set<string> | null },
  by: DividendGroupBy,
  todayIso: string
): { groups: DividendGroup[]; total: DividendGroup; unconverted: number; provisional: number } {
  const names = new Map(assets.map((asset) => [asset.id, asset.name]));
  // Grouped by the instrument's id — two instruments of one name stay two, a renamed one stays one.
  const groups = new Map<string, DividendGroup>();
  const total: DividendGroup = { key: 'Totale', received: emptySide(), announced: emptySide() };
  let unconverted = 0;
  let provisional = 0;
  for (const dividend of dividends) {
    const iso = getItalyDateIso(dividend.paymentDate);
    if (iso < query.from || iso > query.to) continue;
    if (query.instrumentIds && !query.instrumentIds.has(dividend.assetId)) continue;
    if (dividend.currency !== 'EUR' && dividend.netAmountEur === undefined) unconverted++;
    if (dividend.isProvisional) provisional++;
    const [id, key] =
      by === 'instrument' ? [dividend.assetId, names.get(dividend.assetId) ?? dividend.assetName]
        : by === 'month' ? [iso.slice(0, 7), iso.slice(0, 7)]
          : by === 'year' ? [iso.slice(0, 4), iso.slice(0, 4)]
            : [dividend.dividendType, dividendTypeLabels[dividend.dividendType] ?? dividend.dividendType];
    const group = groups.get(id) ?? { key, received: emptySide(), announced: emptySide() };
    groups.set(id, group);
    // The app's one rule: the euro amount when the record has it, the native amount otherwise.
    const amounts = { gross: grossEur(dividend), tax: dividend.taxAmountEur ?? dividend.taxAmount, net: netEur(dividend) };
    for (const side of [iso <= todayIso ? group.received : group.announced, iso <= todayIso ? total.received : total.announced]) {
      side.gross = roundToCents(side.gross + amounts.gross);
      side.tax = roundToCents(side.tax + amounts.tax);
      side.net = roundToCents(side.net + amounts.net);
      side.count++;
    }
  }
  const sorted = [...groups.values()].sort((a, b) =>
    by === 'month' || by === 'year' ? a.key.localeCompare(b.key) : b.received.net + b.announced.net - (a.received.net + a.announced.net));
  return { groups: sorted, total, unconverted, provisional };
}

export interface MonthPoint {
  month: string;
  netWorth: number;
  liquid: number;
  /** By the class's Italian label. */
  byClass: Record<string, number>;
}

/** Month-end points between two months (`YYYY-MM`), ascending; the newest `MONTHS_CAP` when more. */
export function netWorthMonths(
  snapshots: readonly MonthlySnapshot[],
  fromMonth: string,
  toMonth: string,
  includeDummy: boolean
): { points: MonthPoint[]; omitted: number } {
  const points = snapshots
    .filter((snapshot) => includeDummy || !snapshot.isDummy)
    .map((snapshot) => ({ snapshot, month: `${snapshot.year}-${String(snapshot.month).padStart(2, '0')}` }))
    .filter(({ month }) => month >= fromMonth && month <= toMonth)
    .sort((a, b) => a.month.localeCompare(b.month))
    .map(({ snapshot, month }) => ({ month, netWorth: snapshot.totalNetWorth, liquid: snapshot.liquidNetWorth, byClass: labelled(snapshot.byAssetClass ?? {}) }));
  return { points: points.slice(-MONTHS_CAP), omitted: Math.max(0, points.length - MONTHS_CAP) };
}

export interface InstrumentMonthPoint {
  month: string;
  quantity: number;
  /** EUR per unit; null for what has no market price (`hasNoMarketPrice`). */
  unitPrice: number | null;
  value: number;
}

export function instrumentMonths(
  snapshots: readonly MonthlySnapshot[],
  asset: Pick<Asset, 'id' | 'type'>,
  fromMonth: string,
  toMonth: string,
  includeDummy: boolean
): { points: InstrumentMonthPoint[]; omitted: number } {
  const priced = !hasNoMarketPrice(asset);
  const points: InstrumentMonthPoint[] = [];
  for (const snapshot of snapshots) {
    if (snapshot.isDummy && !includeDummy) continue;
    const month = `${snapshot.year}-${String(snapshot.month).padStart(2, '0')}`;
    if (month < fromMonth || month > toMonth) continue;
    const row = (snapshot.byAsset ?? []).find((item) => item.assetId === asset.id);
    if (!row) continue;
    points.push({ month, quantity: row.quantity, unitPrice: priced ? snapshotUnitPrice(row) : null, value: row.totalValue });
  }
  points.sort((a, b) => a.month.localeCompare(b.month));
  return { points: points.slice(-MONTHS_CAP), omitted: Math.max(0, points.length - MONTHS_CAP) };
}

export interface DayPoint {
  day: string;
  netWorth: number;
  liquid: number;
  /** By the class's Italian label. */
  byClass: Record<string, number>;
}

export function netWorthDays(points: readonly DailyPoint[]): DayPoint[] {
  return points.slice(-DAYS_CAP).map((point) => ({ day: point.iso, netWorth: point.netWorth, liquid: point.liquid, byClass: labelled(point.byClass) }));
}

export function instrumentDays(
  points: readonly DailyPoint[],
  asset: Pick<Asset, 'id' | 'type'>
): Array<{ day: string; quantity: number; unitPrice: number | null; value: number }> {
  const priced = !hasNoMarketPrice(asset);
  return points.slice(-DAYS_CAP).flatMap((point) => {
    const row = point.assets[asset.id];
    return row ? [{ day: point.iso, quantity: row.q, unitPrice: priced ? dailyUnitPrice(row) : null, value: row.v }] : [];
  });
}

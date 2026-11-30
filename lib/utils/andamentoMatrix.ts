/**
 * Patrimonio › Andamento (2026-11-23): each instrument month by month, from the monthly snapshots —
 * over one year and its year to date, or over the whole history («Storico», owner 2026-11-29: a
 * column for every month with a snapshot, and «Da sempre» at the end).
 *
 * Two readings of the same rows. «Prezzo %» is the UNIT price against the previous month end — what
 * the instrument did, whatever was bought or sold. «Valore €» is what the market did to the position
 * in euro (owner, 2026-11-29): the value's change NET of the month's trades in the Registro (buys
 * minus sales at their gross euro amount, `quantity × priceEur`, fee-free like the realized P&L —
 * the fee is its own spending row), coloured by that gain against what was at work in the month. With
 * the Registro unread the change is gross, uncoloured, and the matrix says so (`netOfTrades: false`).
 * Pure: the snapshots, the instruments and the trades come in; «today» is a parameter.
 */
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import { roundToCents } from '@/lib/utils/cents';
import { isCashAccount } from '@/types/assets';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import { getAssetDisplayTicker } from '@/lib/utils/assetDisplay';
import { hasNoMarketPrice, snapshotUnitPrice } from '@/lib/utils/assetPerformanceDeltas';

export type AndamentoMeasure = 'price' | 'value';

/** One year, or every month with a snapshot («Storico»). */
export type AndamentoPeriod = number | 'all';

export interface MonthKey {
  year: number;
  /** 1..12. */
  month: number;
}

export interface AndamentoCell {
  year: number;
  /** 1..12. */
  month: number;
  /** The month has a snapshot. */
  snapshot: boolean;
  /** The month's snapshot holds the instrument. Three absences, three cells: no snapshot, not held, held without a base. */
  held: boolean;
  /** The unit price against the previous month end, in percent. */
  pricePct: number | null;
  /** EUR at the month's snapshot; null when the month has no snapshot or does not hold it. */
  value: number | null;
  /**
   * EUR against the previous month end (zero when it was not held then), net of the month's trades
   * when the Registro was read: the market's gain or loss on the position.
   */
  valueDelta: number | null;
  /** `valueDelta` against the euro at work in the month (the month before plus the month's buys), in percent: the euro view's colour; null on a gross change. */
  valuePct: number | null;
  /** Unit price at the month's end, for the line. */
  unitPrice: number | null;
  traded: boolean;
  /** EUR bought and sold in the month at the trade's price (0 without trades or with the Registro unread): the hover and the line's mark. */
  boughtEur: number;
  soldEur: number;
  /** EUR against the previous month end, trades included: the hover's «variazione lorda»; null where `valueDelta`'s base is missing. */
  grossValueDelta: number | null;
  inProgress: boolean;
}

export interface AndamentoRow {
  id: string;
  label: string;
  ticker: string;
  /** False for what has no market price (`hasNoMarketPrice`): a pension fund, a property, a loan. */
  priced: boolean;
  /** One per column of the matrix. */
  cells: AndamentoCell[];
  /** The end column in «Prezzo %»: year to date, or «Da sempre» over the history. */
  ytdPricePct: number | null;
  /** Where the end column starts: the previous December, else the first month that holds it; null = none. */
  ytdFrom: MonthKey | null;
  /** The last month that holds it; before the period's last snapshot = sold since. */
  ytdTo: MonthKey | null;
  /** The end column in «Valore €»: from the period's base to its last snapshot, net of the trades between. */
  ytdValueDelta: number | null;
  /** EUR at the period's last snapshot; 0 once sold. */
  endValue: number;
}

export interface AndamentoMatrix {
  period: AndamentoPeriod;
  /** The columns drawn: the twelve months of a year, or every month with a snapshot. */
  columns: MonthKey[];
  /** The columns that have a snapshot, ascending. */
  months: MonthKey[];
  rows: AndamentoRow[];
  /** The euro changes are net of the Registro's trades (false: the Registro was not read). */
  netOfTrades: boolean;
}

/** The fields of a trade the matrix reads. */
export type AndamentoTrade = Pick<AssetTransaction, 'assetId' | 'date' | 'isBaseline' | 'type' | 'quantity' | 'priceEur'>;

type SnapshotRow = MonthlySnapshot['byAsset'][number];

const held = (row: SnapshotRow | undefined): row is SnapshotRow => Boolean(row && (row.quantity > 0 || row.totalValue !== 0));

const ordinal = (key: MonthKey): number => key.year * 12 + (key.month - 1);
const keyOf = (ord: number): MonthKey => ({ year: Math.floor(ord / 12), month: (ord % 12) + 1 });

export function buildInstrumentMatrix(input: {
  year: AndamentoPeriod;
  assets: readonly Asset[];
  snapshots: readonly MonthlySnapshot[];
  /** The Registro's trades, or null when it was not read. */
  trades: readonly AndamentoTrade[] | null;
  today: { year: number; month: number };
}): AndamentoMatrix {
  const { year: period, today } = input;
  const byOrdinal = new Map<number, Map<string, SnapshotRow>>();
  for (const snapshot of input.snapshots) {
    byOrdinal.set(ordinal(snapshot), new Map((snapshot.byAsset ?? []).map((row) => [row.assetId, row])));
  }
  const snapshotOrdinals = [...byOrdinal.keys()].sort((a, b) => a - b);

  let columns: number[];
  /** The end column's base: the previous December of a year, or the history's first month. */
  let baseOrdinal: number | null;
  if (period === 'all') {
    columns = snapshotOrdinals;
    baseOrdinal = columns[0] ?? null;
  } else {
    columns = Array.from({ length: 12 }, (_, index) => ordinal({ year: period, month: index + 1 }));
    const december = ordinal({ year: period - 1, month: 12 });
    baseOrdinal = byOrdinal.has(december) ? december : (columns.find((ord) => byOrdinal.has(ord)) ?? null);
  }
  const months = columns.filter((ord) => byOrdinal.has(ord));
  const lastOrdinal = months.length > 0 ? months[months.length - 1] : null;
  // The rows: what any snapshot of the period holds, its base included.
  const scope = baseOrdinal !== null && !columns.includes(baseOrdinal) ? [baseOrdinal, ...months] : months;

  const netOfTrades = input.trades !== null;
  const tradedMonths = new Set<string>();
  /** Net euro put in per asset and month: buys minus sales, gross of the fee. */
  const flows = new Map<string, number>();
  /** Euro bought per asset and month: what entered the position during the month. */
  const bought = new Map<string, number>();
  /** Euro sold per asset and month, at the trade's price. */
  const sold = new Map<string, number>();
  for (const trade of input.trades ?? []) {
    // The migration's opening position is not something the user did that month; an adjustment moves no money.
    if (trade.isBaseline || trade.type === 'adjustment') continue;
    const iso = getItalyDateIso(trade.date);
    const key = `${trade.assetId}:${ordinal({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) })}`;
    tradedMonths.add(key);
    const gross = trade.quantity * trade.priceEur;
    flows.set(key, (flows.get(key) ?? 0) + (trade.type === 'buy' ? gross : -gross));
    if (trade.type === 'buy') bought.set(key, (bought.get(key) ?? 0) + gross);
    else sold.set(key, (sold.get(key) ?? 0) + gross);
  }

  const assetsById = new Map(input.assets.map((asset) => [asset.id, asset]));
  const ids = new Set<string>();
  for (const ord of scope) for (const [id, row] of byOrdinal.get(ord) ?? []) if (held(row)) ids.add(id);

  const rows: AndamentoRow[] = [];
  for (const id of ids) {
    const asset = assetsById.get(id);
    const lastRow = [...scope].reverse().map((ord) => byOrdinal.get(ord)?.get(id)).find(Boolean);
    // No bank account: the instruments of the page. A deleted row has no type left — an account or a fund
    // reads price 1 and quantity = value; a loan reads a negative value.
    if (asset ? isCashAccount(asset) : Boolean(lastRow && lastRow.price === 1 && lastRow.quantity === lastRow.totalValue)) continue;
    const priced = asset ? !hasNoMarketPrice(asset) : (lastRow?.totalValue ?? 0) >= 0;
    const rowAt = (ord: number): SnapshotRow | undefined => {
      const row = byOrdinal.get(ord)?.get(id);
      return held(row) ? row : undefined;
    };
    const unitAt = (ord: number): number | null => {
      const row = rowAt(ord);
      return row && priced ? snapshotUnitPrice(row) : null;
    };
    const valueAt = (ord: number): number | null => rowAt(ord)?.totalValue ?? null;
    const flowOf = (ord: number): number => (netOfTrades ? (flows.get(`${id}:${ord}`) ?? 0) : 0);
    // Net of the trades, a month that holds what the month before did not, with no purchase in the Registro (an
    // opening position, a house, an instrument added by hand), has no base: its value is an entry, not a gain
    // (owner, 2026-11-29). With the Registro unread the change stays gross, whole value included.
    const entersUnbought = (ord: number): boolean =>
      netOfTrades && rowAt(ord) !== undefined && rowAt(ord - 1) === undefined && !((bought.get(`${id}:${ord}`) ?? 0) > 0);

    const cells: AndamentoCell[] = columns.map((ord) => {
      const { year, month } = keyOf(ord);
      const both = byOrdinal.has(ord) && byOrdinal.has(ord - 1);
      const unit = byOrdinal.has(ord) ? unitAt(ord) : null;
      const before = both ? unitAt(ord - 1) : null;
      const value = byOrdinal.has(ord) ? valueAt(ord) : null;
      const valueBefore = both ? valueAt(ord - 1) : null;
      const valueDelta =
        both && (value !== null || valueBefore !== null) && !entersUnbought(ord)
          ? roundToCents((value ?? 0) - (valueBefore ?? 0) - flowOf(ord))
          : null;
      const atWork = (valueBefore ?? 0) + (netOfTrades ? (bought.get(`${id}:${ord}`) ?? 0) : 0);
      return {
        year,
        month,
        snapshot: byOrdinal.has(ord),
        held: rowAt(ord) !== undefined,
        pricePct: unit !== null && before !== null && before > 0 ? (unit / before - 1) * 100 : null,
        value,
        valueDelta,
        // Gross (the Registro unread), the change includes the purchases: no gain to colour (2026-11-29).
        valuePct: netOfTrades && valueDelta !== null && atWork > 0 ? (valueDelta / atWork) * 100 : null,
        unitPrice: unit,
        traded: tradedMonths.has(`${id}:${ord}`),
        boughtEur: roundToCents(bought.get(`${id}:${ord}`) ?? 0),
        soldEur: roundToCents(sold.get(`${id}:${ord}`) ?? 0),
        grossValueDelta: valueDelta !== null ? roundToCents((value ?? 0) - (valueBefore ?? 0)) : null,
        inProgress: year === today.year && month === today.month,
      };
    });

    // The end column: from the base when it holds the instrument, else from the first month that does.
    const lastHeld = [...months].reverse().find((ord) => rowAt(ord)) ?? null;
    let from: number | null = null;
    if (lastHeld !== null) {
      if (baseOrdinal !== null && rowAt(baseOrdinal)) from = baseOrdinal;
      else {
        const firstHeld = months.find((ord) => rowAt(ord));
        from = firstHeld !== undefined && firstHeld < lastHeld ? firstHeld : null;
      }
    }
    const unitEnd = lastHeld !== null ? unitAt(lastHeld) : null;
    const unitBase = from !== null ? unitAt(from) : null;
    let ytdValueDelta: number | null = null;
    // The euro end column starts at the base, or — net of the trades, for an instrument the base does not hold
    // and that entered with no purchase — at the value of its first month.
    const firstHeldOrd = months.find((ord) => rowAt(ord));
    const valueFrom =
      baseOrdinal !== null && netOfTrades && !rowAt(baseOrdinal) && firstHeldOrd !== undefined && entersUnbought(firstHeldOrd)
        ? firstHeldOrd
        : baseOrdinal;
    if (lastOrdinal !== null && valueFrom !== null && lastOrdinal !== valueFrom) {
      let flow = 0;
      for (let ord = valueFrom + 1; ord <= lastOrdinal; ord++) flow += flowOf(ord);
      ytdValueDelta = roundToCents((valueAt(lastOrdinal) ?? 0) - (valueAt(valueFrom) ?? 0) - flow);
    }

    rows.push({
      id,
      label: asset?.name ?? lastRow?.name ?? id,
      ticker: asset ? getAssetDisplayTicker(asset) : (lastRow?.ticker ?? ''),
      priced,
      cells,
      ytdPricePct: unitEnd !== null && unitBase !== null && unitBase > 0 ? (unitEnd / unitBase - 1) * 100 : null,
      ytdFrom: from !== null ? keyOf(from) : null,
      ytdTo: lastHeld !== null ? keyOf(lastHeld) : null,
      ytdValueDelta,
      endValue: lastOrdinal !== null ? (valueAt(lastOrdinal) ?? 0) : 0,
    });
  }

  rows.sort((a, b) => Math.abs(b.endValue) - Math.abs(a.endValue) || a.label.localeCompare(b.label, 'it'));
  return { period, columns: columns.map(keyOf), months: months.map(keyOf), rows, netOfTrades };
}

/** The years that have at least one snapshot, newest first. */
export function listMatrixYears(snapshots: readonly MonthlySnapshot[]): number[] {
  return [...new Set(snapshots.map((snapshot) => snapshot.year))].sort((a, b) => b - a);
}

/** The matrix's base of its end column: the previous December, or in «Storico» its first month. */
export function isPeriodBase(matrix: Pick<AndamentoMatrix, 'period' | 'columns'>, key: MonthKey): boolean {
  if (matrix.period === 'all') return matrix.columns.length > 0 && ordinal(matrix.columns[0]) === ordinal(key);
  return key.year === matrix.period - 1 && key.month === 12;
}

export function sameMonth(a: MonthKey | null, b: MonthKey | null): boolean {
  return a !== null && b !== null && a.year === b.year && a.month === b.month;
}

export interface AndamentoSummary {
  priced: number;
  up: number;
  down: number;
  best: { label: string; pct: number } | null;
  worst: { label: string; pct: number } | null;
}

/** What the verdict says: of the instruments with an end column, how many rose, the best and the worst. */
export function summarizeMatrix(matrix: AndamentoMatrix): AndamentoSummary {
  const measured = matrix.rows.filter((row) => row.ytdPricePct !== null) as Array<AndamentoRow & { ytdPricePct: number }>;
  const sorted = [...measured].sort((a, b) => b.ytdPricePct - a.ytdPricePct);
  return {
    priced: measured.length,
    up: measured.filter((row) => row.ytdPricePct > 0).length,
    down: measured.filter((row) => row.ytdPricePct < 0).length,
    best: sorted.length > 0 ? { label: sorted[0].label, pct: sorted[0].ytdPricePct } : null,
    worst: sorted.length > 1 ? { label: sorted[sorted.length - 1].label, pct: sorted[sorted.length - 1].ytdPricePct } : null,
  };
}

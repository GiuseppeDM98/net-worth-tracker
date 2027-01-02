/**
 * The sales of a period, read from the trade ledger — what a falling month owes to the user's own
 * trades rather than to the market.
 *
 * Why this exists: the Panoramica, Patrimonio and the periodic email decompose a month's change
 * into «mercato» (the price effect) and «the user's own flows», and used to blame the market for
 * the whole drop whenever the price effect was negative. On a lived account the
 * market explained a small part of the decline: the rest was the capital-gains tax the broker withheld
 * on an ETF sale — in regime amministrato the tax leaves the account the day of the sale, with no
 * cashflow row to explain it. The ledger knows the sale and its realized gain, so the tax can be
 * ESTIMATED (gain × the instrument's `taxRate`) and named. It stays an estimate: no loss
 * compensation (minusvalenze pregresse), no per-instrument tax regime beyond `taxRate`.
 *
 * Since 2026-09-20 a sell can carry the tax the broker REALLY withheld (`withheldTaxEur`, typed in
 * the sale form over the prefilled estimate): where it is there it replaces the estimate, sell by
 * sell, and `taxIsWithheld` says when the whole figure is a fact, so the words can drop «circa».
 * The field keeps its name (`estimatedTax`) because stored overview payloads carry it.
 *
 * SDK-free (it is read by the email Lambda): the ledger replay comes from `assetTransactionUtils`.
 */

import { replayTransactionsWithEffects, LedgerValidationError } from '@/lib/utils/assetTransactionUtils';
import { getAssetDisplayTicker } from '@/lib/utils/assetDisplay';
import { estimateSaleTax } from '@/lib/utils/saleTax';
import { DELETED_INSTRUMENT_NAME } from '@/lib/utils/deletedInstrumentName';
import type { Asset } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';

export interface PeriodSaleInstrument {
  id: string;
  /** Alias → ticker → name, like every other instrument label. */
  name: string;
  /** Net of fees, EUR. */
  proceeds: number;
  /** Realized P&L of the period's sells, fee-free (2026-11-12), EUR (negative = loss). */
  realizedGain: number;
  /**
   * The tax withheld on the sells that carry one, plus `max(taxable gain, 0) × taxRate / 100` over
   * the sells that do not — the taxable gain is the fiscal one, both fees deducted (`taxableGainEur`,
   * 2026-11-12); `null` when a sell needs the estimate and the asset carries no `taxRate`,
   * so a missing input is never printed as «0 € di tasse».
   */
  estimatedTax: number | null;
  /**
   * True when every sell of the instrument in the period carries its withheld tax. Optional like
   * the summary's: a stored overview payload predates it, and absent reads as an estimate.
   */
  taxIsWithheld?: boolean;
}

export interface PeriodSalesSummary {
  /** Net of fees, EUR, over every instrument sold in the period. */
  proceeds: number;
  realizedGain: number;
  /**
   * The period's gains and losses kept apart, sell by sell (2026-11-25): Σ of the positive realized
   * P&L and Σ of the negative one (≤ 0). `realizedGain` is their sum, and a net beside a tax paid on
   * the gains alone read as a rate past 100% (an ETF's gain is taxed at the sale, a stock's loss
   * goes to the zainetto and offsets nothing of it). Absent on a payload computed before them.
   */
  realizedGains?: number;
  realizedLosses?: number;
  /** Sum of the instruments' taxes; `null` when ANY sold instrument's is unknown. */
  estimatedTax: number | null;
  /**
   * True when the whole figure is what the broker withheld, with no estimated part. Absent on a
   * payload computed before the field existed — read as an estimate.
   */
  taxIsWithheld?: boolean;
  /** Largest proceeds first. */
  instruments: PeriodSaleInstrument[];
  /** Ledgers that failed to replay (an over-sell, a trade before its baseline) — counted, not fatal. */
  brokenLedgers: number;
  /**
   * Every purchase recorded in the same period, on ANY instrument (fees included, migration
   * baselines excluded); `null` when there was none. A FACT beside the sale, never a claim that
   * the proceeds funded it — a purchase paid from a salary looks the same in the ledger. Absent on
   * a payload computed before the field existed (overview source version 18).
   */
  purchases?: PeriodPurchases | null;
}

export interface PeriodPurchases {
  /** Σ quantity × priceEur + fees, EUR. */
  amount: number;
  /** Distinct instruments bought. */
  instrumentCount: number;
}

export interface DateRange {
  start: Date;
  end: Date;
}

/**
 * Sum the period's sells per instrument, each ledger replayed WHOLE so the realized P&L stands
 * against the PMC at the moment of the sale (a trade before the period moves the PMC of a trade
 * inside it). Returns `null` when nothing was sold in the range — «no sale» is a different fact
 * from «sold at zero».
 */
export function summarizePeriodSales(
  assets: Asset[],
  transactions: AssetTransaction[],
  range: DateRange,
): PeriodSalesSummary | null {
  const byAsset = new Map<string, AssetTransaction[]>();
  for (const transaction of transactions) {
    const list = byAsset.get(transaction.assetId) ?? [];
    list.push(transaction);
    byAsset.set(transaction.assetId, list);
  }
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const inRange = (date: Date) => date.getTime() >= range.start.getTime() && date.getTime() <= range.end.getTime();

  const instruments: PeriodSaleInstrument[] = [];
  let brokenLedgers = 0;
  let realizedGains = 0;
  let realizedLosses = 0;

  for (const [assetId, ledger] of byAsset) {
    const sold = ledger.filter((t) => t.type === 'sell' && inRange(t.date));
    if (sold.length === 0) continue;

    let effectsById: Map<string, number>;
    let taxableById: Map<string, number>;
    try {
      const { effects } = replayTransactionsWithEffects(ledger);
      effectsById = new Map(effects.map((effect) => [effect.transactionId, effect.realizedPnlEur ?? 0]));
      taxableById = new Map(effects.map((effect) => [effect.transactionId, effect.taxableGainEur ?? 0]));
    } catch (error) {
      if (!(error instanceof LedgerValidationError)) throw error;
      brokenLedgers += 1;
      continue;
    }

    const asset = assetsById.get(assetId);
    const proceeds = sold.reduce((sum, t) => sum + t.quantity * t.priceEur - (t.fees ?? 0), 0);
    const realizedGain = sold.reduce((sum, t) => sum + (effectsById.get(t.id) ?? 0), 0);
    for (const t of sold) {
      const pnl = effectsById.get(t.id) ?? 0;
      if (pnl > 0) realizedGains += pnl;
      else realizedLosses += pnl;
    }
    // The withheld tax is a fact and wins sell by sell; the estimate covers only the gain of the
    // sells that carry none (netted among themselves, as before: a loss offsets a gain).
    const withTax = sold.filter((t) => t.withheldTaxEur !== undefined);
    const withheld = withTax.reduce((sum, t) => sum + (t.withheldTaxEur ?? 0), 0);
    const taxIsWithheld = withTax.length === sold.length;
    const gainToEstimate = sold
      .filter((t) => t.withheldTaxEur === undefined)
      .reduce((sum, t) => sum + (taxableById.get(t.id) ?? 0), 0);
    const estimated = taxIsWithheld ? 0 : estimateSaleTax(gainToEstimate, asset?.taxRate);
    instruments.push({
      id: assetId,
      name: asset ? getAssetDisplayTicker(asset) : DELETED_INSTRUMENT_NAME,
      proceeds,
      realizedGain,
      estimatedTax: estimated === null ? null : withheld + estimated,
      taxIsWithheld,
    });
  }

  if (instruments.length === 0) return null;
  instruments.sort((a, b) => b.proceeds - a.proceeds);

  const bought = transactions.filter((t) => t.type === 'buy' && !t.isBaseline && inRange(t.date));
  const purchases: PeriodPurchases | null =
    bought.length === 0
      ? null
      : {
          amount: bought.reduce((sum, t) => sum + t.quantity * t.priceEur + (t.fees ?? 0), 0),
          instrumentCount: new Set(bought.map((t) => t.assetId)).size,
        };

  const taxUnknown = instruments.some((row) => row.estimatedTax === null);
  return {
    proceeds: instruments.reduce((sum, row) => sum + row.proceeds, 0),
    realizedGain: instruments.reduce((sum, row) => sum + row.realizedGain, 0),
    realizedGains,
    realizedLosses,
    estimatedTax: taxUnknown ? null : instruments.reduce((sum, row) => sum + (row.estimatedTax ?? 0), 0),
    taxIsWithheld: instruments.every((row) => row.taxIsWithheld === true),
    instruments,
    brokenLedgers,
    purchases,
  };
}

/**
 * Why a period fell, in the order the three verdicts (Panoramica, Patrimonio, email) all use — ONE
 * decision so the three surfaces can never disagree on the cause.
 *
 *   - `taxes-despite-market` the market gained and the estimated tax on the period's sales is at
 *                            least half of the whole drop: the tax IS the story, and the headline
 *                            names it (owner's call, 2026-09-13 — on a lived account a month
 *                            fell by 4.000 € with the market at +200 € and 4.100 € of withholding (round figures),
 *                            and «nonostante il mercato» stopped one step short of the cause)
 *   - `despite-market`     the market gained: the user's own flows explain the whole drop
 *   - `taxes-over-market`  the market lost, and the estimated tax on the period's sales lost more
 *   - `market-and-taxes`   the market lost more than the tax did, but both weighed
 *   - `flows-over-market`  the market lost, no sale explains it, and the own flows outweigh it
 *   - `market`             the market lost and nothing else is known to have weighed more
 *   - `unknown`            no market effect measured
 *
 * `ownFlows` is «Δ − market» where the caller can measure it (the Panoramica; the email has its
 * own exact split and passes null).
 */
/** A part of a change is worth a clause from this many euro… */
const MATERIAL_MIN_EUR = 100;
/** …and from this share of the change, whichever is larger. */
const MATERIAL_MIN_SHARE = 0.05;

/**
 * Whether `amount` is worth naming beside a change of `total`: at least max(100 €, 5% of the
 * change). The ONE rule for «altre variazioni» (`isMaterialOtherChange`) and for the tax on a
 * period's sales (`isMaterialSalesTax`).
 */
export function isMaterialAmount(amount: number, total: number): boolean {
  return Math.abs(amount) >= Math.max(MATERIAL_MIN_EUR, Math.abs(total) * MATERIAL_MIN_SHARE);
}

/**
 * Whether the tax on a period's sales is a cause the headline names, and a month worth restating
 * without it (owner, 2026-11-16: 2 € withheld on a sale headed «il mercato ha pesato, e con lui le
 * tasse sulle vendite»). Below the rule the tax stays a fact of the sentence — «e pagato 2 € di
 * tasse» — and nothing more.
 */
export function isMaterialSalesTax(tax: number | null, delta: number): boolean {
  return tax !== null && tax > 0 && isMaterialAmount(tax, delta);
}

export type DeclineCause =
  | 'taxes-despite-market'
  | 'despite-market'
  | 'taxes-over-market'
  | 'market-and-taxes'
  | 'flows-over-market'
  | 'market'
  | 'unknown';

export function resolveDeclineCause(input: {
  marketEffect: number | null;
  ownFlows: number | null;
  salesTax: number | null;
  /** The change itself, for the tax's materiality; defaults to market + own flows (the email passes it). */
  delta?: number;
}): DeclineCause {
  const { marketEffect, ownFlows } = input;
  if (marketEffect === null) return 'unknown';
  // An immaterial tax is no cause: the headline reads as if there were none (`isMaterialSalesTax`).
  const delta = input.delta ?? marketEffect + (ownFlows ?? 0);
  const salesTax = isMaterialSalesTax(input.salesTax, delta) ? input.salesTax : null;
  if (marketEffect >= 0) {
    // The whole drop is «Δ = market + own flows»; the tax explains it when it is at least half
    // of it. A caller without the own-flows half (the email) cannot measure the drop and keeps
    // the plain «despite-market» — never a guess from the tax alone.
    const drop = ownFlows === null ? null : -(marketEffect + ownFlows);
    if (drop !== null && drop > 0 && salesTax !== null && salesTax > 0 && salesTax >= drop / 2) {
      return 'taxes-despite-market';
    }
    return 'despite-market';
  }
  const marketLoss = Math.abs(marketEffect);
  if (salesTax !== null && salesTax > 0) {
    return salesTax >= marketLoss ? 'taxes-over-market' : 'market-and-taxes';
  }
  if (ownFlows !== null && ownFlows < 0 && Math.abs(ownFlows) > marketLoss) return 'flows-over-market';
  return 'market';
}

/**
 * Below this monthly change (in percent of the total) a period is «in pari» rather than «cresce».
 */
export const FLAT_PERIOD_PCT = 0.5;

/**
 * A period that did NOT fall, but only because the tax on its sales took the growth: the
 * counterpart of `taxes-despite-market` for the other sign. A month that
 * closed at +100 € (+0,04%) with 4.000 € of estimated withholding on an ETF sale (round figures) had the headline
 * read «Settembre sta andando bene» (owner's call, 2026-09-19).
 *
 *   - `flat`    the tax took at least half of the gross growth (Δ + tax) and what is left is
 *               below `FLAT_PERIOD_PCT` — «è in pari: le tasse … si sono prese la crescita»
 *   - `eroded`  the tax took at least half of the gross growth, and the period still grew
 *               visibly — «cresce, ma le tasse … si sono prese più di metà della crescita»
 *   - `null`    a falling period (`resolveDeclineCause` owns it), no taxed sale, or a tax that
 *               took less than half
 *
 * «At least half of Δ + tax» is simply «tax ≥ Δ». Needs only the delta and the tax, so the three
 * verdicts — the email included, which has no own-flows half — reach it alike.
 */
export type TaxedGrowth = 'flat' | 'eroded';

export function resolveTaxedGrowth(input: {
  delta: number;
  /** `null` when the period opened at or below zero: no percentage, so never «flat». */
  deltaPct: number | null;
  salesTax: number | null;
}): TaxedGrowth | null {
  const { delta, deltaPct, salesTax } = input;
  if (delta < 0 || !isMaterialSalesTax(salesTax, delta) || salesTax! < delta) return null;
  return deltaPct !== null && Math.abs(deltaPct) < FLAT_PERIOD_PCT ? 'flat' : 'eroded';
}

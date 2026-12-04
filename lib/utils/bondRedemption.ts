/**
 * A bond past its maturity and still held: its redemption is PROPOSED, never written by itself
 * (owner, 2026-12-04). The row in Patrimonio says it is to be recorded, and its button opens the trade
 * form on a sale already filled in: every unit, at 100 (the nominal, for a bond priced in euro), on the
 * maturity day. The last coupon and the final premium are Dividendi's records: never in this price.
 */
import type { Asset } from '@/types/assets';
import { effectiveBondNominal, isBondQuotedInPercent } from '@/lib/utils/bondPricing';
import { resolveInflationIndexation } from '@/lib/utils/couponUtils';
import { getItalyDateIso, toDate } from '@/lib/utils/dateHelpers';

/** The maturity as an Italian day, or null for what is not a bond with a valid one. */
function maturityDayIso(asset: Pick<Asset, 'type' | 'bondDetails'>): string | null {
  if (asset.type !== 'bond' || !asset.bondDetails?.maturityDate) return null;
  const maturity = toDate(asset.bondDetails.maturityDate);
  return Number.isNaN(maturity.getTime()) ? null : getItalyDateIso(maturity);
}

/** Whether the redemption is still to be recorded: something held, on the maturity day or after. */
export function awaitsRedemption(asset: Pick<Asset, 'type' | 'quantity' | 'bondDetails'>, now: Date): boolean {
  const maturityIso = maturityDayIso(asset);
  return maturityIso !== null && asset.quantity > 0 && maturityIso <= getItalyDateIso(now);
}

export interface RedemptionPrefill {
  type: 'sell';
  quantity: number;
  date: Date;
  pricePerUnit: number;
  /** Of the maturity day: null asks for it. Only on a bond indexed to the euro area's inflation. */
  indexationCoefficient?: number | null;
  note: string;
  hint: string;
}

/** The sale the trade form opens on; undefined when there is no redemption to record. */
export function redemptionPrefill(asset: Asset, now: Date): RedemptionPrefill | undefined {
  if (!awaitsRedemption(asset, now)) return undefined;
  const details = asset.bondDetails!;
  const maturityIso = maturityDayIso(asset)!;
  const isIndexed = resolveInflationIndexation(details) === 'euro';
  const announced = isIndexed
    ? details.indexationCoefficients?.find((entry) => getItalyDateIso(toDate(entry.date)) === maturityIso)?.coefficient
    : undefined;
  return {
    type: 'sell',
    quantity: asset.quantity,
    date: toDate(details.maturityDate),
    pricePerUnit: isBondQuotedInPercent(asset) ? 100 : effectiveBondNominal(details.nominalValue),
    ...(isIndexed ? { indexationCoefficient: announced ?? null } : {}),
    note: 'Rimborso a scadenza',
    hint:
      'Rimborso alla scadenza, al valore nominale. L’ultima cedola e il premio finale sono nei Dividendi: non vanno aggiunti al prezzo.' +
      (isIndexed ? ' Scrivi il coefficiente del giorno di scadenza; se è sotto 1 scrivi 1, perché si rimborsa almeno il nominale.' : ''),
  };
}

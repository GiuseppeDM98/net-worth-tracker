/**
 * A bond's final premium is owed on the units bought at issue and never sold (2026-11-23).
 *
 * Until then the maturity record took the whole quantity held, so a second purchase on the market
 * raised a premium nobody will pay. `finalPremiumQuantity` counts the entitled units: absent, the
 * whole position; a purchase never raises it, a sale lowers it when the holding falls below. The
 * rule, the trade form's lines and the toasts live here, pure: no test imports a dialog for them.
 */
import type { BondDetails } from '@/types/assets';
import { effectiveBondNominal } from '@/lib/utils/bondPricing';
import { getItalyDateIso, toDate } from '@/lib/utils/dateHelpers';
import { settlementDayIso } from '@/lib/utils/dividendEntitlement';
import { stripFloatNoise } from '@/lib/utils/floatNoise';
import { formatCurrency } from '@/lib/utils/formatters';

const EPSILON = 1e-9;
const formatUnits = (value: number): string => new Intl.NumberFormat('it-IT', { maximumFractionDigits: 6 }).format(value);

export type PremiumFields = Pick<BondDetails, 'finalPremiumRate' | 'finalPremiumQuantity' | 'nominalValue' | 'maturityDate'>;

/** Whether the details name a premium at maturity at all. */
export function hasFinalPremium(details: PremiumFields | null | undefined): details is PremiumFields {
  return !!details && typeof details.finalPremiumRate === 'number' && details.finalPremiumRate > 0;
}

/**
 * The premium details of an ASSET, null when it has none. Only a bond: `bondDetails` survive a
 * change of type, and an ETF that was once typed as a bond pays no premium.
 */
export function premiumDetailsOf(asset: { type: string; bondDetails?: PremiumFields | null }): PremiumFields | null {
  return asset.type === 'bond' && hasFinalPremium(asset.bondDetails) ? asset.bondDetails : null;
}

/** Whether a trade of `tradeDayIso` settles before the maturity: only such a trade changes who is owed the premium. */
export function settlesBeforeMaturity(details: PremiumFields, tradeDayIso: string): boolean {
  return !details.maturityDate || settlementDayIso(tradeDayIso) < getItalyDateIso(toDate(details.maturityDate));
}

/** The premium of ONE unit, in the bond's currency. */
export function premiumPerUnit(details: PremiumFields): number {
  return stripFloatNoise(((details.finalPremiumRate ?? 0) / 100) * effectiveBondNominal(details.nominalValue));
}

/** The units the premium is owed on: the stored count capped by what is held; everything held while none is stored. */
export function premiumEntitledQuantity(quantity: number, details: PremiumFields | null | undefined): number {
  if (!hasFinalPremium(details)) return 0;
  const held = Math.max(0, quantity);
  const stored = details.finalPremiumQuantity;
  return stored === undefined ? held : Math.min(held, Math.max(0, stored));
}

/**
 * The premium an asset still owes on `todayIso`, with the units it is owed on; null when nothing is left to
 * receive. From the maturity day on there is none: a bond waiting for its redemption to be recorded has no
 * premium to lose (owner, 2026-12-04).
 */
export function outstandingPremiumOf(
  asset: { type: string; quantity: number; bondDetails?: PremiumFields | null },
  todayIso: string
): { details: PremiumFields; units: number } | null {
  const details = premiumDetailsOf(asset);
  const units = premiumEntitledQuantity(asset.quantity, details);
  if (!details || !(units > 0)) return null;
  if (details.maturityDate && getItalyDateIso(toDate(details.maturityDate)) <= todayIso) return null;
  return { details, units };
}

/**
 * What a ledger mutation writes in `finalPremiumQuantity`, or undefined to leave the field alone.
 * A missing count is stored only by a trade CREATED on a bond that already holds something; a trade
 * settled on the maturity day or after — the redemption — changes nothing.
 */
export function nextPremiumQuantity(input: {
  details: PremiumFields | null | undefined;
  quantityBefore: number;
  quantityAfter: number;
  isNewTrade: boolean;
  /** The Italian day of the trade written, edited or deleted. */
  tradeDayIso: string;
}): number | undefined {
  const { details, quantityBefore, quantityAfter, isNewTrade, tradeDayIso } = input;
  if (!hasFinalPremium(details) || !settlesBeforeMaturity(details, tradeDayIso)) return undefined;
  const after = Math.max(0, quantityAfter);
  const stored = details.finalPremiumQuantity;
  if (stored === undefined) {
    if (!isNewTrade || quantityBefore <= EPSILON) return undefined;
    return stripFloatNoise(Math.min(quantityBefore, after));
  }
  const next = stripFloatNoise(Math.min(Math.max(0, stored), after));
  return Math.abs(next - stored) < EPSILON ? undefined : next;
}

/** The premium a sale gives up — units and gross amount in the bond's currency — or null when it gives up none. */
export function premiumLostBySale(input: {
  sellQuantity: number;
  heldQuantity: number;
  details: PremiumFields | null | undefined;
}): { units: number; gross: number } | null {
  const { sellQuantity, heldQuantity, details } = input;
  if (!hasFinalPremium(details) || !(sellQuantity > 0)) return null;
  const entitled = premiumEntitledQuantity(heldQuantity, details);
  const units = entitled - Math.max(0, heldQuantity - sellQuantity);
  if (units <= EPSILON) return null;
  return { units, gross: stripFloatNoise(units * premiumPerUnit(details)) };
}

/** The premium line under a trade's quantity: null when there is nothing to say. Never blocks the save. */
export function describePremiumWarning(input: {
  type: 'buy' | 'sell' | 'adjustment';
  quantity: number | undefined;
  heldQuantity: number;
  asset: { type: string; bondDetails?: PremiumFields | null };
  currency: string;
  /** The trade's own day, as the form holds it. */
  tradeDayIso: string;
}): string | null {
  const { type, quantity, heldQuantity, asset, currency, tradeDayIso } = input;
  const details = premiumDetailsOf(asset);
  if (!details || quantity === undefined || isNaN(quantity) || quantity <= 0) return null;
  if (!settlesBeforeMaturity(details, tradeDayIso)) return null;
  if (type === 'sell') {
    const lost = premiumLostBySale({ sellQuantity: quantity, heldQuantity, details });
    if (!lost) return null;
    return `Vendendo perdi il premio finale su ${formatUnits(lost.units)} unità: ${formatCurrency(lost.gross, currency)} lordi a scadenza. Puoi salvare comunque.`;
  }
  if (type === 'buy' && heldQuantity > 0) {
    const entitled = premiumEntitledQuantity(heldQuantity, details);
    return entitled > EPSILON
      ? `Le unità comprate ora non danno diritto al premio finale: spetta alle ${formatUnits(entitled)} già possedute.`
      : 'Le unità comprate ora non danno diritto al premio finale.';
  }
  return null;
}

/** The toast line after a trade that removed entitled units, or null. */
export function describePremiumOutcome(premium: { entitled: number; lost: number } | undefined): string | null {
  if (!premium) return null;
  return `Premio finale: ora spetta su ${formatUnits(premium.entitled)} unità (${formatUnits(premium.lost)} in meno). Se non è così, correggi «Unità con diritto al premio» nella scheda dell'obbligazione.`;
}

export const PREMIUM_CHECK_REMINDER = "Controlla le unità con diritto al premio nella scheda dell'obbligazione.";

/**
 * After an edit or a delete of a purchase or a sale on a bond that stores its count: the count does not
 * follow the correction, the owner is reminded (2026-11-23 the purchases, 2026-12-04 the sales — a deleted
 * sale does not give its units back). `wasOrIsTrade`: the operation was a purchase or a sale before the
 * edit, or is one after it; an adjustment is neither.
 */
export function describePremiumReminder(input: {
  op: 'create' | 'update' | 'delete';
  wasOrIsTrade: boolean;
  asset: { type: string; bondDetails?: PremiumFields | null };
}): string | null {
  if (input.op === 'create' || !input.wasOrIsTrade) return null;
  return premiumDetailsOf(input.asset)?.finalPremiumQuantity !== undefined ? PREMIUM_CHECK_REMINDER : null;
}

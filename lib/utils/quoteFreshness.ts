/**
 * What a quoted instrument's price is worth trusting (2026-12-07): the time of its quote and the
 * currency it came in.
 *
 * «prezzi aggiornati oggi alle 18:05» is the FRESHEST quote of the account: a ticker that stopped
 * answering in October hides behind it, its position frozen at the October price in every total. The
 * price job stores the market's time beside each price (`Asset.lastQuoteAt`) and marks the instrument
 * whose quote came in another currency than its operations (`Asset.quoteCurrencyMismatch`, where it
 * writes no price at all); this reads the two as ONE warning for the instrument's row on Patrimonio.
 *
 * Silent wherever the question has no answer: a value typed by hand (no market price, or automatic
 * updates switched off), nothing held, a price whose time was never stored — an instrument priced
 * before 2026-12-07 says nothing until its next quote.
 */
import { requiresManualPricing } from '@/lib/utils/assetPricing';
import type { QuoteStamp } from '@/lib/utils/quoteStamp';
import type { Asset } from '@/types/assets';

/**
 * Days after which a quote reads as standing still. The longest closure of the market is Easter's:
 * Thursday's close is the last quote until Tuesday's, which the daily job writes in the evening — five
 * days and some hours (the same at Christmas, when 24, 25 and 26 December meet a weekend). Seven leaves
 * a missed run of the job on top of it, and still names a ticker that stopped answering within the week.
 */
export const STALE_QUOTE_DAYS = 7;

const DAY_MS = 86_400_000;

/** True when a quote's currency is not the instrument's — compared as written by the price paths, pence already read as pounds. */
export function quoteCurrencyDiffers(stored: string | undefined | null, quoted: string | undefined | null): boolean {
  const a = typeof stored === 'string' ? stored.trim().toUpperCase() : '';
  const b = typeof quoted === 'string' ? quoted.trim().toUpperCase() : '';
  return a !== '' && b !== '' && a !== b;
}

/**
 * The stamp of one fetch, or null when no quote came (nothing is known: the two fields stay).
 * `readAt` is for a source whose page carries no time — Borsa Italiana's, as in the price job.
 */
export function resolveQuoteStamp(fetched: { price: number; refusedCurrency?: string; quotedAt?: string | null; readAt?: Date }): QuoteStamp | null {
  if (fetched.refusedCurrency?.trim()) return { kind: 'refused', quoted: fetched.refusedCurrency.trim().toUpperCase() };
  if (!(fetched.price > 0)) return null;
  const time = fetched.quotedAt ? new Date(fetched.quotedAt) : (fetched.readAt ?? null);
  return { kind: 'taken', quotedAt: time && !Number.isNaN(time.getTime()) ? time : null };
}

export type QuoteWarning =
  /** The quote is in `quoted`, the operations in `stored`: no price is written until the ticker changes. */
  | { kind: 'currency'; stored: string; quoted: string }
  /** The last price the market gave is of `since`. */
  | { kind: 'stale'; since: Date };

type QuotedAssetFields = Pick<Asset, 'type' | 'subCategory' | 'autoUpdatePrice' | 'quantity' | 'currency'> & {
  lastQuoteAt?: unknown;
  quoteCurrencyMismatch?: unknown;
};

/** A stored instant in whatever shape it reaches the client: a Date, a Firestore Timestamp, an ISO string. */
function readInstant(value: unknown): Date | null {
  let date: Date | null = null;
  if (value instanceof Date) date = value;
  else if (typeof value === 'string') date = new Date(value);
  else if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') date = value.toDate() as Date;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/** The one warning a quoted instrument's row carries, or null. The currency comes first: it is why the price stands still. */
export function resolveQuoteWarning(asset: QuotedAssetFields, now: Date): QuoteWarning | null {
  if (requiresManualPricing(asset) || !asset.quantity) return null;

  const quoted = typeof asset.quoteCurrencyMismatch === 'string' ? asset.quoteCurrencyMismatch : null;
  if (quoted && quoteCurrencyDiffers(asset.currency, quoted)) {
    return { kind: 'currency', stored: asset.currency.toUpperCase(), quoted: quoted.toUpperCase() };
  }

  const since = readInstant(asset.lastQuoteAt);
  if (since && now.getTime() - since.getTime() > STALE_QUOTE_DAYS * DAY_MS) return { kind: 'stale', since };
  return null;
}

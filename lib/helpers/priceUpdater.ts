import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import {
  getMultipleQuotes,
  getQuote,
  shouldUpdatePrice,
} from '@/lib/services/yahooFinanceService';
import { getBondPriceByIsin } from '@/lib/services/borsaItalianaBondScraperService';
import { convertToEur } from '@/lib/services/currencyConversionService';
import { resolveBondPrice } from '@/lib/utils/bondPricing';
import { latestIndexationCoefficient, resolveInflationIndexation } from '@/lib/utils/couponUtils';
import { quoteCurrencyDiffers } from '@/lib/utils/quoteFreshness';
import { Asset } from '@/types/assets';

/**
 * A Borsa Italiana quote (% of par) as euro per unit for this bond: the ONE pricing rule of
 * `lib/utils/bondPricing.ts`, with the nominal per unit (1 € when unset — the quantity is then the
 * nominal in euro) and, for a BTP€i, the latest indexation coefficient the user has entered.
 * Example: 104.2 % × 1.000 € nominal = 1.042 € per lot; 93 % with no nominal = 0,93 € per unit.
 */
function bondQuoteToEurPerUnit(bond: Asset, quote: number, now: Date): number {
  const bondDetails = bond.bondDetails;
  const indexationCoefficient =
    bondDetails && resolveInflationIndexation(bondDetails) === 'euro'
      ? (latestIndexationCoefficient(bondDetails.indexationCoefficients, now) ?? undefined)
      : undefined;
  return resolveBondPrice(quote, { nominalValue: bondDetails?.nominalValue, indexationCoefficient }, true);
}

/** An instrument the job left as it was: its quote is in another currency than its operations. */
export interface QuoteCurrencyMismatch {
  ticker: string;
  stored: string;
  quoted: string;
}

export interface PriceUpdateResult {
  updated: number;
  /** Every ticker left without a fresh price, the mismatched ones included. */
  failed: string[];
  currencyMismatch: QuoteCurrencyMismatch[];
  message: string;
}

/**
 * The market's time of a quote for the Asset document (`lastQuoteAt`), or the sentinel that removes
 * the field when the source gives none: a price of unknown age never keeps an older price's time.
 */
function quoteTimeField(quotedAt: string | undefined): Date | FieldValue {
  const time = quotedAt ? new Date(quotedAt) : null;
  return time && !Number.isNaN(time.getTime()) ? time : FieldValue.delete();
}

/**
 * Update prices for all assets of a user
 *
 * This is called before creating snapshots to ensure fresh market data.
 * Uses two-level filtering:
 * 1. Asset type capability (e.g., stocks/ETFs support updates; cash/real estate don't)
 * 2. User preference (autoUpdatePrice flag allows per-asset control)
 *
 * @param userId - User ID to update assets for
 * @returns Update result with count of successful and failed updates
 */
export async function updateUserAssetPrices(
  userId: string
): Promise<PriceUpdateResult> {
  try {
    // Get all assets using Firebase Admin SDK
    const assetsRef = adminDb.collection('assets');
    const snapshot = await assetsRef.where('userId', '==', userId).get();

    if (snapshot.empty) {
      return {
        updated: 0,
        failed: [],
        currencyMismatch: [],
        message: 'No assets found',
      };
    }

    const allAssets = snapshot.docs.map(
      (doc) => ({ id: doc.id, ...doc.data() }) as Asset
    );

    // Filter assets that need price updates
    // Two-level filtering ensures both capability and user intent:
    // 1. Type capability: Can this asset type be updated? (stocks: yes, cash: no)
    // 2. User preference: Does the user want auto-updates for this specific asset?
    const updatableAssets = allAssets.filter((asset) => {
      // First check if the asset type supports price updates (e.g., not cash, realestate)
      // This is type-level filtering: certain asset classes don't have market prices
      const typeSupportsUpdate = shouldUpdatePrice(asset.type, asset.subCategory);

      // Then check if the user wants automatic updates for this specific asset
      // Default to true if undefined for backwards compatibility (assets created before this flag existed)
      // This allows users to disable auto-updates for specific assets even if type supports it
      const wantsAutoUpdate = asset.autoUpdatePrice !== false;

      return typeSupportsUpdate && wantsAutoUpdate;
    });

    if (updatableAssets.length === 0) {
      return {
        updated: 0,
        failed: [],
        currencyMismatch: [],
        message: 'No assets require price updates',
      };
    }

    // Separate bonds with ISIN for Borsa Italiana scraping
    const bondsWithIsin = updatableAssets.filter(
      (asset): asset is Asset & { isin: string } =>
        asset.type === 'bond' &&
        asset.assetClass === 'bonds' &&
        typeof asset.isin === 'string' &&
        asset.isin.trim().length > 0
    );

    const otherAssets = updatableAssets.filter((asset) =>
      !(asset.type === 'bond' && asset.assetClass === 'bonds' && asset.isin)
    );

    console.log(`[Price Update] Bonds with ISIN: ${bondsWithIsin.length}`);
    console.log(`[Price Update] Other assets: ${otherAssets.length}`);

    // Track results
    const updated: string[] = [];
    const failed: string[] = [];
    const currencyMismatch: QuoteCurrencyMismatch[] = [];

    // Process bonds via Borsa Italiana scraper (with Yahoo Finance fallback)
    for (const bond of bondsWithIsin) {
      try {
        console.log(`[Bond Update] Processing ${bond.ticker} (ISIN: ${bond.isin})`);

        // Try Borsa Italiana scraper first
        const bondPrice = await getBondPriceByIsin(bond.isin);

        if (bondPrice && bondPrice.price && bondPrice.price > 0) {
          // Bond prices from Borsa Italiana are quoted as % of par (e.g. 104.2 = 104.2%): convert
          // to EUR per unit so that totalValue = currentPrice × quantity is correct.
          const adjustedPrice = bondQuoteToEurPerUnit(bond, bondPrice.price, new Date());

          const assetRef = adminDb.collection('assets').doc(bond.id);
          // Borsa Italiana's page carries no time this scraper reads: the quote's time is the read's.
          await assetRef.update({
            currentPrice: adjustedPrice,
            lastPriceUpdate: new Date(),
            lastQuoteAt: new Date(),
            // A quote in % of par has no currency to differ: a mark left on the bond (by the form
            // before 2026-12-07's second review) goes with the first price written.
            quoteCurrencyMismatch: FieldValue.delete(),
            updatedAt: new Date(),
          });
          updated.push(`${bond.ticker} (BI-${bondPrice.priceType})`);
          console.log(`[Bond Update] ${bond.ticker}: Updated from Borsa Italiana (${bondPrice.priceType}): ${bondPrice.price}% → €${adjustedPrice}`);
        } else {
          // Fallback to Yahoo Finance
          console.log(`[Bond Update] ${bond.ticker}: Borsa Italiana returned null, falling back to Yahoo Finance`);
          const quote = await getQuote(bond.ticker);

          if (quote && quote.price !== null && quote.price > 0) {
            // Same % → EUR conversion for Yahoo Finance fallback
            const adjustedPrice = bondQuoteToEurPerUnit(bond, quote.price, new Date());

            const assetRef = adminDb.collection('assets').doc(bond.id);
            await assetRef.update({
              currentPrice: adjustedPrice,
              lastPriceUpdate: new Date(),
              lastQuoteAt: quoteTimeField(quote.quotedAt),
              quoteCurrencyMismatch: FieldValue.delete(),
              updatedAt: new Date(),
            });
            updated.push(`${bond.ticker} (YF-fallback)`);
            console.log(`[Bond Update] ${bond.ticker}: Updated from Yahoo Finance fallback: ${quote.price}% → €${adjustedPrice}`);
          } else {
            failed.push(bond.ticker);
            console.warn(`[Bond Update] ${bond.ticker}: Both Borsa Italiana and Yahoo Finance failed`);
          }
        }
      } catch (error) {
        console.error(`[Bond Update] Error updating ${bond.ticker}:`, error);
        failed.push(bond.ticker);
      }
    }

    // Extract unique tickers for other assets. An empty ticker never reaches Yahoo, whatever its
    // source (2026-11-20: an instrument created without a symbol).
    const tickers = [
      ...new Set(otherAssets.map((asset) => asset.ticker)),
    ].filter((ticker) => typeof ticker === 'string' && ticker.trim() !== '');

    // Fetch quotes from Yahoo Finance
    const quotes = await getMultipleQuotes(tickers);

    // Update asset prices using Admin SDK (for non-bond assets)
    for (const asset of otherAssets) {
      const quote = quotes.get(asset.ticker);

      if (quote && quote.price !== null && quote.price > 0) {
        try {
          const assetRef = adminDb.collection('assets').doc(asset.id);

          // Build the update payload: the price from Yahoo, in the instrument's own currency (see
          // below). For non-EUR assets, also convert to EUR so that calculateAssetValue() can return a
          // correct EUR total without async FX calls at read time.

          // Yahoo Finance returns LSE prices in GBp (pence), not GBP (pounds).
          // Normalize to GBP by dividing by 100 so the FX conversion and stored
          // price are in the correct unit (e.g. SWDA.L: 4874 GBp → 48.74 GBP).
          const isGBp = quote.currency === 'GBp';
          const normalizedPrice = isGBp ? quote.price / 100 : quote.price;
          const normalizedCurrency = isGBp ? 'GBP' : quote.currency;

          // An instrument's currency never changes here (2026-12-07): it is the owner's pick or the
          // one its operations are recorded in, and a trade's euro side is read through it — a quote
          // in another currency (the same fund's line on another exchange, typed as ticker) would
          // re-read every later purchase at the wrong rate. No price is written either (it would sit
          // under the wrong currency): the instrument is marked and named, and its row on Patrimonio
          // says why the price stands still. The currency is changed in the form, which takes the
          // quote's on a save wherever it is not locked. A document with no currency takes the quote's.
          if (quoteCurrencyDiffers(asset.currency, normalizedCurrency)) {
            await assetRef.update({ quoteCurrencyMismatch: normalizedCurrency.toUpperCase(), updatedAt: new Date() });
            failed.push(asset.ticker);
            currencyMismatch.push({ ticker: asset.ticker, stored: asset.currency.toUpperCase(), quoted: normalizedCurrency.toUpperCase() });
            console.warn(`[Price Update] ${asset.ticker}: quoted in ${normalizedCurrency}, recorded in ${asset.currency} — price not written`);
            continue;
          }

          const updatePayload: Record<string, unknown> = {
            currentPrice: normalizedPrice,
            currency: normalizedCurrency,
            lastPriceUpdate: new Date(),
            lastQuoteAt: quoteTimeField(quote.quotedAt),
            quoteCurrencyMismatch: FieldValue.delete(),
            updatedAt: new Date(),
          };

          if (normalizedCurrency && normalizedCurrency.toUpperCase() !== 'EUR') {
            try {
              updatePayload.currentPriceEur = await convertToEur(normalizedPrice, normalizedCurrency);
            } catch (fxError) {
              // FX conversion failure must not abort the price update.
              // The stale or missing currentPriceEur means the portfolio total
              // will fall back to the native price, which is wrong but recoverable
              // on the next successful price update.
              console.warn(`[Price Update] FX conversion failed for ${asset.ticker} (${normalizedCurrency}→EUR):`, fxError);
            }
          }

          await assetRef.update(updatePayload);
          updated.push(asset.ticker);
        } catch (error) {
          console.error(`Failed to update ${asset.ticker}:`, error);
          failed.push(asset.ticker);
        }
      } else {
        failed.push(asset.ticker);
      }
    }

    return {
      updated: updated.length,
      failed,
      currencyMismatch,
      message: `Updated ${updated.length} assets, ${failed.length} failed`,
    };
  } catch (error) {
    console.error('Error updating prices:', error);
    throw new Error('Failed to update asset prices');
  }
}

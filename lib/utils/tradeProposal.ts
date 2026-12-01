/**
 * A purchase or a sale told to the Assistente (2026-11-23): the block the model writes, and its
 * resolution against what the account holds. Pure — the instruments, the accounts and the quote
 * come in; the card writes.
 */
import { z } from 'zod';
import type { Asset, AssetClass, AssetFormData, AssetType } from '@/types/assets';
import type { AssetTransactionFormData } from '@/types/assetTransactions';
import { isLedgerAssetType } from '@/types/assetTransactions';
import { isListedCurrency, normalizeCurrencyAmount } from '@/lib/constants/currencies';
import { roundToCents } from '@/lib/utils/cents';
import { isCalendarDate } from '@/lib/utils/expenseProposal';
import { nativeTotal } from '@/lib/utils/tradeFx';

import { NEW_INSTRUMENT_TYPES } from '@/lib/utils/tradeProposalBlock';

// The constants live apart, for the Assistente's first load (`tradeProposalBlock.ts`).
export {
  NEW_INSTRUMENT_TYPES,
  TRADE_PROPOSAL_LANGUAGE,
  TRADE_PROPOSALS_MAX_PER_MESSAGE,
  TRADE_TYPE_LABELS,
} from '@/lib/utils/tradeProposalBlock';

// Any three letters: an unlisted or a mistyped currency is the card's to refuse, not a block printed as code.
const currencyCode = z.string().trim().length(3);

export const tradeProposalSchema = z
  .object({
    kind: z.enum(['buy', 'sell']),
    // An [id] of the STRUMENTI block, or a new instrument — never both.
    assetId: z.string().min(1).optional(),
    newInstrument: z
      .object({
        type: z.enum(NEW_INSTRUMENT_TYPES),
        ticker: z.string().trim().min(1).max(20),
        name: z.string().trim().min(1).max(80),
        // What the model believes the ticker quotes in; the quote decides.
        currency: currencyCode,
        // A malformed ISIN is dropped, not a reason to lose the proposal.
        isin: z.string().trim().toUpperCase().regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/).optional().catch(undefined),
      })
      .optional(),
    dateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isCalendarDate),
    // A bond: the nominal in euro.
    quantity: z.number().positive().max(1_000_000_000),
    // Per unit, as the user said it. A bond: the quote in percent of par.
    pricePerUnit: z.number().positive().max(100_000_000),
    // The currency the user said the price in, when it is not the instrument's («a 180 euro» on a USD share).
    priceCurrency: currencyCode.optional(),
    // In the instrument's currency; 0 = no fee.
    fees: z.number().min(0).max(1_000_000).optional(),
    // Another currency only: what the statement debited (buy, fee included) or credited (sell, net of the fee).
    settledTotalEur: z.number().positive().max(1_000_000_000).optional(),
    accountId: z.string().min(1).optional(),
    withheldTaxEur: z.number().min(0).max(100_000_000).optional(),
    note: z.string().max(200).optional(),
    reason: z.string().min(1).max(240),
  })
  .superRefine((p, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (Boolean(p.assetId) === Boolean(p.newInstrument)) issue('exactly one of assetId and newInstrument');
    if (p.kind === 'sell' && p.newInstrument) issue('a sale names an instrument held');
    if (p.kind === 'buy' && p.withheldTaxEur !== undefined) issue('only a sale withholds tax');
  });

export type TradeProposal = z.infer<typeof tradeProposalSchema>;

export function parseTradeProposal(raw: string): TradeProposal | null {
  try {
    const parsed = tradeProposalSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The class a new instrument takes from its type (the asset form's `TYPE_TO_CLASS`, for the ledger types). */
export const LEDGER_TYPE_CLASS: Record<(typeof NEW_INSTRUMENT_TYPES)[number], AssetClass> = {
  stock: 'equity',
  etf: 'equity',
  crypto: 'crypto',
  commodity: 'commodity',
  bond: 'bonds',
};

export interface TradeProposalRefs {
  /** Every instrument of the ledger types, the zeroed ones included. */
  instruments: Asset[];
  cashAssets: Asset[];
  /** The trade ledger was initialised; null until its meta has answered. */
  ledgerReady: boolean | null;
}

/** What the quote service said of a new instrument's ticker. */
export type TickerQuote =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'found'; price: number; currency: string; priceEur?: number };

export const TRADE_PROBLEM = {
  unknownInstrument: 'Strumento non trovato: è stato eliminato o rinominato',
  notLedger: 'Questo strumento non si muove con le operazioni',
  unknownAccount: 'Conto non trovato',
  foreignAccount: 'Il conto di regolamento deve essere in euro',
  futureDate: 'Una operazione non può avere una data futura',
  ledgerOff: 'Il registro operazioni non è ancora attivo: apri Patrimonio, si avvia da solo',
  oversell: (held: number) => `Ne possiedi ${held.toLocaleString('it-IT', { maximumFractionDigits: 8 })}: non puoi venderne di più`,
  tickerMissing: 'Il ticker non ha una quotazione: controlla il simbolo',
  currencyMismatch: (instrument: string, said: string) =>
    `Lo strumento è quotato in ${instrument}: il prezzo che hai scritto è in ${said}. Correggi il prezzo.`,
  unlistedCurrency: (currency: string) => `Uno strumento in ${currency} non si crea dalla chat: aggiungilo da Patrimonio`,
  feeOverTotal: 'La commissione supera il controvalore della vendita',
  duplicate: (name: string) => `Hai già «${name}»: l'operazione va su quello`,
  totalOnEuro: 'ignorato: totale in euro (lo strumento è in euro)',
} as const;

/** Shown while the card waits (the ticker check, the ledger's meta): no red line, «Conferma» off. */
export const TRADE_WAIT_LINE = 'Controllo il ticker…';
/** The wait while the page reads the instruments, the accounts and the ledger — no ticker is being checked. */
export const TRADE_READS_WAIT_LINE = 'Leggo strumenti e conti…';

export interface ResolvedTradeProposal {
  /** `'form'`: a bond — the app's own form completes it. */
  route: 'card' | 'form';
  asset: Asset | null;
  /** The payload of the instrument to create first; null when it exists. */
  create: AssetFormData | null;
  /** The instrument is the one this card created at a first attempt: the chip stays, no duplicate note. */
  createdHere: boolean;
  currency: string;
  /** The price the trade is written with: the said one, pence turned to pounds, or the corrected one. */
  pricePerUnit: number;
  /** The price was said in another currency: the card shows its price field. */
  needsPrice: boolean;
  /** The trade to post; `assetId` is empty until a new instrument is created. Null on the form route. */
  trade: AssetTransactionFormData | null;
  account: Asset | null;
  /** quantity × price ± fee, in the instrument's currency; null on the form route (a bond's price is a quote). */
  nativeTotal: number | null;
  problems: string[];
  /** What was dropped without blocking. */
  dropped: string[];
  /** The card waits (the ticker check, the ledger's meta) rather than refuses. */
  pending: boolean;
}

export function resolveTradeProposal(
  p: TradeProposal,
  refs: TradeProposalRefs,
  quote: TickerQuote | null,
  todayIso: string,
  card: { correctedPrice: number | null; createdAssetId: string | null } = { correctedPrice: null, createdAssetId: null }
): ResolvedTradeProposal {
  const problems: string[] = [];
  const dropped: string[] = [];
  let pending = false;

  let asset = p.assetId ? (refs.instruments.find((item) => item.id === p.assetId) ?? null) : null;
  if (p.assetId && !asset) problems.push(TRADE_PROBLEM.unknownInstrument);
  // A «new» instrument already held — by ticker, by the ticker the user sees, or by ISIN — is the held one: a
  // second document would split the position, and `createAsset` reuses the id an ISIN already has and
  // overwrites that document.
  let createdHere = false;
  if (p.newInstrument) {
    const ticker = p.newInstrument.ticker.toUpperCase();
    const isin = p.newInstrument.isin;
    const twin = refs.instruments.find((item) =>
      item.ticker.trim().toUpperCase() === ticker
      || (item.displayTicker ?? '').trim().toUpperCase() === ticker
      || (isin !== undefined && item.isin?.trim().toUpperCase() === isin));
    if (twin) {
      asset = twin;
      // After a failed purchase the instrument this card created comes back in the list: it is not a duplicate.
      createdHere = twin.id === card.createdAssetId;
      if (!createdHere) dropped.push(TRADE_PROBLEM.duplicate(twin.name));
    }
  }
  if (asset && !isLedgerAssetType(asset.type)) problems.push(TRADE_PROBLEM.notLedger);

  const isNew = !asset && Boolean(p.newInstrument);
  const type: AssetType | null = asset?.type ?? p.newInstrument?.type ?? null;
  const route: 'card' | 'form' = type === 'bond' ? 'form' : 'card';

  // The instrument's currency: the held one's, or what the ticker quotes in. Pence are pounds (÷ 100).
  let currency = normalizeCurrencyAmount(asset?.currency ?? p.newInstrument?.currency ?? 'EUR', 0).currency;
  let create: AssetFormData | null = null;
  if (isNew && route === 'card') {
    if (!quote || quote.status === 'loading') {
      pending = true;
    } else if (quote.status === 'missing') {
      problems.push(TRADE_PROBLEM.tickerMissing);
    } else {
      const quoted = normalizeCurrencyAmount(quote.currency, quote.price);
      currency = quoted.currency;
      if (!isListedCurrency(currency)) {
        problems.push(TRADE_PROBLEM.unlistedCurrency(currency));
      } else {
        create = {
          ticker: p.newInstrument!.ticker.toUpperCase(),
          name: p.newInstrument!.name,
          type: p.newInstrument!.type,
          assetClass: LEDGER_TYPE_CLASS[p.newInstrument!.type],
          currency,
          quantity: 0,
          currentPrice: quoted.amount,
          currentPriceEur: quote.priceEur,
          isLiquid: true,
          autoUpdatePrice: true,
          stampDutyExempt: false,
          createdEmpty: true,
          isin: p.newInstrument!.isin,
        };
      }
    }
  }

  // The price as the user said it. Another currency than the instrument's stops the card until a price is typed.
  const said = normalizeCurrencyAmount(p.priceCurrency ?? p.newInstrument?.currency ?? currency, p.pricePerUnit);
  let pricePerUnit = said.amount;
  let needsPrice = false;
  // A refused currency asks no price: the card says only the refusal.
  if (route === 'card' && !pending && isListedCurrency(currency) && said.currency !== currency) {
    needsPrice = true;
    if (card.correctedPrice !== null) pricePerUnit = card.correctedPrice;
    else problems.push(TRADE_PROBLEM.currencyMismatch(currency, said.currency));
  }

  if (refs.ledgerReady === null) pending = true;
  if (refs.ledgerReady === false) problems.push(TRADE_PROBLEM.ledgerOff);
  if (p.dateIso > todayIso) problems.push(TRADE_PROBLEM.futureDate);
  // A bond's holding is checked by the form, which knows its nominal.
  if (route === 'card' && p.kind === 'sell' && asset && p.quantity > asset.quantity + 1e-9) problems.push(TRADE_PROBLEM.oversell(asset.quantity));

  const account = p.accountId ? (refs.cashAssets.find((item) => item.id === p.accountId) ?? null) : null;
  if (p.accountId && !account) problems.push(TRADE_PROBLEM.unknownAccount);
  if (account && (account.currency ?? 'EUR').toUpperCase() !== 'EUR') problems.push(TRADE_PROBLEM.foreignAccount);

  const foreign = currency !== 'EUR';
  if (!foreign && p.settledTotalEur !== undefined) dropped.push(TRADE_PROBLEM.totalOnEuro);
  const fees = p.fees ?? 0;
  const total = route === 'form' ? null : roundToCents(nativeTotal({ type: p.kind, quantity: p.quantity, pricePerUnit, feesNative: fees }));
  if (total !== null && total <= 0) problems.push(TRADE_PROBLEM.feeOverTotal);

  const trade: AssetTransactionFormData | null =
    route === 'form'
      ? null
      : {
          assetId: asset?.id ?? '',
          type: p.kind,
          // Noon: the Italian day of the trade in every zone.
          date: new Date(`${p.dateIso}T12:00:00`),
          quantity: p.quantity,
          pricePerUnit,
          ...(foreign
            ? { ...(fees > 0 ? { feesNative: fees } : {}), ...(p.settledTotalEur !== undefined ? { settledTotalEur: p.settledTotalEur } : {}) }
            : fees > 0 ? { fees } : {}),
          ...(account ? { linkedCashAssetId: account.id } : {}),
          ...(p.kind === 'sell' && p.withheldTaxEur !== undefined ? { withheldTaxEur: p.withheldTaxEur } : {}),
          ...(p.note ? { note: p.note } : {}),
        };

  return { route, asset, create, createdHere, currency, pricePerUnit, needsPrice, trade, account, nativeTotal: total, problems, dropped, pending };
}

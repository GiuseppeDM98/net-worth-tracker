/**
 * The month note's texts: what the model is asked and what is kept of its answer. Pure — the calls are
 * in lib/server/monthNoteModel.ts. A model's output is untrusted: nothing here trusts a shape, a length or a word.
 */
import { MONTH_NAMES } from '@/lib/constants/months';
import { cachedFormatCurrencyEUR, formatSignedEuro } from '@/lib/utils/formatters';
import { roundToCents } from '@/lib/utils/cents';
import { requiresManualPricing } from '@/lib/utils/assetPricing';
import type { MarketShock, MonthShockInput, MonthShockResult } from '@/lib/utils/monthShock';
import type { MonthNoteMarketFact } from '@/types/monthNote';
import { describeShockAlso, describeShockDetail, describeShockHeadline } from '@/lib/utils/monthNoteNarrative';

export const MONTH_NOTE_MAX_CHARS = 400;
export const MONTH_NOTE_MAX_SENTENCES = 3;
/** Thinking and text together, as the monthly email and the spending review. */
export const MONTH_NOTE_MAX_TOKENS = 16000;
export const MARKET_FACT_MIN_CHARS = 15;
/** What the model is asked, and what is kept: a clause a few letters past the request is a good one (2026-12-22). */
export const MARKET_FACT_ASKED_MAX_CHARS = 110;
export const MARKET_FACT_MAX_CHARS = 120;
export const MARKET_FACT_MAX_SEARCHES = 2;
export const MARKET_FACT_NONE = 'NESSUNO';
/** The shares must have made at least this part of a market jolt for the press's word on the stock markets to fit it. */
export const MARKET_FACT_MIN_EQUITY_SHARE = 0.5;

/**
 * The only hosts a market fact may come from (a subdomain counts). ONE host that refuses Anthropic's crawler fails
 * the whole request with a 400 that names it: reuters.com and apnews.com do (2026-12-20), so neither is here.
 */
export const MONTH_NOTE_NEWS_DOMAINS = ['ansa.it', 'ilsole24ore.com', 'milanofinanza.it', 'borsaitaliana.it', 'cnbc.com', 'euronews.com'] as const;

/** World events the app does not measure: the prose never names one (the market sentence is the code's). */
export const MONTH_NOTE_WORLD_WORDS = /\b(dazio?|tariff\w*|crisi|politic\w*|guerr\w*|conflitt\w*|ucraina|trump|inflazion\w*|recession\w*|elezion\w*|geopolitic\w*|pandemi\w*|bce|fed|federal reserve|banc\w+ central\w+|tassi|tasso d(?:i |['’ ])interesse)\b/i;

const MARKUP = /[*_#`\[\]<>]|https?:|www\.|\w\.(?:com|it|org|net|eu)\b/i;
const LIST_ITEM = /^\s*[-–—•]\s/m;
const SENTENCE_BREAK = /(?<=[.!?…]["»”)]?)\s+(?=["«“(]?\p{Lu})/u;
const ABOUT_THE_READER = /\b(tu|tuo|tua|tuoi|tue|portafoglio|patrimonio|risparmi\w*)\b/i;
/** A figure in words: the digits' ban read by a model that spells them. */
const FIGURE_IN_WORDS =
  /mila(?!\p{L})|per ?cento(?!\p{L})|(?<!\p{L})(?:(?:milion|miliard|mille|cento|(?:due|tre|quattro|cinque|sei|sette|otto|nove)cento)\p{L}*|(?:due|tre|quattro|cinque|sei|sette|otto|nove|dieci|\p{L}+(?:dici|diciassette|diciannove)|venti|\p{L}+[ae]nta|cento)mila\p{L}*)/iu;
const NOTHING_FOUND = /(?<!\p{L})(?:nessun\p{L}*|non|senza|fonti)(?!\p{L})/iu;

// The one form a clause on the markets may have: they open it, and their own verb says at once which way they went.
// Looked for anywhere, a word of direction is as often the cause's («il calo dell'inflazione ha spinto le borse»).
const OF_THE_WORLD = "(?:,? (?:mondiali|globali|internazionali|azionari[ae]?|finanziari|europe[ei]|american[ei]|asiatic(?:i|he)|italian[ei]|occidentali|di tutto il mondo|del mondo|e|le borse|i mercati|i listini)){0,4}";
const MARKETS = `(?:(?:le borse|i mercati|i listini|gli indici|il mercato azionario|la borsa)${OF_THE_WORLD}|Wall Street|Piazza Affari)`;
const HAVE = '(?:si sono|sono|hanno|si è|è|ha)(?: \\p{L}+mente)?';
const CLOSED = '(?:(?:chiuso|archiviato|terminato|finit[aeio])(?: il mese| l[\'’]anno)? )?in (?:(?:forte|netto|profondo|deciso|leggero|lieve|generale) )?';
const VERBS = {
  down: `(?:${HAVE} (?:(?:(?:di)?sces|crollat|calat|cadut|arretrat|affondat|sprofondat|scivolat|precipitat|pers|cedut|bruciat)[aeio]|${CLOSED}(?:calo|ribasso|perdita|rosso|flessione)|sofferto|ritracciato|(?:subito|registrato|accusato) (?:forti |pesanti )?(?:perdite|ribassi|vendite)|(?:cancellato|azzerato)(?: \\p{L}+){0,3} guadagni|(?:vissuto|chiuso) il mese peggiore)|scesero|scese|crollarono|crollò|calarono|calò|persero|perse)`,
  up: `(?:${HAVE} (?:(?:(?:ri)?salit|guadagnat|rimbalzat|balzat|cresciut|avanzat|recuperat|volat)[aeio]|${CLOSED}(?:rialzo|verde|guadagno|crescita|progresso)|festeggiato|brindato|(?:toccato|aggiornato|raggiunto|segnato) (?:i massimi|nuovi (?:record|massimi))|registrato (?:forti )?(?:guadagni|rialzi)|(?:cancellato|azzerato)(?: \\p{L}+){0,3} perdite|(?:vissuto|chiuso|messo a segno) il mese migliore)|salirono|salì|guadagnarono|guadagnò|balzarono|balzò|recuperarono|recuperò)`,
} as const;
const SAID = {
  down: new RegExp(`^${MARKETS} ${VERBS.down}(?!\\p{L})`, 'iu'),
  up: new RegExp(`^${MARKETS} ${VERBS.up}(?!\\p{L})`, 'iu'),
} as const;
// A clause that goes on to say something else of the same markets («sono salite in avvio e crollate nel finale»), tells
// another month, or names its source: the nouns alone («dopo il calo dell'inflazione») may follow, they are a cause's.
const TURN = "ma|mentre|scors[aoie]|archivi\\p{L}*|brillant\\p{L}*|seguit[aei]|wall street|piazza affari|nasdaq|bors[ae]|mercati|mercato azionario|rally|bilancio|giorno|resto|tornat[aeio]|e (?:(?:affondat|precipitat|scivolat|arretrat|crollat|calat|volat|schizzat|balzat|rimbalzat|cresciut|risalit|ridisces)[aei]|cedut[aei])|listin[oi]|indici|però|poi|prima|fino|finché|salvo|tranne|tuttavia|invece|avvio|finale|chiu[ds]\\p{L}*|finit[aeio]|(?:inizio|metà|fine) (?:del )?mese|secondo|come (?:riporta|scrive|riferisce)\\p{L}*|fonte|ansa|cnbc|euronews|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|percentual\\p{L}*|un (?:terzo|quarto|quinto|decimo)";
// What may follow the verb: its measure, then the cause. «Hanno perso il timore dei dazi» opens as a fall and is none.
/** «tra la seconda e la terza settimana»: a stretch of the month, which «È il mese in cui …» would tell as the month (2026-12-22). */
const MONTH_POINT = "(?:il |lo |la |i |gli |le |l['’])?(?:prim[aeio]|second[ao]|terz[ao]|quart[ao]|ultim[aeio]|penultim[ao]|metà|inizio|fine|(?:lune|marte|mercole|giove|vener)d[ìi]|sabato|domenica|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici|tredici|quattordici|quindici|sedici|diciassette|diciotto|diciannove|vent\\p{L}*|trent\\p{L}*)";
const PART_OF_MONTH = new RegExp(`(?<!\\p{L})[tf]ra ${MONTH_POINT}(?: \\p{L}+){0,2} ed? ${MONTH_POINT}(?!\\p{L})`, 'iu');
const GOES_ON = /^(?:,? (?:(?:le |parte delle )?perdite|(?:il )?terreno(?: perduto)?|quota|\p{L}+mente|(?:i guadagni )?(?:di inizio |dell['’])anno|(?:più che )?da (?:\p{L}+ ){0,3}anni|(?:dai|ai) (?:record|massimi|minimi)(?: storici)?(?: da \p{L}+)?))?,? (?:dopo|tra (?:il|lo|la|l|i|gli|le)|in risposta|spint[aei]|trainat[aei]|per|con|sotto|grazie|complic[ei]|a causa|a seguito|in seguito|in scia|sulla scia|in attesa|nel timore|nell['’]attesa|su(?:i|gli|l|lla|lle))(?!\p{L})|^ sull['’]/iu;
const TURNS = {
  down: new RegExp(`(?<!\\p{L})(?:${TURN}|(?<!dai )massim[io]|riguadagn\\p{L}*|(?:ri)?sal(?:it|ir|end|gon)\\p{L}*|rimbalz\\p{L}*|recuper\\p{L}*|balz\\p{L}*|guadagn(?:at|and|ar)\\p{L}*|ripres[aeio]|ripart\\p{L}*|positiv\\p{L}*|in (?:\\p{L}+ )?(?:rialzo|verde|crescita)|${VERBS.up})(?!\\p{L})`, 'iu'),
  up: new RegExp(`(?<!\\p{L})(?:${TURN}|(?<!dai )minim[io]|(?:ri)?(?:di)?s(?:ces|cend)\\p{L}*|croll(?:at|and|ar)\\p{L}*|cal(?:at|and|ar)\\p{L}*|cadut\\p{L}*|perdend\\p{L}*|perder\\p{L}*|negativ\\p{L}*|in (?:\\p{L}+ )?(?:calo|ribasso|rosso|perdita)|${VERBS.down})(?!\\p{L})`, 'iu'),
} as const;
/** A clause cut before its event: a last word that waits for another. */
const LEFT_HANGING = /(?<!\p{L})(?:di|a|da|in|con|su|per|tra|fra|e|del|dei|delle|della|dopo|il|la|le|i|gli|un|una)$|[^\p{L}»”"]$/iu;
const PREAMBLE = /^(?:ecco\s[^:.,]{0,20}(?<!\p{L})(?:nota|proposizione|frase|risposta|testo)(?!\p{L})[^:.,]{0,30}|(?:la )?(?:nota|proposizione|frase|risposta)(?: del mese)?|(?:sulla base|in base)(?!\p{L})[^:.]{0,60}):\s*/iu;
const JOINING_WORD = /^(?:di|a|da|in|con|su|per|tra|fra|e|o|il|lo|la|i|gli|le|l|un|uno|una|(?:d|n|a|da|de|ne|su)(?:l|i|ll|lla|lle|llo|gli|el|ei|egli|ella|elle|ello|al|ai|agli|alla|alle))$/u;
const QUOTED = /^[«"“]([^«»"“”]*)[»"”]$/;
/** Longer than any clause with its address: an answer that went astray, not worth a regular expression. */
const MARKET_FACT_MAX_ANSWER = 2000;

export const MONTH_NOTE_SYSTEM = `Scrivi una nota breve su un mese del patrimonio di una famiglia italiana, per chi la rileggerà tra anni. Ricevi i fatti del mese, già misurati dall'app.

Regole:
- Da una a tre frasi in italiano, in tutto al massimo ${MONTH_NOTE_MAX_CHARS} caratteri. Dai del tu.
- Nessuna cifra: né importi, né percentuali, né date o anni in cifre. Le cifre le stampa l'app sopra la tua nota.
- Se tra i fatti c'è l'acquisto di un immobile, nominalo: è ciò che si ricorderà di quel mese.
- Non ripetere la prima riga: aggiungi ciò che lega i fatti tra loro — che cosa ha pesato di più, che cosa ha compensato, che cosa è rimasto fermo.
- Non dire PERCHÉ i mercati si sono mossi e non nominare eventi del mondo (politica, banche centrali, guerre, dazi, inflazione): l'app non li misura.
- Nessun consiglio, nessun giudizio su chi legge.
- Solo testo: niente elenchi, niente Markdown, niente link.`;

export const MARKET_FACT_SYSTEM = `Cerca sul web che cosa hanno scritto agenzie e giornali finanziari sui mercati azionari mondiali in un mese dato.

Rispondi con UNA sola proposizione in italiano che completi la frase «È il mese in cui …»: senza punto finale, tra ${MARKET_FACT_MIN_CHARS} e ${MARKET_FACT_ASKED_MAX_CHARS} caratteri, senza cifre. Dice come sono andate le borse e l'evento a cui la stampa le ha accostate, per esempio: «le borse sono scese dopo l'annuncio di nuovi dazi americani». Non parlare di chi legge né del suo portafoglio. Scrivi la proposizione appoggiandoti a una fonte che hai trovato. Nella riga sotto scrivi soltanto l'indirizzo completo di quella fonte, copiato dai risultati della ricerca.

Se le fonti non indicano un evento chiaro per quel mese, rispondi solo: ${MARKET_FACT_NONE}`;

const euro = (value: number) => cachedFormatCurrencyEUR(value, true);

/** The user turn of the prose call: the month's facts, every figure by code; what was not measured is said so. */
export function formatMonthShockForPrompt(result: MonthShockResult): string {
  const [primary] = result.shocks;
  const { parts, netWorth } = result;
  const lines = [
    `Mese: ${MONTH_NAMES[result.month - 1].toLowerCase()} ${result.year}`,
    `Patrimonio: da ${euro(netWorth.start)} a ${euro(netWorth.end)} (${formatSignedEuro(netWorth.delta, true)})`,
    `Prima riga della nota (già scritta dall'app): ${describeShockHeadline(result) ?? ''}`,
  ];
  const detail = primary ? describeShockDetail(primary) : null;
  if (detail) lines.push(`Dettaglio: ${detail}`);
  const also = describeShockAlso(result.shocks, result.purchases);
  if (also) lines.push(also);
  const signed = (value: number) => formatSignedEuro(value, true);
  // The jolt counts the instruments with a live price; the part also holds pension funds and hand-priced ones. One
  // word for both would tell the model «i mercati hanno tolto» and «mercati +5300 €» of the same month.
  const jolt = result.shocks.find((shock) => shock.kind === 'market');
  const elsewhere = jolt ? roundToCents(parts.market - jolt.amount) : 0;
  const market = jolt && elsewhere !== 0
    ? `mercati ${signed(jolt.amount)}; valore di ciò che questi mercati non contano (per esempio fondi pensione, strumenti con il prezzo scritto a mano o scambiati a fotografia fatta) ${signed(elsewhere)}`
    : result.isMarketMeasured ? `mercati ${signed(parts.market)}` : `mercati, stimati per differenza e quindi con dentro tutto il resto ${signed(parts.market)}`;
  lines.push(
    `Le parti del mese: risparmio ${signed(parts.savings)}; ${market}; imposte ${signed(-parts.taxes)}; previdenza ${signed(parts.pension)}; capitale delle rate ${signed(parts.debtPrincipal)}; immobili ${signed(parts.properties)}; non spiegato ${signed(parts.unexplained)}${result.isRestRead ? '' : " (l'app non ha potuto verificarlo: non parlarne)"}`,
  );
  // Spending and income are told by the row's date, the saving by what the month-end photo holds: a row typed
  // after its photo is in the first and not in the second.
  if (roundToCents(result.rowsShift) !== 0) {
    lines.push(`Attenzione: le spese e le entrate sono contate per data, il risparmio per ciò che la fotografia di fine mese contiene. Differiscono di ${signed(result.rowsShift)} per movimenti registrati dopo la loro fotografia.`);
  }
  return lines.join('\n');
}

/** The user turn of the fact call. */
export function formatMarketFactRequest(year: number, month: number, direction: 'down' | 'up'): string {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const name = MONTH_NAMES[month - 1].toLowerCase();
  return `Mese: ${name} ${year} (dal 1 al ${lastDay} ${name} ${year}). In quel mese i mercati azionari sono ${direction === 'down' ? 'scesi' : 'saliti'}. Cerca notizie di quel mese.`;
}

/** The answer on one line, without the announcement («Ecco la nota:») or the quotes a model may put around it. */
const bareText = (raw: string | null) => (raw ?? '').replace(/\s+/g, ' ').trim().replace(PREAMBLE, '').replace(QUOTED, '$1').trim();

/** The names the user gave to what the jolts are made of: they reach the model, and it may repeat them. */
export function namesIn({ shocks, purchases }: Pick<MonthShockResult, 'shocks' | 'purchases'>): string[] {
  const ofShocks = shocks.flatMap((shock) => {
    if (shock.kind === 'market') return shock.movers.map(({ label }) => label);
    if (shock.kind === 'property') return [shock.name];
    return shock.kind === 'unexplained' ? [] : shock.rows.map(({ label }) => label);
  });
  return [...ofShocks, ...purchases.map(({ name }) => name)];
}

/**
 * The text with the given names blanked: «Trilocale 2» is a name, not a figure. A model shortens them («Vanguard S&P 500
 * UCITS ETF» → «S&P 500»), so a number of a name passes too, but only after a word of the same name: «2 case» does not.
 */
function withoutNames(text: string, names: readonly string[]): string {
  const onOneLine = (value: string) => value.replace(/’/g, "'").replace(/\s+/g, ' ').trim();
  const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const given = names.map(onOneLine).filter((name) => /\p{L}/u.test(name)).sort((a, b) => b.length - a.length);
  const blank = (value: string, these: readonly string[]) => these.reduce((rest, name) => rest.replace(new RegExp(escaped(name), 'giu'), 'Nome'), value);
  // The names without a number wait: «BTP» blanked first would leave «Nome 2030» of «BTP Valore 2030».
  const whole = blank(onOneLine(text), given.filter((name) => /\d/.test(name)));
  const wordsBefore = new Map<string, Set<string>>();
  for (const name of given) {
    // «in 12 rate» after «via Roma 12» counts something: a joining word is no word of the name.
    const words = (name.toLowerCase().match(/[\p{L}&]+/gu) ?? []).filter((word) => !JOINING_WORD.test(word));
    for (const number of name.match(/\d+/g) ?? []) wordsBefore.set(number, new Set([...(wordsBefore.get(number) ?? []), ...words]));
  }
  // A unit after it counts something all the same: «BTP 500 euro».
  const numbered = whole.replace(/([\p{L}&]+)[ -]?(\d+)(?![\d]|[.,]\d|\s*(?:€|%|euro|per ?cento|mila|milion|miliard|volt[ae]|mes[ei]|ann[oi]|giorn|in più|in meno))/giu, (all, word: string, number: string) =>
    wordsBefore.get(number)?.has(word.toLowerCase()) ? 'Nome' : all,
  );
  return blank(numbered, given.filter((name) => !/\d/.test(name)));
}

/** The model's prose as it may be stored, or null when it breaks a rule. `names` are the ones it was given (`namesIn`). */
export function readMonthNoteProse(raw: string | null, names: readonly string[] = []): string | null {
  const text = bareText(raw);
  if (text.length === 0 || text.length > MONTH_NOTE_MAX_CHARS) return null;
  // Read without the names: «Box S. Anna» ends no sentence.
  const own = withoutNames(text, names);
  if (own.split(SENTENCE_BREAK).length > MONTH_NOTE_MAX_SENTENCES || LIST_ITEM.test(raw ?? '')) return null;
  if (/\d/.test(own) || FIGURE_IN_WORDS.test(own) || MARKUP.test(own) || MONTH_NOTE_WORLD_WORDS.test(own)) return null;
  return text;
}

/**
 * The direction in which the press may be asked of a month's markets, or null when its word would not fit: the jolt
 * is of everything with a price, the question is about the SHARES. With half the money in crypto down by a fifth and
 * the funds up, «le borse sono scese» would be false.
 */
export function marketFactDirection(shock: MarketShock, { assets, marketByAsset }: Pick<MonthShockInput, 'assets' | 'marketByAsset'>): 'down' | 'up' | null {
  const ofShares = assets
    .filter((asset) => asset.assetClass === 'equity' && !requiresManualPricing(asset))
    .reduce((total, asset) => total + (marketByAsset?.get(asset.id) ?? 0), 0);
  if (Math.sign(ofShares) !== Math.sign(shock.amount) || Math.abs(ofShares) < MARKET_FACT_MIN_EQUITY_SHARE * Math.abs(shock.amount)) return null;
  return shock.amount < 0 ? 'down' : 'up';
}

/**
 * Whether the clause says, in the one form accepted, that the markets went this way and nothing else of them. Refusing
 * is the default: a verb or a turn of phrase not listed loses a sentence. What the opening verb says is certain; a later turn in words not listed is not caught.
 */
function saysTheMarketsWent(direction: 'down' | 'up', text: string): boolean {
  const opening = text.match(SAID[direction])?.[0];
  if (opening === undefined) return false;
  const rest = text.slice(opening.length);
  return GOES_ON.test(rest) && !PART_OF_MONTH.test(rest) && !TURNS[direction].test(rest) && !LEFT_HANGING.test(rest);
}

/**
 * The clause of a market fact as it may be stored, or null. Code prints «È il mese in cui» before it: an answer
 * that repeats the opening, or starts as a sentence of its own, is brought back to a clause.
 */
export function readMarketFactText(raw: string | null, direction: 'down' | 'up'): string | null {
  const text = bareText((raw ?? '').replace(/^[\s.…–—-]+/, '').replace(/[.,;:…\s]+$/, ''))
    .replace(/(?:\s*\([^()]*\))?[.,;:…]*$/, '')
    .replace(/^(?:è|e['’]) il mese in cui\s+/i, '')
    .replace(/^(?:Le|Il|I|La|Gli)(?=\s)/, (article) => article.toLowerCase());
  // «NESSUNO» is shorter than the minimum.
  if (text.length < MARKET_FACT_MIN_CHARS || text.length > MARKET_FACT_MAX_CHARS) return null;
  if (/\d/.test(text) || MARKUP.test(text) || SENTENCE_BREAK.test(text) || ABOUT_THE_READER.test(text)) return null;
  if (/[«“][^»”]*$/.test(text) || FIGURE_IN_WORDS.test(text) || NOTHING_FOUND.test(text)) return null;
  return saysTheMarketsWent(direction, text) ? text : null;
}

/**
 * The answer of the fact call — the clause, then the address of its source — as it may be stored, or null. The
 * address is the model's word: it is a source only when the search really returned it (`foundUrls`) and its host is
 * on the allowlist. The API's own citations are not relied on: asked for one bare clause, the model writes none.
 */
export function readMarketFactAnswer(raw: string, foundUrls: readonly string[], direction: 'down' | 'up'): MonthNoteMarketFact | null {
  const written = raw.match(/https?:\/\/[^\s<>()«»"”]+/)?.[0];
  if (!written || raw.length > MARKET_FACT_MAX_ANSWER) return null;
  // As written first: an address may really end with a mark that usually closes a sentence.
  const url = [written, written.replace(/[.,;:!?\]*`]+$/, '')].find((candidate) => foundUrls.includes(candidate));
  if (!url) return null;
  const domain = newsDomainOf(url);
  // The clause is the last line of words above the address: what precedes it is the model thinking aloud.
  const clause = raw
    .slice(0, raw.indexOf(written))
    .replace(/[\s(<[*`–—-]+$/, '')
    .replace(/(?<!\p{L})(?:(?:fonte|link|url)(?!\p{L})[^:\n]{0,30}:|\[[^\]\n]{0,40}\])$/iu, '')
    .split('\n')
    .filter((line) => /\p{L}/u.test(line) && !/^\W*(?:fonte|link|url)\b/i.test(line))
    .at(-1);
  const text = readMarketFactText(clause ?? null, direction);
  return text !== null && domain ? { text, sourceUrl: url, sourceDomain: domain } : null;
}

/** The allowlisted domain a URL belongs to (`www.` and subdomains folded), or null. */
export function newsDomainOf(url: string): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return MONTH_NOTE_NEWS_DOMAINS.find((domain) => host === domain || host.endsWith(`.${domain}`)) ?? null;
}

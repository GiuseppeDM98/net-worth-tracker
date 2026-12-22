/**
 * What the month note's model is asked and what is kept of its answer (lib/utils/monthNoteText.ts), on
 * the stories of `fixtures/monthShockStories.ts`. Pure: no call, no mock; invented and round figures.
 * Seen red (2026-12-20) with each check dropped in turn, the direction read on the whole clause, the taxes printed as a gain and the news domain matched
 * with `includes`.
 */
import { describe, expect, it } from 'vitest';
import { detectMonthShocks } from '@/lib/utils/monthShock';
import {
  MARKET_FACT_MAX_CHARS, MARKET_FACT_MIN_CHARS, MARKET_FACT_NONE, MONTH_NOTE_MAX_CHARS,
  formatMarketFactRequest, formatMonthShockForPrompt, marketFactDirection, namesIn, newsDomainOf, readMarketFactAnswer, readMarketFactText, readMonthNoteProse,
} from '@/lib/utils/monthNoteText';
import { buildStory, measured, spend, story, type StoryName, fund, household } from './fixtures/monthShockStories';

const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');
const promptOf = (name: StoryName) => plain(formatMonthShockForPrompt(detectMonthShocks(story(name))));

describe('the prose kept', () => {
  it('is a clean text, its white space folded', () => {
    expect(readMonthNoteProse('  Le spese del rogito\n hanno pesato più di tutto.  Il resto è rimasto fermo. ')).toBe('Le spese del rogito hanno pesato più di tutto. Il resto è rimasto fermo.');
    expect(readMonthNoteProse('a'.repeat(MONTH_NOTE_MAX_CHARS))).toHaveLength(MONTH_NOTE_MAX_CHARS);
  });

  it.each([
    ['nothing', ''],
    ['no answer', null],
    ['401 characters', 'a'.repeat(MONTH_NOTE_MAX_CHARS + 1)],
    ['a digit', 'Hai speso il 3% in più.'],
    ['Markdown', 'Un mese **forte**.'],
    ['a link', 'Per capire vedi https://esempio.test.'],
    ['a bare domain', 'Lo racconta ansa.it nelle sue pagine.'],
    ['a list', 'Il mese:\n- il notaio\n- la banca'],
    ['a world event', 'È stata colpa dei dazi.'],
    ['a world event, singular', 'Ha pesato un nuovo dazio americano.'],
    ['a war by another name', 'È il mese del conflitto in Ucraina.'],
    ['a central bank', 'La BCE ha pesato sui conti.'],
    ['a central bank in full', 'La Federal Reserve ha pesato sui conti.'],
    ['a figure in words', 'Hai speso diecimila euro in più.'],
    ['a longer figure in words', 'Hai speso dodicimilacinquecento euro, molto più del solito.'],
    ['hundreds in words', 'Hai pagato cinquecento euro di notaio.'],
    ['a thousand', 'Hai speso quasi mille euro in più.'],
    ['a share in words', 'I mercati hanno tolto il dieci per cento.'],
    ['the tariffs', 'Le tariffe americane hanno affondato i mercati.'],
    ['the rates alone', 'Il rialzo dei tassi ha pesato sui tuoi investimenti.'],
    ['the interest rates', 'Hanno pesato i tassi di interesse.'],
    ['the interest rates, elided', "Hanno pesato i tassi d'interesse."],
    ['four sentences', 'Il notaio ha pesato. La casa è tua. I conti sono scesi. Il resto è fermo.'],
  ])('is never %s', (_what, raw) => {
    expect(readMonthNoteProse(raw)).toBeNull();
  });

  it('may repeat a name the user gave, digits and all, and no other figure', () => {
    const names = ['Trilocale 2', 'ETF S&P 500', '7'];
    expect(readMonthNoteProse("L'acquisto di Trilocale 2 ha segnato il mese.", names)).toBe("L'acquisto di Trilocale 2 ha segnato il mese.");
    expect(readMonthNoteProse("Ha pesato soprattutto l'ETF S&P 500.", names)).not.toBeNull();
    expect(readMonthNoteProse("L'acquisto di Trilocale 2 ha segnato il mese.")).toBeNull();
    expect(readMonthNoteProse('Trilocale 2 è costato 7 volte tanto.', names)).toBeNull();
    expect(readMonthNoteProse('Hai pagato Trilocale 25 rate.', names)).toBeNull();
    expect(readMonthNoteProse('Hai comprato 2 case in un mese.', names)).toBeNull();
  });

  it('may shorten a name or write its apostrophe another way, and never count with its number', () => {
    const names = ['Vanguard S&P 500 UCITS ETF', 'BTP 1 marzo 2030', "Casa dell'800"];
    expect(readMonthNoteProse("Ha pesato soprattutto l'S&P 500, il resto è rimasto fermo.", names)).not.toBeNull();
    expect(readMonthNoteProse('Hanno pesato i BTP 2030.', names)).not.toBeNull();
    expect(readMonthNoteProse('La Casa dell’800 ha segnato il mese.', names)).toBe('La Casa dell’800 ha segnato il mese.');
    for (const figure of ['Hai speso 500 euro.', 'Hai speso 500€.', 'È sceso del 500%.', 'Hai speso 1.500 in più.', 'Hai speso 500,50 in più.', 'Hai speso 500 in più.', 'Hai speso 800 volte tanto.', 'Hai guadagnato oltre 500 grazie ai fondi.', 'Nel 2030 lo ricorderai.', 'Il S&P 500 euro vale.']) expect(readMonthNoteProse(figure, names)).toBeNull();
  });

  it.each([
    ['Vanguard S&P 500 UCITS ETF', "Ha pesato soprattutto l'S&P500."],
    ['iShares Core S&P500 UCITS ETF', "Ha pesato soprattutto l'S&P 500."],
    ['Invesco EQQQ Nasdaq-100 UCITS ETF', 'Ha pesato soprattutto il Nasdaq 100.'],
    ['BTP Italia 22/11/2028', 'Ha pesato soprattutto il BTP Italia 2028.'],
    ['BTP 01/03/2030 3,5%', 'Ha pesato soprattutto il BTP 2030.'],
    ['Casa (via Roma 12)', 'La casa di via Roma 12 ha segnato il mese.'],
  ])('knows %s by its short form', (name, text) => {
    expect(readMonthNoteProse(text, [name])).toBe(text);
  });

  it('knows the short form beside a shorter name', () => {
    expect(readMonthNoteProse('Ha pesato il BTP 2030.', ['BTP', 'BTP Valore 2030'])).toBe('Ha pesato il BTP 2030.');
  });

  it.each([
    ['Appartamento in via Roma 12', 'Hai pagato tutto in 12 rate.'],
    ['Casa di nonna 3', 'Hai comprato più di 3 fondi.'],
    ['Spese per casa 4', 'Hai pagato per 4 fornitori diversi.'],
  ])('%s: a joining word lends its number to nothing', (name, text) => {
    expect(readMonthNoteProse(text, [name])).toBeNull();
  });

  it('counts no sentence at the dot of a name', () => {
    const text = "L'acquisto di Box S. Anna ha segnato il mese. Le spese del notaio hanno pesato più di tutto. Box S. Anna è tuo.";
    expect(readMonthNoteProse(text, ['Box S. Anna'])).toBe(text);
    expect(readMonthNoteProse(`${text} Il resto è fermo.`, ['Box S. Anna'])).toBeNull();
  });

  it('keeps an opening that is part of the note', () => {
    const text = 'Ecco Casa nuova, finalmente tua: il rogito ha pesato più di ogni altra spesa.';
    expect(readMonthNoteProse(text)).toBe(text);
    const good = 'Nota positiva del mese: le entrate hanno coperto le spese.';
    expect(readMonthNoteProse(good)).toBe(good);
    expect(readMonthNoteProse('La nota del mese: il rogito ha pesato più di tutto.')).toBe('il rogito ha pesato più di tutto.');
    expect(readMonthNoteProse('Le spese similari sono rimaste ferme.')).not.toBeNull();
  });

  it('loses the announcement and the quotes around it', () => {
    expect(readMonthNoteProse('Ecco la nota:\n\n«Il notaio ha pesato più di tutto.»')).toBe('Il notaio ha pesato più di tutto.');
    expect(readMonthNoteProse('Il mese di «Casa nuova» è stato tranquillo.')).toBe('Il mese di «Casa nuova» è stato tranquillo.');
  });

  it('counts a sentence by its end, not by its dots', () => {
    expect(readMonthNoteProse('Il notaio ha pesato… e la casa è arrivata. Poi basta! Davvero?')).not.toBeNull();
  });
});

describe('the market fact kept', () => {
  const FALL = "le borse sono scese dopo l'annuncio di nuovi dazi americani";

  it('is a clause with no full stop, in the direction of the month', () => {
    expect(readMarketFactText(`${FALL}.`, 'down')).toBe(FALL);
    expect(readMarketFactText(`${FALL}.`, 'up')).toBeNull();
    expect(readMarketFactText('le borse hanno perso terreno per i timori sui dazi', 'up')).toBeNull();
    expect(readMarketFactText('le borse sono salite dopo un accordo sul commercio', 'down')).toBeNull();
  });

  it.each([
    ['down', 'le borse sono scese per i timori sulla crescita americana'],
    ['down', 'le borse sono scese dopo il rialzo dei tassi della Fed'],
    ['down', "le borse mondiali sono scese dai record per i dubbi sull'intelligenza artificiale"],
    ['up', "le borse sono salite dopo il calo dell'inflazione americana"],
    ['up', "le borse sono salite con l'attesa di un ribasso dei tassi"],
    ['up', 'le borse hanno recuperato le perdite dopo la tregua sui dazi'],
    ['down', 'le borse sono scese in seguito al rialzo dei rendimenti americani'],
    ['down', 'le borse hanno ceduto i guadagni di inizio anno per i timori sui dazi'],
    ['down', 'Wall Street calò per i timori sui nuovi dazi'],
    ['down', 'le borse sono scese tra i timori di una recessione americana'],
    // Two good clauses of the real calls of 2026-12-22, dropped until then: «tra il» was not listed, and 111 characters were one too many.
    ['down', "le borse sono scese tra il caso Ghiro in Nvidia e i dubbi sulla tenuta del boom dell'intelligenza artificiale"],
    ['down', "le borse sono scese tra i timori sull'intelligenza artificiale e lo scandalo che ha coinvolto il capo di Nvidia"],
    ['up', 'le borse sono salite tra la tregua sui dazi e i conti delle grandi banche'],
    // A word of time inside a cause is no stretch of the month.
    ['up', 'le borse sono salite tra la tregua e la settimana delle trimestrali'],
    ['down', 'le borse sono scese tra i primi segnali di recessione americana'],
    ['down', 'le borse sono scese tra la fine della tregua e i nuovi dazi'],
    ['up', "le borse sono salite tra l'accordo sui dazi e i conti delle grandi banche"],
    ['down', 'le borse sono scese per le tensioni commerciali tra Cina e Stati Uniti'],
    ['down', 'le borse sono scese per i timori su inflazione e crescita'],
    ['down', "le borse sono scese dai massimi storici dopo l'annuncio dei dazi"],
    ['up', 'le borse sono rimbalzate dai minimi dopo la sospensione dei dazi'],
    ['down', 'le borse sono scese in risposta ai nuovi dazi americani'],
    ['down', 'le borse sono scese, spinte al ribasso dai nuovi dazi'],
    ['down', 'le borse sono scese ai minimi da mesi per i nuovi dazi'],
    ['down', 'le borse sono scese per la crisi del mercato immobiliare cinese'],
    ['up', 'le borse sono salite trainate dai titoli tecnologici'],
    ['up', 'le borse sono salite ai massimi storici dopo la vittoria di Trump'],
    ['up', "le borse sono salite sull'entusiasmo per l'intelligenza artificiale"],
    ['up', 'Wall Street salì dopo la tregua sui dazi'],
    ['down', 'le borse sono scivolate per i nuovi dazi americani'],
    ['down', "le borse hanno cancellato i guadagni dell'anno con i dazi"],
    ['down', 'i listini hanno vissuto il mese peggiore da anni per i dazi'],
    ['down', 'le borse mondiali hanno perso più che da due anni per i dazi americani'],
    ['down', 'i listini hanno chiuso il mese in netto ribasso per i dazi'],
    ['down', 'le borse mondiali hanno sofferto per i timori sulla crescita'],
    ['down', 'le borse europee e americane sono finite in rosso per i dazi'],
    ['up', "le borse hanno toccato nuovi record grazie all'intelligenza artificiale"],
    ['up', 'le borse sono volate dopo la tregua sui dazi'],
    ['up', 'le borse hanno cancellato le perdite dopo la tregua sui dazi'],
    ['up', 'le borse hanno recuperato il terreno perduto dopo la tregua'],
    ['up', "le borse sono salite grazie agli investimenti nell'intelligenza artificiale"],
  ] as const)('%s: leaves its cause a direction of its own: %s', (direction, clause) => {
    expect(readMarketFactText(clause, direction)).toBe(clause);
    expect(readMarketFactText(clause, direction === 'down' ? 'up' : 'down')).toBeNull();
  });

  it.each([
    ['up', 'Wall Street calò per i timori sui nuovi dazi'],
    ['up', 'le borse sono in rosso per i nuovi dazi americani'],
    ['up', 'le borse sono arretrate per i timori sui dazi'],
    ['up', "dopo l'annuncio dei nuovi dazi le borse sono scese"],
    ['down', 'Wall Street salì dopo la tregua sui dazi'],
    ['down', 'le borse hanno toccato nuovi massimi dopo la tregua'],
    ['up', 'le borse sono precipitate con i nuovi dazi americani'],
    ['up', 'i timori hanno fatto scendere le borse mondiali dopo il rialzo dei tassi'],
    ['up', 'le borse hanno vissuto settimane volatili per i dazi'],
    ['down', 'le fonti parlano di borse in calo per i dazi americani'],
    ['down', 'le borse non sono scese malgrado i nuovi dazi'],
    ['down', 'nessun evento chiaro ha mosso i mercati in calo'],
    ['down', 'i prezzi del petrolio sono scesi per i nuovi dazi'],
    ['down', 'le borse sono scese per il «giorno della liberazione'],
    ['down', 'Borse in calo per i nuovi dazi americani'],
    ['down', 'le borse sono scese senza che le fonti indichino un evento'],
    ['down', 'le borse hanno perso il dieci per cento dopo i dazi'],
  ] as const)('%s: is never against the month, nor anything but a word on the markets: %s', (direction, clause) => {
    expect(readMarketFactText(clause, direction)).toBeNull();
  });

  it('is brought back to a clause when it repeats the opening or starts as a sentence', () => {
    expect(readMarketFactText("È il mese in cui le borse sono scese dopo l'annuncio di nuovi dazi americani.", 'down')).toBe(FALL);
    expect(readMarketFactText("Le borse sono scese dopo l'annuncio di nuovi dazi americani", 'down')).toBe(FALL);
    expect(readMarketFactText("E' il mese in cui i mercati azionari di tutto il mondo sono scesi per i dazi", 'down')).toBe('i mercati azionari di tutto il mondo sono scesi per i dazi');
    expect(readMarketFactText('Wall Street è scesa con i nuovi dazi americani', 'down')).toBe('Wall Street è scesa con i nuovi dazi americani');
  });

  // The cause first, or the markets as what something moved: a word of direction is then as often the cause's.
  it.each([
    'i timori sulla crescita hanno pesato sulle borse mondiali',
    'il rialzo dei rendimenti ha pesato sulle borse mondiali',
    "il calo dell'inflazione ha spinto le borse mondiali",
    'dopo il rialzo dei tassi le borse hanno tentennato',
    'con il calo dei tassi le borse hanno brillato',
    'i crescenti timori sui dazi hanno fatto scendere le borse',
    'le borse mondiali hanno interrotto il rialzo per i nuovi dazi',
    "le borse hanno accolto con favore il calo dell'inflazione",
    'le borse hanno toccato nuovi record e poi sono crollate per i dazi',
    'le borse sono salite fino a metà mese e crollate per la pandemia',
    'le borse sono scese a inizio mese, a fine mese hanno recuperato',
    'le borse, dopo il crollo di inizio mese, hanno recuperato',
    'i mercati del petrolio sono scesi per i nuovi dazi americani',
    'il mercato del lavoro è cresciuto e le borse hanno brindato',
    'le borse hanno perso il timore dei dazi e archiviato un mese brillante',
    'i mercati hanno bruciato le tappe verso nuovi massimi storici',
    'le borse hanno ceduto il passo ai titoli tecnologici in forte rialzo',
    'i mercati hanno guadagnato tempo in attesa delle decisioni della banca centrale',
    'le borse sono scese mentre Wall Street toccava nuovi massimi storici',
    'le borse europee sono scese per i dazi, Wall Street ai massimi storici',
    'le borse sono scese sui dazi e hanno riguadagnato terreno',
    'le borse sono scese per i dazi, seguite da un forte rialzo',
    'le borse sono salite per la tregua e sono ridiscese sui dazi',
    'le borse sono scese per i dazi, Piazza Affari in controtendenza',
    'le borse sono salite con la tregua e affondate con i dazi',
    'le borse sono salite con la tregua e tornate giù con i dazi',
    'le borse sono salite per la tregua, bilancio in forte calo',
    'le borse sono salite per la tregua, con i tecnologici in forte calo',
    'le borse sono scese dopo i dazi e volate con la tregua',
    'le borse sono scese dopo i dazi e cresciute con la tregua',
    'le borse sono scese per i dazi, con un rally grazie alla tregua',
    'le borse hanno perso quota per un solo giorno, il resto del mese è stato di rialzi',
    'le borse sono scese lo scorso anno per effetto della guerra commerciale',
    'le borse sono scese dopo i dazi dello scorso anno',
    'le borse hanno ripreso a calare per i timori sui nuovi dazi',
    'le borse sono ripartite al ribasso dopo i nuovi dazi',
    'le borse sono salite in avvio e crollate nel finale per i nuovi dazi',
    'le borse sono salite con la tregua, crollando con i nuovi dazi',
    'le borse sono scese con i dazi, chiudendo in rialzo dopo la tregua',
    'le borse sono crollate con i dazi e rimbalzate con la tregua',
    'le borse sono scese dopo i dazi, tuttavia il mese è finito in positivo',
    'le borse hanno segnato un nuovo record negativo per i dazi',
    'le borse hanno frenato la caduta dopo la tregua sui dazi',
    'le borse sono scese a febbraio per i timori sui dazi',
    'le borse sono scese di dieci punti percentuali dopo i dazi',
    'le borse sono scese di un quinto dopo i nuovi dazi',
    "le borse sono scese dopo l'annuncio di",
    'le borse mondiali sono scese',
    // Red with PART_OF_MONTH dropped: a stretch of the month told as the month.
    'le borse sono scese tra la seconda e la terza settimana per i nuovi dazi',
    'le borse sono salite tra il dieci e il venti del mese per i tagli dei tassi',
    'le borse sono scese tra il primo e il quindici per i nuovi dazi',
    'le borse sono scese per i dazi fra la seconda e la terza settimana',
    'le borse sono scese per i dazi tra lunedì e venerdì',
    'le borse sono scese tra i primi e gli ultimi giorni per i nuovi dazi',
    'le borse sono scese per i nuovi dazi, come riporta ANSA',
    'le borse sono scese per i nuovi dazi - ANSA',
  ])('in any other form is refused both ways: %s', (clause) => {
    expect(readMarketFactText(clause, 'down')).toBeNull();
    expect(readMarketFactText(clause, 'up')).toBeNull();
  });

  it.each([
    ['the word for none', MARKET_FACT_NONE],
    ['the word for none with a full stop', `${MARKET_FACT_NONE}.`],
    ['nothing', null],
    ['14 characters', 'a'.repeat(MARKET_FACT_MIN_CHARS - 1)],
    ['121 characters', `le borse sono scese per ${'a'.repeat(MARKET_FACT_MAX_CHARS + 1 - 24)}`],
    ['a digit', 'le borse sono scese del 9 per cento con i dazi'],
    ['Markdown', 'le borse sono **scese** con i nuovi dazi'],
    ['the reader', 'le borse sono scese e il tuo portafoglio con loro'],
    ['two sentences', 'le borse sono scese con i dazi. Poi il mese è finito'],
  ])('is never %s', (_what, raw) => {
    expect(readMarketFactText(raw, 'down')).toBeNull();
  });
});

describe('the source', () => {
  const CLAUSE = 'le borse sono scese per i timori sui nuovi dazi americani';
  const ANSA = 'https://www.ansa.it/economia/2025/03/31/borse_224a8184-0d29.html';

  // The check on the found addresses dropped: an address the model made up is printed as a source.
  it('is the address under the clause, when the search returned it and its host is on the list', () => {
    expect(readMarketFactAnswer(`${CLAUSE}.\n${ANSA}`, ['https://www.cnbc.com/x', ANSA], 'down')).toEqual({ text: CLAUSE, sourceUrl: ANSA, sourceDomain: 'ansa.it' });
    expect(readMarketFactAnswer(`${CLAUSE}\n<${ANSA}>`, [ANSA], 'down')).toMatchObject({ text: CLAUSE });
    expect(readMarketFactAnswer(`${CLAUSE}.\nFonte: ${ANSA}`, [ANSA], 'down')).toMatchObject({ text: CLAUSE });
    expect(readMarketFactAnswer(`${CLAUSE}\n${ANSA}`, ['https://www.ansa.it/altro.html'], 'down')).toBeNull();
    expect(readMarketFactAnswer(`${CLAUSE}\nhttps://blog.example.com/x`, ['https://blog.example.com/x'], 'down')).toBeNull();
    expect(readMarketFactAnswer(CLAUSE, [ANSA], 'down')).toBeNull();
    expect(readMarketFactAnswer(`${CLAUSE}\n${ANSA}`, [ANSA], 'up')).toBeNull();
    expect(readMarketFactAnswer('NESSUNO', [ANSA], 'down')).toBeNull();
  });

  it.each([
    ['quotes', `«${CLAUSE}».\n${ANSA}`],
    ['straight quotes', `"${CLAUSE}"\n${ANSA}`],
    ['an announcement on its line', `Ecco la proposizione: ${CLAUSE}\n${ANSA}`],
    ['a line before', `Sulla base delle fonti trovate:\n\n${CLAUSE}\n\n${ANSA}`],
    ['a thought before', `Ho letto i siti indicati\n\n${CLAUSE}\n${ANSA}`],
    ['a label', `${CLAUSE}\nLink: ${ANSA}`],
    ['a colon before the address', `${CLAUSE}:\n${ANSA}`],
    ['a label after the clause', `${CLAUSE} Fonte: ${ANSA}`],
    ['a label with a name', `${CLAUSE}\nFonte ANSA: ${ANSA}`],
    ['a dash', `${CLAUSE}\n- ${ANSA}`],
    ['a link of Markdown', `${CLAUSE}\n[ANSA](${ANSA})`],
    ['bold', `${CLAUSE}\n**${ANSA}**`],
    ['code', `${CLAUSE}\n\`${ANSA}\``],
    ['the source on a line of its own', `${CLAUSE}\nFonte: ANSA\n${ANSA}`],
    ['the source in brackets', `${CLAUSE} (ANSA)\n${ANSA}`],
    ['a dash before the clause', `- ${CLAUSE}\n${ANSA}`],
    ['a full stop after the address', `${CLAUSE}\n${ANSA}.`],
    ['Markdown around the address', `${CLAUSE}\n[${ANSA}]`],
  ])('is read through %s', (_what, raw) => {
    expect(readMarketFactAnswer(raw, [ANSA], 'down')).toEqual({ text: CLAUSE, sourceUrl: ANSA, sourceDomain: 'ansa.it' });
  });

  it('never prints an announcement it does not know, nor half a quote', () => {
    expect(readMarketFactAnswer(`Ho trovato questo: ${CLAUSE}\n${ANSA}`, [ANSA], 'down')).toBeNull();
    expect(readMarketFactAnswer(`«${CLAUSE}\n${ANSA}`, [ANSA], 'down')).toBeNull();
  });

  it('is not looked for in an answer that went astray', () => {
    expect(readMarketFactAnswer(`${' '.repeat(2000)}${CLAUSE}\n${ANSA}`, [ANSA], 'down')).toBeNull();
  });

  it('keeps an address that really ends with a mark', () => {
    expect(readMarketFactAnswer(`${CLAUSE}\n${ANSA}.`, [ANSA, `${ANSA}.`], 'down')).toMatchObject({ sourceUrl: `${ANSA}.` });
  });

  it('is an allowlisted host or a subdomain of one', () => {
    expect(newsDomainOf('https://www.cnbc.com/x')).toBe('cnbc.com');
    expect(newsDomainOf('https://it.cnbc.com/x')).toBe('cnbc.com');
    expect(newsDomainOf('https://notcnbc.com/x')).toBeNull();
    expect(newsDomainOf('https://cnbc.com.evil.io/x')).toBeNull();
    expect(newsDomainOf('cnbc.com')).toBeNull();
  });
});

describe('the press is asked of the shares alone', () => {
  const shockOf = (input: ReturnType<typeof buildStory>) => {
    const [first] = detectMonthShocks(input).shocks;
    if (first?.kind !== 'market') throw new Error('no market jolt');
    return first;
  };

  it('in the direction of the month, when they made at least half of it', () => {
    const fall = story('market-fall');
    expect(marketFactDirection(shockOf(fall), fall)).toBe('down');
    const rise = buildStory({ prices: { 'etf-mondo': 1.1, 'etf-europa': 1.1 } });
    expect(marketFactDirection(shockOf(rise), rise)).toBe('up');
  });

  it('never when something else made the jolt', () => {
    const fall = story('market-fall');
    const withShares = (share: number) => ({
      assets: [...fall.assets, { ...fall.assets.find((asset) => asset.id === 'etf-mondo')!, id: 'cripto', assetClass: 'crypto' as const }],
      marketByAsset: new Map([['etf-mondo', share], ['cripto', -9600 - share]]),
    });
    expect(marketFactDirection(shockOf(fall), withShares(1500))).toBeNull();
    expect(marketFactDirection(shockOf(fall), withShares(-4700))).toBeNull();
    expect(marketFactDirection(shockOf(fall), withShares(-4800))).toBe('down');
  });
});

describe('what the model is asked', () => {
  it('names what the jolts are made of', () => {
    expect(namesIn(detectMonthShocks(story('market-fall')))).toEqual(detectMonthShocks(story('market-fall')).shocks.flatMap((shock) => (shock.kind === 'market' ? shock.movers.map(({ label }) => label) : [])));
    expect(namesIn(detectMonthShocks(story('purchase-with-costs')))).toEqual(expect.arrayContaining(['Casa nuova']));
    expect(namesIn(detectMonthShocks(story('deed'))).length).toBeGreaterThan(0);
  });

  // The funds up, the ETFs down: one word for both would say that the markets took and gave in the same month.
  it('never calls «mercati» what the first line does not count', () => {
    const input = buildStory({ holdings: [...household(), fund('fondo', 'Fondo', 150000)], paidIn: 100, typed: { fondo: 15000 }, prices: { 'etf-mondo': 0.92, 'etf-europa': 0.92 } });
    const prompt = formatMonthShockForPrompt(detectMonthShocks(input)).replace(/\u00a0/g, ' ');
    expect(prompt).toContain('i mercati hanno tolto 9600 €');
    expect(prompt).toContain('; mercati −9600 €; valore di ciò che questi mercati non contano (per esempio fondi pensione,');
    expect(prompt).toContain('a fotografia fatta) +14.900 €;');
    expect(formatMonthShockForPrompt(detectMonthShocks(story('market-fall'))).replace(/\u00a0/g, ' ')).toContain('; mercati −9600 €; imposte');
  });

  it('holds the month, the first line, its detail and the seven parts', () => {
    const prompt = promptOf('deed');
    expect(prompt).toContain('Mese: dicembre 2026');
    expect(prompt).toContain("Prima riga della nota (già scritta dall'app): Dicembre 2026: spese per 12.500 €, 10.000 € più di un mese tipico (2500 €).");
    expect(prompt).toContain('Dettaglio: Le voci più grandi: Notaio (4000 €), Agenzia (3500 €) e Banca (2500 €).');
    expect(prompt).not.toContain('Nello stesso mese');
    expect(prompt).toContain('Le parti del mese: risparmio −9500 €; mercati 0 €; imposte 0 €; previdenza 0 €; capitale delle rate 0 €; immobili 0 €; non spiegato 0 €');
    expect(prompt).not.toContain('Attenzione');
    expect(prompt).not.toContain('per differenza');
    expect(prompt).not.toContain('non parlarne');
  });

  it('names the other jolts, the house bought, and a tax as what it took away', () => {
    expect(promptOf('two-jolts')).toContain('Nello stesso mese: i mercati hanno tolto 9600 €');
    expect(promptOf('purchase-with-costs')).toContain('Nello stesso mese: acquisto di Casa nuova.');
    expect(promptOf('taxed-sale')).toContain('imposte −1560 €');
  });

  it('says when the saving and the flows do not hold the same rows', () => {
    const { previous, current, assets, expenses } = story('deed');
    const late = spend('2026-12-30', 'Notaio', 2000, { createdAt: new Date('2027-01-02T10:00:00Z'), updatedAt: new Date('2027-01-02T10:00:00Z') });
    const result = detectMonthShocks(measured(previous, { ...current, createdAt: new Date('2026-12-31T18:00:00Z') }, [...assets], [...expenses, late]));
    expect(result.rowsShift).toBe(2000);
    expect(plain(formatMonthShockForPrompt(result))).toContain('Differiscono di +2000 € per movimenti registrati dopo la loro fotografia.');
  });

  it('says which parts the month could not measure', () => {
    expect(promptOf('market-unmeasured')).toContain('mercati, stimati per differenza');
    expect(promptOf('pending-effect')).toContain("(l'app non ha potuto verificarlo: non parlarne)");
    expect(plain(formatMonthShockForPrompt(detectMonthShocks(buildStory())))).not.toContain('non parlarne');
  });

  it('asks the press about the whole month, in its direction', () => {
    expect(formatMarketFactRequest(2027, 2, 'down')).toBe('Mese: febbraio 2027 (dal 1 al 28 febbraio 2027). In quel mese i mercati azionari sono scesi. Cerca notizie di quel mese.');
    expect(formatMarketFactRequest(2028, 2, 'up')).toContain('dal 1 al 29 febbraio 2028');
    expect(formatMarketFactRequest(2028, 2, 'up')).toContain('sono saliti');
  });
});

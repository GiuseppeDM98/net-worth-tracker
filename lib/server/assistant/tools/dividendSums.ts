import 'server-only';
import { z } from 'zod';
import { dividendTotals } from '@/lib/utils/assistantPortfolioQueries';
import { defineAssistantTool } from './define';
import { assertPeriod, isoDay } from './filters';
import { instrumentName, resolveNamedInstruments } from './instrumentFilters';

/**
 * Dividends and coupons by payment day, in euro, received and announced as two figures and never
 * one: «incassato» is a payment day today or before (the Italian day). A foreign row without its
 * euro amounts counts at its native amount, as every other reader of the app counts it; the notes
 * say how many, and how many coupons are still provisional.
 */
export const dividendSums = defineAssistantTool({
  name: 'dividendi_cedole',
  description:
    "Somma dividendi e cedole per data di pagamento in un periodo, raggruppati per titolo, mese, anno o tipo, in euro: lordo, ritenute e netto. Gli incassati (pagati fino a oggi) e gli annunciati (pagamento futuro) sono sempre due cifre distinte: non sommarle mai. Il rateo pagato comprando un'obbligazione è una riga negativa di tipo Rateo.",
  input: z.strictObject({
    from: isoDay('Primo giorno del periodo, incluso (AAAA-MM-GG), per data di pagamento.'),
    to: isoDay('Ultimo giorno del periodo, incluso (AAAA-MM-GG), per data di pagamento.'),
    groupBy: z
      .enum(['instrument', 'month', 'year', 'kind'])
      .describe('Raggruppa per «instrument» (titolo), «month» (mese), «year» (anno) o «kind» (tipo: dividendo, cedola…).'),
    instruments: z
      .array(instrumentName('Il nome o il ticker di un titolo, come compare nei dati (maiuscole e accenti non contano).'))
      .min(1)
      .optional()
      .describe('Solo i pagamenti di questi titoli, per nome o ticker.'),
  }),
  run: async (input, context) => {
    const period = { from: input.from, to: input.to };
    assertPeriod(period);
    const reads = await context.portfolio();
    const instrumentIds = resolveNamedInstruments(input.instruments, reads.assets);
    const { unconverted, provisional, ...sums } = dividendTotals(reads.dividends, reads.assets, { ...period, instrumentIds }, input.groupBy, context.todayIso);
    const notes = [
      ...(unconverted > 0 ? [`${unconverted === 1 ? '1 riga in valuta senza controvalore in euro: contata al suo' : `${unconverted} righe in valuta senza controvalore in euro: contate al loro`} importo in valuta, come nel resto dell'app.`] : []),
      ...(provisional > 0 ? [`${provisional === 1 ? '1 cedola provvisoria' : `${provisional} cedole provvisorie`}: l'importo cambia quando l'inflazione è definitiva.`] : []),
    ];
    return { period, today: context.todayIso, ...sums, unconverted, provisional, ...(notes.length > 0 ? { notes } : {}) };
  },
});

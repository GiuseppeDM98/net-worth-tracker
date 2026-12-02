import 'server-only';
import { z } from 'zod';
import { listTrades, TRADES_CAP } from '@/lib/utils/assistantPortfolioQueries';
import { defineAssistantTool } from './define';
import { assertPeriod, isoDay } from './filters';
import { instrumentName, resolveNamedInstruments } from './instrumentFilters';

/**
 * The trade ledger by period and by security: each trade with its euro total, fee, withheld tax and
 * — for a sale — the realised result, fee-free as the ledger computes it; the totals of every
 * matching row, not of the shown ones. A baseline is not a trade and is never listed.
 */
export const tradeLedger = defineAssistantTool({
  name: 'operazioni_registro',
  description:
    "Elenca le operazioni del registro (acquisti, vendite, rettifiche) in un periodo, anche per uno o più titoli: per ciascuna data, quantità, prezzo in euro, controvalore, commissioni, tasse trattenute, il totale dell'estratto conto quando è registrato, per una vendita il risultato realizzato e, per un'obbligazione, il rateo di cedola pagato o incassato (negativo se pagato). Per una rettifica la quantità è la nuova posizione totale e il prezzo il nuovo prezzo medio di carico: non ha controvalore. Restituisce anche i totali di TUTTE le operazioni che corrispondono. Usalo per \"cosa ho comprato quest'anno\", \"quanto ho realizzato vendendo X\", \"quante commissioni ho pagato\".",
  input: z.strictObject({
    from: isoDay('Primo giorno del periodo, incluso (AAAA-MM-GG).'),
    to: isoDay('Ultimo giorno del periodo, incluso (AAAA-MM-GG).'),
    instruments: z
      .array(instrumentName('Il nome o il ticker di un titolo, come compare nei dati (maiuscole e accenti non contano).'))
      .min(1)
      .optional()
      .describe('Solo le operazioni di questi titoli, per nome o ticker.'),
    types: z
      .array(z.enum(['buy', 'sell', 'adjustment']))
      .min(1)
      .optional()
      .describe('Solo questi tipi: «buy» = acquisto, «sell» = vendita, «adjustment» = rettifica.'),
    limit: z.number().int().min(1).max(TRADES_CAP).optional().describe('Quante operazioni mostrare, da 1 a 100 (di default 100); i totali restano di tutte.'),
  }),
  run: async (input, context) => {
    const period = { from: input.from, to: input.to };
    assertPeriod(period);
    const reads = await context.portfolio();
    const instrumentIds = resolveNamedInstruments(input.instruments, reads.assets);
    return {
      period,
      today: context.todayIso,
      ...listTrades(reads.trades, reads.assets, { ...period, instrumentIds, types: input.types }, input.limit),
    };
  },
});

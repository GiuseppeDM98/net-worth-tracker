import 'server-only';
import { z } from 'zod';
import { instrumentMonths, netWorthMonths } from '@/lib/utils/assistantPortfolioQueries';
import { defineAssistantTool } from './define';
import { assertPeriod } from './filters';
import { instrumentName, isoMonth, resolveOneInstrument } from './instrumentFilters';

/**
 * The month-end history: the net worth, the liquid net worth and the classes between two months, or
 * one security's quantity, unit price and value. The dummy snapshots follow the user's preference,
 * as the message's bundle does; what has no market price has no unit price, only its value.
 */
export const netWorthHistory = defineAssistantTool({
  name: 'patrimonio_storia',
  description:
    'La storia a fine mese: patrimonio netto, patrimonio liquido e valore per classe tra due mesi; oppure, con un titolo, la sua quantità, il prezzo unitario in euro e il valore mese per mese. Conti, fondi pensione, immobili e prestiti non hanno un prezzo unitario: solo il valore. Al più 60 mesi.',
  input: z.strictObject({
    fromMonth: isoMonth('Primo mese, incluso (AAAA-MM).'),
    toMonth: isoMonth('Ultimo mese, incluso (AAAA-MM).'),
    instrument: instrumentName('Un titolo, per nome o ticker: la sua storia invece di quella del patrimonio.').optional(),
  }),
  run: async (input, context) => {
    assertPeriod({ from: input.fromMonth, to: input.toMonth });
    const reads = await context.portfolio();
    if (input.instrument === undefined) {
      const result = netWorthMonths(reads.snapshots, input.fromMonth, input.toMonth, context.includeDummySnapshots);
      return { ...result, ...(result.points.length === 0 ? { note: 'Nessuno snapshot in questi mesi.' } : {}) };
    }
    const asset = resolveOneInstrument(input.instrument, reads.assets);
    const result = instrumentMonths(reads.snapshots, asset, input.fromMonth, input.toMonth, context.includeDummySnapshots);
    return { instrument: asset.name, ...result, ...(result.points.length === 0 ? { note: 'Nessuno snapshot in questi mesi per questo titolo.' } : {}) };
  },
});

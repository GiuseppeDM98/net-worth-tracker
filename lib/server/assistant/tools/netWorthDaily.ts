import 'server-only';
import { z } from 'zod';
import { DAYS_CAP, instrumentDays, netWorthDays } from '@/lib/utils/assistantPortfolioQueries';
import { isoDaysBefore } from '@/lib/utils/dailySnapshot';
import { defineAssistantTool } from './define';
import { instrumentName, resolveOneInstrument } from './instrumentFilters';

/**
 * The daily archive's points up to today: the net worth, the liquid net worth and the classes day
 * by day, or one security's. An archive with no day in the window is a note, not an error: the
 * archive starts on the day it was switched on.
 */
export const netWorthDaily = defineAssistantTool({
  name: 'patrimonio_giorni',
  description:
    "I punti giornalieri dell'archivio (al più gli ultimi 120 giorni): patrimonio netto, liquido e classi giorno per giorno; oppure, con un titolo, quantità, prezzo unitario e valore. L'archivio parte dal giorno in cui è stato attivato: prima non esistono giorni.",
  input: z.strictObject({
    days: z.number().int().min(1).max(DAYS_CAP).describe('Quanti giorni fino a oggi compreso, da 1 a 120.'),
    instrument: instrumentName('Un titolo, per nome o ticker: i suoi giorni invece di quelli del patrimonio.').optional(),
  }),
  run: async (input, context) => {
    // The security is resolved before the archive is read: a wrong name costs no read.
    const asset = input.instrument === undefined ? null : resolveOneInstrument(input.instrument, (await context.portfolio()).assets);
    const toIso = context.todayIso;
    const fromIso = isoDaysBefore(toIso, input.days - 1);
    const points = await context.daily(fromIso, toIso);
    if (points.length === 0) return { days: 0, note: "L'archivio giornaliero non ha ancora giorni in questo intervallo." };
    if (!asset) return { days: points.length, points: netWorthDays(points) };
    const rows = instrumentDays(points, asset);
    return { instrument: asset.name, points: rows, ...(rows.length === 0 ? { note: 'Nessun giorno in archivio per questo titolo in questo intervallo.' } : {}) };
  },
});

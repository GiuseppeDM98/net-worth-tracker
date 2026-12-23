/**
 * The last 30 days of the daily archive as a block of the Consulente's and the Assistente's data
 * (2026-11-23): where the net worth and the classes went in the last weeks, which the monthly
 * history cannot say.
 */
import type { DailyPoint } from '@/lib/utils/dailySnapshot';
import { ASSET_CLASS_LABELS } from '@/lib/utils/allocationUtils';
import { formatCurrency } from '@/lib/utils/formatters';

export const DAILY_BLOCK_DAYS = 30;
export const DAILY_BLOCK_MIN_POINTS = 5;

const signedPct = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1).replace('.', ',')}%`;

/** `null` = the read failed, which is not an archive with no days (The Absence-Has-Three-Names Rule). */
export function formatDailyBlockForPrompt(points: readonly DailyPoint[] | null): string[] {
  const header = `--- ULTIMI ${DAILY_BLOCK_DAYS} GIORNI (dall'archivio giornaliero: sintesi del patrimonio netto a fine giornata; sono gli ultimi giorni fino a oggi, qualunque periodo tu stia leggendo) ---`;
  if (points === null) return [header, "L'archivio giornaliero non è stato letto: usa la storia mensile."];
  if (points.length < DAILY_BLOCK_MIN_POINTS) {
    return [header, `L'archivio giornaliero ha ${points.length} ${points.length === 1 ? 'giorno' : 'giorni'}: troppo pochi per una lettura. Usa la storia mensile.`];
  }
  const first = points[0];
  const last = points[points.length - 1];
  const low = points.reduce((min, point) => (point.netWorth < min.netWorth ? point : min));
  const high = points.reduce((max, point) => (point.netWorth > max.netWorth ? point : max));
  const lines = [
    header,
    `Dal ${first.iso} al ${last.iso} (${points.length} giorni registrati): da ${formatCurrency(first.netWorth)} a ${formatCurrency(last.netWorth)}${first.netWorth > 0 ? ` (${signedPct((last.netWorth / first.netWorth - 1) * 100)})` : ''}.`,
    `Minimo ${formatCurrency(low.netWorth)} il ${low.iso}; massimo ${formatCurrency(high.netWorth)} il ${high.iso}.`,
    'Per classe (valore, flussi compresi: un acquisto alza la classe quanto un rialzo):',
  ];
  const classes = new Set([...Object.keys(first.byClass), ...Object.keys(last.byClass)]);
  for (const cls of classes) {
    const from = first.byClass[cls] ?? 0;
    const to = last.byClass[cls] ?? 0;
    if (from === 0 && to === 0) continue;
    lines.push(`- ${ASSET_CLASS_LABELS[cls] ?? cls}: da ${formatCurrency(from)} a ${formatCurrency(to)}${from > 0 ? ` (${signedPct((to / from - 1) * 100)})` : ''}`);
  }
  return lines;
}

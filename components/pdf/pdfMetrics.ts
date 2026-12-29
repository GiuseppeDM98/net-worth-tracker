// components/pdf/pdfMetrics.ts
// The figures the Patrimonio section and the Riepilogo both print, so one never says «0» where the other says «—».

import type { PDFMetric } from './primitives/PDFTile';
import { cachedFormatCurrencyEUR, formatPercentageIt } from '@/lib/utils/formatters';

export const NO_TER = 'nessuno strumento ha un TER';

/** Nothing with a price of carry is no gain of zero; a zero as printed takes no sign and no colour. */
export function unrealizedGainMetric(gain: number | null): Omit<PDFMetric, 'label'> {
  if (gain === null) return { value: '—', note: 'nessuna posizione con un prezzo di carico' };
  const amount = cachedFormatCurrencyEUR(Math.abs(gain), true);
  if (Math.round(gain) === 0) return { value: amount };
  return { value: `${gain > 0 ? '+' : '−'}${amount}`, sign: gain > 0 ? 'positive' : 'negative' };
}

export function terMetric(weightedTER: number | null): PDFMetric {
  return {
    label: 'TER medio ponderato',
    ...(weightedTER !== null ? { value: formatPercentageIt(weightedTER, 2), note: 'sui soli strumenti che ne hanno uno' } : { value: '—', note: NO_TER }),
  };
}

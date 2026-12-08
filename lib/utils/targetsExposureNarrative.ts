/**
 * The words of «Soldi o esposizione» (Impostazioni › Allocazione, 2026-12-07): the line over «Converti in
 * esposizione» and the sentence that takes the button's place.
 *
 * A module of its own, apart from `settingsNarrative.ts`, because only the note reads them and the note is
 * a chunk loaded on demand (`components/settings/allocation/TargetsExposureNote.tsx`): in
 * `settingsNarrative.ts` they rode on the page's first load (doc/guide/velocita.md § Registro).
 */
import { ASSET_CLASS_LABELS } from '@/lib/utils/allocationUtils';
import type { Narrative, NarrativeSegment } from '@/lib/utils/narrative';
import { numTrim, pctTrim } from '@/lib/utils/settingsNarrative';
import type { TargetsExposureObstacle } from '@/lib/utils/targetsExposure';
import type { AssetClass } from '@/types/assets';

const prose = (text: string): NarrativeSegment => ({ text });
const figure = (text: string): NarrativeSegment => ({ text, mono: true });
const classLabel = (assetClass: AssetClass): string => ASSET_CLASS_LABELS[assetClass] ?? assetClass;

export interface TargetsExposureInput {
  /** The instruments whose mix moves the figures, by name. */
  instruments: string[];
  rows: Array<{ assetClass: AssetClass; moneyPct: number; exposurePct: number }>;
  /** Σ exposure / Σ money. */
  leverage: number;
}

/**
 * The line over «Converti in esposizione» (lib/utils/targetsExposure.ts): what the targets are today,
 * which instrument makes money and exposure differ, what each class becomes. The figures ARE the
 * preview: the reader sees them before pressing.
 */
export function describeTargetsExposure({ instruments, rows, leverage }: TargetsExposureInput): Narrative {
  const segments: Narrative = [prose('I target sono scritti come soldi: sommano '), figure('100%'), prose('. Ma ')];
  segments.push(
    prose(instruments.length === 1 ? `«${instruments[0]}» non espone quello che costa` : `${instruments.length} strumenti non espongono quello che costano`),
    prose(': come esposizione ')
  );
  const moved = rows.filter((row) => Math.abs(row.exposurePct - row.moneyPct) > 0.005);
  moved.forEach((row, index) => {
    segments.push(
      prose(`${index > 0 ? ', ' : ''}${classLabel(row.assetClass)} ${index === 0 ? 'passa ' : ''}da `),
      figure(pctTrim(row.moneyPct)),
      prose(' a '),
      figure(pctTrim(row.exposurePct))
    );
  });
  if (leverage > 1.005) segments.push(prose(', e il totale è una leva di '), figure(`${numTrim(leverage)}×`));
  segments.push(prose(`. Allocazione misura l'esposizione.`));
  return segments;
}

/**
 * Why «Converti in esposizione» is not offered (`TargetsExposureObstacle`, lib/utils/targetsExposure.ts):
 * the sentence that takes the button's place, with where the cure is.
 */
export function describeTargetsExposureObstacle(obstacle: TargetsExposureObstacle): string {
  if (obstacle.kind === 'unnamed-leg') {
    const label = classLabel(obstacle.assetClass);
    const whose = obstacle.instrument ? `«${obstacle.instrument}»` : 'uno strumento';
    return `Qui non si converte: la parte di ${whose} in ${label} non ha una sottocategoria, e nei target ${label} è divisa in sottocategorie. Dalle un nome in Patrimonio, poi torna qui.`;
  }
  return `Qui non si converte: una parte dello strumento è liquidità, che nei target è una cifra fissa. Convertiti sommerebbero ${pctTrim(obstacle.total)}, e «Salva» li rifiuterebbe: vanno riscritti a mano.`;
}

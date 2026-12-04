/**
 * The words of the contribution form that depend on what is typed: what ticking «Il valore del fondo
 * lo comprende già» does (owner, 2026-12-04: the box never stands without its explanation), and what
 * saving an edit will move. Pure: the balances are `pensionContributions.ts`'s rule, never re-derived.
 */
import { formatCurrency } from '@/lib/utils/formatters';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import { contributionEditEffects, isValueTypedAfter, type ContributionBalanceFields } from '@/lib/utils/pensionContributions';
import type { PensionContribution } from '@/types/pension';

export const ALREADY_IN_VALUE_LABEL = 'Il valore del fondo lo comprende già';

/** The line under the box, for each of its two positions. `keepsAccount`: an edited row that stays linked to an account. */
export function describeAlreadyInValue(checked: boolean, keepsAccount: boolean): string {
  if (!checked) {
    return 'Spuntala per un versamento passato che è già dentro il valore che vedi, per esempio perché lo hai copiato dall’estratto conto. Senza la spunta l’importo si aggiunge adesso al valore del fondo.';
  }
  return (
    'Il valore del fondo non cambia' +
    (keepsAccount ? '' : ' e nessun conto viene scalato') +
    '. Il versamento conta nel mese della sua data: così il mese in cui lo registri non mostra una falsa perdita di mercato. Deduzione e totale versato lo contano come gli altri.'
  );
}

/** The line at the foot of the form for a NEW contribution. */
export const NEW_CONTRIBUTION_ORDER =
  'Il versamento aumenta subito il valore del fondo. Registra prima tutti i versamenti del mese, poi aggiorna il valore con «Aggiorna valore» quando arriva l’estratto conto — che li include già. Meglio entro la fine del mese di competenza: lo storico congela una fotografia a fine mese.';

interface NamedAsset {
  id: string;
  name: string;
  type: string;
  lastPriceUpdate?: Date | null;
}

const dayOf = (date: Date): string => getItalyDateIso(date).split('-').reverse().join('/');

/**
 * What saving the edit moves, one clause per balance, and why the fund's value stays when it does.
 * Null while the form is incomplete (no amount yet).
 */
export function describeContributionEdit(input: {
  before: PensionContribution;
  after: ContributionBalanceFields;
  assets: readonly NamedAsset[];
}): string | null {
  const { before, after, assets } = input;
  if (!Number.isFinite(after.amount) || after.amount <= 0 || !after.assetId) return null;
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const isTyped = (fundId: string) => isValueTypedAfter(byId.get(fundId), before.createdAt);

  const moves = contributionEditEffects(before, after, isTyped)
    .filter(({ assetId }) => byId.has(assetId))
    .map(({ assetId, delta }) => {
      const asset = byId.get(assetId)!;
      const subject = asset.type === 'pensionFund' ? `il valore di ${asset.name}` : `il saldo di ${asset.name}`;
      return `${subject} ${delta > 0 ? 'sale' : 'scende'} di ${formatCurrency(Math.abs(delta))}`;
    });

  const fund = byId.get(after.assetId);
  // Said only when the value WOULD have moved: a note or a date changed leaves every balance alone.
  const wouldMoveFund = contributionEditEffects(before, after, () => false).some(({ assetId }) => isTyped(assetId));
  const typedClause =
    wouldMoveFund && fund?.lastPriceUpdate
      ? `Il valore di ${fund.name} resta quello che hai aggiornato il ${dayOf(fund.lastPriceUpdate)}, dopo questo versamento.`
      : '';
  const moveClause = moves.length > 0 ? `Salvando, ${moves.join(' e ')}.` : typedClause ? '' : 'Salvando non si muove nessun saldo.';
  return [moveClause, typedClause].filter(Boolean).join(' ');
}

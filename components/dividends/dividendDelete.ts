/**
 * The delete of one payment, shared by the table's row and the record's detail (2026-12-04: the detail is
 * what a phone opens, and until then the delete was in the desktop table alone).
 */
import { format } from 'date-fns';
import { it } from 'date-fns/locale';
import type { Dividend, DividendType } from '@/types/dividend';
import { toast } from 'sonner';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import { toDate } from '@/lib/utils/dateHelpers';
import { describeDividendDeleteConsequence, describeWriteError } from '@/lib/utils/dialogNarrative';
import { dividendTypeNoun } from '@/lib/utils/dividendiNarrative';

export const formatDividendDay = (date: Parameters<typeof toDate>[0]): string => format(toDate(date), 'dd/MM/yyyy', { locale: it });

/** «la cedola di BTP Valore del 10/09/2026» — how a payment names itself to an action. */
export function dividendRowName(dividend: Dividend): string {
  return `${dividendTypeNoun(dividend.dividendType as DividendType)} di ${dividend.assetTicker || dividend.assetName} del ${formatDividendDay(dividend.paymentDate)}`;
}

/** What the second press of an armed «Elimina» does. */
export function dividendDeleteConsequence(dividend: Dividend): string {
  return describeDividendDeleteConsequence({
    what: dividendTypeNoun(dividend.dividendType as DividendType),
    paymentDate: formatDividendDay(dividend.paymentDate),
    hasExpense: !!dividend.expenseId,
  });
}

/** Deletes the payment and its Cashflow row and says the outcome; `onDeleted` runs on success alone. */
export async function deleteDividend(dividendId: string, onDeleted: () => void): Promise<void> {
  try {
    const response = await authenticatedFetch(`/api/dividends/${dividendId}`, { method: 'DELETE' });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || error.error || "Errore nell'eliminazione del dividendo");
    }
    toast.success('Pagamento eliminato');
    onDeleted();
  } catch (error) {
    console.error('Error deleting dividend:', error);
    toast.error(describeWriteError(error));
  }
}

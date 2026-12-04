import { toast } from 'sonner';
import { describePremiumOutcome, describePremiumReminder } from '@/lib/utils/bondPremium';

/**
 * After a trade on a bond with a final premium (2026-11-23): the units it removed, or the reminder to check
 * the count after a purchase or a sale was edited or deleted; neither, no toast. A function of its own so a caller can
 * invoke it inside a try block: the React Compiler does not lower a conditional there.
 */
export function toastPremium(
  outcome: Parameters<typeof describePremiumOutcome>[0],
  mutation: Parameters<typeof describePremiumReminder>[0],
): void {
  const sentence = describePremiumOutcome(outcome) ?? describePremiumReminder(mutation);
  if (sentence) toast.info(sentence);
}

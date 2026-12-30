import { isRefused } from '@/lib/services/readStillThere';

/** What was read to prepare a transaction is no longer so: another window wrote in between, or this one did and its answer was lost. */
export class MovedOnError extends Error {}

const MAX_ATTEMPTS = 3;

/**
 * Runs an attempt again, from its own reads, when what it had read moved on before its transaction: a query cannot run
 * inside a transaction, and the SDK repeats the transaction alone. A refusal starts over too: the rules refuse the read of a document
 * deleted in between, and the new reads find out.
 */
export async function startingOver<T>(attempt: () => Promise<T>): Promise<T> {
  for (let count = 1; ; count += 1) {
    try {
      return await attempt();
    } catch (error) {
      if (count === MAX_ATTEMPTS || !(error instanceof MovedOnError || isRefused(error))) throw error;
    }
  }
}

/**
 * Marks an error whose message is ALREADY the product's own Italian — a 422 body the server
 * wrote for a reader, not a provider string.
 *
 * Without the marker `describeWriteError` (lib/utils/dialogNarrative.ts) cannot tell those apart from an SDK message
 * and has to drop both, which would throw away the only sentences that know why a trade was
 * refused ("Non puoi vendere 12 quote: ne possiedi 8").
 *
 * Its own module so a service can refuse in words without carrying every modal's sentences into its pages.
 */
export const USER_FACING_ERROR = Symbol.for('nwt.userFacingError');

export function userFacingError(message: string): Error {
  const error = new Error(message);
  (error as unknown as Record<symbol, boolean>)[USER_FACING_ERROR] = true;
  return error;
}

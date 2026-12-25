import { useSyncExternalStore } from 'react';

/** The store never changes: the only fact is server (false) against client (true). Module-level so it is stable. */
const neverChanges = () => () => {};

/**
 * False in the server HTML and on the hydrating render, true afterwards. For a control that must not be
 * used before React's handlers are attached (a native form submit would reload the page).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(neverChanges, () => true, () => false);
}

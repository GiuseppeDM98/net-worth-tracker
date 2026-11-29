/**
 * Patrimonio's two tabs (2026-11-29): «Posizioni», the page as it always was, and «Andamento», each
 * instrument month by month — addressable as `/dashboard/assets?tab=andamento`. Pure, so the URL's
 * reading is tested without the page.
 */
export const ASSETS_TAB_IDS = ['posizioni', 'andamento'] as const;

export type AssetsTabId = (typeof ASSETS_TAB_IDS)[number];

/** The tab a `?tab=` value opens: «Andamento» for its own id, «Posizioni» for nothing and for anything else. */
export function getInitialTab(param: string | null): AssetsTabId {
  return param === 'andamento' ? 'andamento' : 'posizioni';
}

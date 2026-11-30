import 'server-only';
import { z } from 'zod';
import type { Asset } from '@/types/assets';
import { resolveInstruments } from '@/lib/utils/assistantPortfolioQueries';
import { AssistantToolError } from './define';

/**
 * What the four portfolio tools share: the month, the name of a security, and the refusals the
 * model can act on — a name that finds nothing (with the names that exist), a name that finds
 * several when the tool wants one. In the prompt «strumenti» are the tools: here the user's
 * securities are «titoli», in every sentence the model reads.
 */

/** How many existing names an error lists: enough to correct a name, short enough to read. */
const LISTED_NAMES_MAX = 40;

export function isoMonth(description: string) {
  return z.string().regex(/^\d{4}-\d{2}$/, 'scrivi il mese come AAAA-MM').describe(description);
}

export function instrumentName(description: string) {
  return z.string().trim().min(1).describe(description);
}

function unknownError(unknown: readonly string[], assets: readonly Pick<Asset, 'name'>[]): AssistantToolError {
  const names = assets.map((asset) => asset.name);
  const listed = names.slice(0, LISTED_NAMES_MAX).join(', ') || 'nessuno';
  const more = names.length > LISTED_NAMES_MAX ? '…' : '';
  return new AssistantToolError(`Nessun titolo si chiama ${unknown.map((name) => `«${name}»`).join(', ')}. Esistono: ${listed}${more}.`);
}

/** The ids the names point at (null = no filter); a name that finds nothing is refused. */
export function resolveNamedInstruments(names: readonly string[] | undefined, assets: readonly Asset[]): Set<string> | null {
  const { ids, unknown } = resolveInstruments(names, assets);
  if (unknown.length > 0) throw unknownError(unknown, assets);
  return ids;
}

/** The ONE instrument a name points at; none or several are refused with the names to choose from. */
export function resolveOneInstrument(name: string, assets: readonly Asset[]): Asset {
  const ids = resolveNamedInstruments([name], assets);
  const matches = assets.filter((asset) => ids?.has(asset.id));
  if (matches.length > 1) {
    throw new AssistantToolError(`«${name}» corrisponde a più titoli: ${matches.map((asset) => asset.name).join(', ')}. Scegline uno.`);
  }
  return matches[0];
}

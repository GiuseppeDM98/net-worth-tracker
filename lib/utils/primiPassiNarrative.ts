import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import type { Narrative } from '@/lib/utils/narrative';
import type { PrimiPassi, PrimoPasso, PrimoPassoId, PrimoPassoState } from '@/lib/utils/primiPassi';
import type { AssetAllocationTarget } from '@/types/assets';

/**
 * The words of «Primi passi» (2026-12-15): the path at `/dashboard/primi-passi` reads them, and so does the
 * Panoramica's tile (doc/guide/primi-passi.md). Every sentence lives here, none in a component.
 */

/** The path's route; the tile's action and the done card's links read it from here. */
export const PRIMI_PASSI_ROUTE = '/dashboard/primi-passi';

export const PRIMI_PASSI_TITLE = 'Primi passi';
export const PRIMI_PASSI_DESCRIPTION = 'Tre cose per cominciare: uno strumento, una voce, uno snapshot.';
export const PRIMI_PASSI_DEMO = 'I primi passi non servono nell\'account demo: qui i dati ci sono già.';

/** The step's name as a row of the tile and of the path. */
export const PRIMO_PASSO_LABEL: Record<PrimoPassoId, string> = {
  strumento: 'Il primo strumento',
  voce: 'La prima voce del Cashflow',
  snapshot: 'Il primo snapshot',
};

/** «Passo 1 di 3 · lo strumento»: PathCard's theme, lower case as the other paths'. */
export const PRIMO_PASSO_THEME: Record<PrimoPassoId, string> = {
  strumento: 'lo strumento',
  voce: 'la voce',
  snapshot: 'lo snapshot',
};

export const PRIMO_PASSO_STATE_LABEL: Record<PrimoPassoState, string> = {
  done: 'Fatto',
  todo: 'Da fare',
  'created-not-bought': 'Creato, non ancora comprato',
  'after-instrument': 'Dopo il primo strumento',
};

export const PRIMO_PASSO_QUESTION: Record<PrimoPassoId, string> = {
  strumento: 'Cosa possiedi oggi?',
  voce: 'Qual è l\'ultima spesa o entrata che ricordi?',
  snapshot: 'Vuoi fotografare il patrimonio adesso?',
};

/** The door's label while the step is open. */
export function describePrimoPassoDoor(id: PrimoPassoId, state: PrimoPassoState): string {
  if (id === 'strumento') return state === 'created-not-bought' ? 'Registra il primo acquisto' : 'Aggiungi il primo strumento';
  if (id === 'voce') return 'Aggiungi la prima voce';
  return 'Salva lo snapshot';
}

/** The hour of `/api/cron/monthly-snapshot` in `vercel.json` (`0 18 * * *`), pinned by a test. */
export const SNAPSHOT_CRON_UTC_HOUR = 18;

/**
 * «stasera» while the next nightly run falls on today's Italian date, «domani sera» once it has passed.
 * The run may fall anywhere inside its hour, so «stasera» holds until the hour is OVER: 19:00 UTC is 20:00
 * in winter and 21:00 in summer, and after midnight in Italy the UTC day is still yesterday's — so the
 * run's Italian DATE is compared, never the UTC hour alone.
 */
export function describeSnapshotWait(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), SNAPSHOT_CRON_UTC_HOUR + 1));
  if (now.getTime() >= next.getTime()) next.setUTCDate(next.getUTCDate() + 1);
  const when = getItalyDateIso(next) === getItalyDateIso(now) ? 'stasera' : 'domani sera';
  return `Se non lo fai tu, ne viene salvato uno da solo ${when}.`;
}

export function describePrimoPassoHelp(id: PrimoPassoId, state: PrimoPassoState, now: Date, emptyAssetName: string | null): string {
  if (state === 'done') return 'Fatto.';
  if (id === 'strumento') {
    return state === 'created-not-bought' && emptyAssetName
      ? `${emptyAssetName} è creato, non ancora comprato: registra il primo acquisto.`
      : 'Un conto, un investimento, una casa: comincia da uno, gli altri li aggiungi dal Patrimonio.';
  }
  if (id === 'voce') return 'Basta una voce: la categoria la crei mentre la scrivi.';
  return describeSnapshotWait(now);
}

export const PRIMI_PASSI_LEDGER_WAIT = 'Preparo il registro delle operazioni…';
export const PRIMI_PASSI_SNAPSHOT_BLOCKED = 'Prima serve il primo strumento.';
export const PRIMI_PASSI_SNAPSHOT_SAVING = 'Salvo lo snapshot…';
export const PRIMI_PASSI_SNAPSHOT_FAILED = 'Lo snapshot non è stato salvato: riprova.';
export const PRIMI_PASSI_LATER = 'Più tardi';

export const PRIMI_PASSI_DONE_HEADLINE = 'I primi passi sono fatti.';
export const PRIMI_PASSI_DONE_HELP = 'Da qui in poi la Panoramica racconta il mese da sola.';
export const PRIMI_PASSI_STARTING_TARGETS = 'L\'allocazione parte da 60% azioni e 40% obbligazioni finché non la cambi.';

/** The class-level targets are still the ones signup wrote (`getDefaultTargets`): 60 equity, 40 bonds, the rest 0. */
export function usesStartingTargets(targets: AssetAllocationTarget | null | undefined, starting: AssetAllocationTarget): boolean {
  if (!targets) return false;
  const classes = new Set([...Object.keys(starting), ...Object.keys(targets)]);
  for (const assetClass of classes) {
    const stored = targets[assetClass]?.targetPercentage ?? 0;
    const initial = starting[assetClass]?.targetPercentage ?? 0;
    if (stored !== initial) return false;
  }
  return true;
}

// ─── The Panoramica's tile ───────────────────────────────────────────────────

// The row's eyebrow, the toast and the aside live in primiPassiRow.ts: the Panoramica's static code reads them.
export { PRIMI_PASSI_EYEBROW, PRIMI_PASSI_HIDE_FAILED, describePrimiPassiAside } from '@/lib/utils/primiPassiRow';
export const PRIMI_PASSI_HIDE = 'Nascondi';

function missingName(step: PrimoPasso): string {
  if (step.id === 'strumento') return step.state === 'created-not-bought' ? 'il primo acquisto' : 'il primo strumento';
  if (step.id === 'voce') return 'la prima voce del Cashflow';
  return 'il primo snapshot';
}

/** «Manca …» / «Mancano … e …» / «Mancano …, … e ….»: the tile's reading, in the steps' order. */
export function describePrimiPassiReading(passi: PrimiPassi): Narrative {
  const missing = passi.steps.filter((step) => step.state !== 'done').map(missingName);
  if (missing.length === 0) return [{ text: PRIMI_PASSI_DONE_HEADLINE }];
  if (missing.length === 1) return [{ text: `Manca ${missing[0]}.` }];
  const last = missing[missing.length - 1];
  return [{ text: `Mancano ${missing.slice(0, -1).join(', ')} e ${last}.` }];
}

/** «Comincia» at zero progress, «Continua» once a step is done. */
export function describePrimiPassiAction(passi: PrimiPassi): string {
  return passi.steps.some((step) => step.state === 'done') ? 'Continua' : 'Comincia';
}

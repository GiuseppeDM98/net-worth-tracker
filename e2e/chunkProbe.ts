/**
 * Which JavaScript chunks a page has downloaded, identified by their CONTENT (2026-09-30):
 * a chunk's name changes with every build, a string the module carries does not. Shared by
 * `bundle.lazy{,.mobile}.spec.ts`, `assets.rows{,.mobile}.spec.ts` and `lazyTabLanding.ts`. A helper,
 * not a spec: the FILENAME chooses the project (AGENTS.md § 5), and this one is collected by none.
 *
 * What these probes prove is that an IMPORT is lazy (the module is not fetched until the moment it
 * is needed), never how big a chunk is — that is `npm run perf:budget`'s, on the build.
 */
import type { APIResponse, Page, Route } from '@playwright/test';

/**
 * Each signature is a STRING LITERAL of its module (2026-11-16), because the whole run is served from
 * a production build (`npm run test:e2e`) and an area run from `next dev`: a minifier renames
 * functions and drops comments and module paths, never a string. Until that day they were a
 * function's name or a `node_modules/…` path, which only a dev chunk keeps — on the build the
 * presence checks went red and the absence checks green asserting nothing.
 *
 * A literal that sits in ONE source file of `app/`, `components/`, `lib/`, and never in a comment
 * (a dev chunk keeps the comments): `__tests__/chunkSignatures.test.ts` holds both, for every entry.
 * Not the module's PATH either: the importer's chunk names it in the loader of its `import()`.
 */
export const CHUNK_SIGNATURES = {
  /** pdfkit's file header, inside `@react-pdf/renderer`'s engine: no module of ours writes it. */
  pdfEngine: { text: '%PDF-', module: 'node_modules/@react-pdf/pdfkit/lib/pdfkit.browser.js' },
  /**
   * d3-sankey's own throw. Not the bare words: `lib/utils/cashflowSankey.ts` quotes them in a comment,
   * and its dev chunk reaches the phone, which must never fetch the Sankey.
   */
  sankey: { text: 'Error("circular link")', module: 'node_modules/d3-sankey/src/sankey.js' },
  underwaterChart: { text: 'Distanza dal massimo: nessun mese misurato.', module: 'components/performance/UnderwaterDrawdownChart.tsx' },
  /** The Flusso tile, loaded by «Dettaglio» on Analisi since 2026-11-12 (`DettaglioDisclosure.tsx`). */
  flussoTile: { text: 'Raggruppa il flusso', module: 'components/cashflow/analisi/tiles/FlussoTile.tsx' },
  dividendsTab: { text: 'Scarica dividendi storici per gli strumenti con ISIN', module: 'components/dividends/DividendTrackingTab.tsx' },
  splitTab: { text: 'Entrate in comune e quota da dividere', module: 'components/cashflow/ExpenseSplitTab.tsx' },
  /** Allocazione › Accumulo, loaded on demand (2026-11-12): its verdict's accessible name. */
  accumuloTab: { text: 'Verdetto sul piano di accumulo', module: 'components/allocation/AccumuloTab.tsx' },
  /** The shortest of them: the one string only the sparkline writes (its name's «in salita»). */
  assetSparkline: { text: 'in salita', module: 'components/assets/AssetSparkline.tsx' },
  /** Patrimonio's dialogs, loaded on demand since 2026-12 (components/assets/lazyAssetDialogs.tsx). */
  assetDialog: { text: 'Titoli azionari quotati in borsa', module: 'components/assets/AssetDialog.tsx' },
  transactionDialog: { text: 'Il rateo non può essere negativo', module: 'components/assets/TransactionDialog.tsx' },
  /** A movement's dialogs, on demand since 2026-12 (components/expenses/lazyExpenseDialogs.tsx). */
  expenseDialog: { text: 'Campi rate incompleti o non validi', module: 'components/expenses/ExpenseDialog.tsx' },
  seriesDeleteDialog: { text: 'Elimina una rata o il piano', module: 'components/expenses/SeriesDeleteDialog.tsx' },
  linkSeriesDialog: { text: 'Scegli il conto che le voci future della serie scaleranno alla loro data.', module: 'components/expenses/LinkSeriesDialog.tsx' },
  /** Impostazioni's non-default tabs, on demand since 2026-12 (components/settings/tabs/lazySettingsTabs.tsx). */
  settingsSpeseTab: { text: 'Errore durante la riassegnazione delle spese', module: 'components/settings/tabs/SpeseTab.tsx' },
  settingsGeneraleTab: { text: 'Email inviata ai destinatari.', module: 'components/settings/tabs/GeneraleTab.tsx' },
  /** A tab of FIRE, on demand with its charts. */
  monteCarloTab: { text: 'Parametri degli scenari salvati', module: 'components/fire-simulations/MonteCarloTab.tsx' },
  /** Storico's first chart, on demand since 2026-12-26 (components/history/lazyHistoryPlots.tsx). */
  evoluzionePlot: { text: 'evoluzione-note-dot', module: 'components/history/tiles/EvoluzionePlot.tsx' },
  /** Dialogs on demand since 2026-12: one per page is enough to prove the page's module. */
  hallOfFameNoteDialog: { text: 'Premi di nuovo per eliminare la nota', module: 'components/hall-of-fame/HallOfFameNoteDialog.tsx' },
  pdfExportDialog: { text: 'Scegli almeno una sezione', module: 'components/pdf/PDFExportDialog.tsx' },
  snapshotSearchDialog: { text: 'Cerca per mese o anno', module: 'components/history/SnapshotSearchDialog.tsx' },
  assistantModals: { text: 'Riprendi una conversazione', module: 'components/assistant/AssistantModals.tsx' },
  /** Egeo's drawings, fetched only by who wears it: the temple's roof and first column. */
  egeoCostume: { text: 'M2 8 L11 2 L20 8 M4 8', module: 'components/costumes/egeo.tsx' },
  /** Orbita's piece on the Panoramica, inside its costume's chunk since 2027-01-01: the bar's accessible name. */
  orbitaPiece: { text: 'Quadro rapido', module: 'components/dashboard/overview/ResourceBar.tsx' },
} as const;

export const PDF_ENGINE_SIGNATURE = CHUNK_SIGNATURES.pdfEngine.text;
export const SANKEY_SIGNATURE = CHUNK_SIGNATURES.sankey.text;
export const UNDERWATER_CHART_SIGNATURE = CHUNK_SIGNATURES.underwaterChart.text;
export const FLUSSO_TILE_SIGNATURE = CHUNK_SIGNATURES.flussoTile.text;
export const DIVIDENDS_TAB_SIGNATURE = CHUNK_SIGNATURES.dividendsTab.text;
export const SPLIT_TAB_SIGNATURE = CHUNK_SIGNATURES.splitTab.text;
export const ACCUMULO_TAB_SIGNATURE = CHUNK_SIGNATURES.accumuloTab.text;
export const SPARKLINE_SIGNATURE = CHUNK_SIGNATURES.assetSparkline.text;
export const ASSET_DIALOG_SIGNATURE = CHUNK_SIGNATURES.assetDialog.text;
export const TRANSACTION_DIALOG_SIGNATURE = CHUNK_SIGNATURES.transactionDialog.text;
export const EXPENSE_DIALOG_SIGNATURE = CHUNK_SIGNATURES.expenseDialog.text;
export const SERIES_DELETE_DIALOG_SIGNATURE = CHUNK_SIGNATURES.seriesDeleteDialog.text;
export const LINK_SERIES_DIALOG_SIGNATURE = CHUNK_SIGNATURES.linkSeriesDialog.text;
export const SETTINGS_SPESE_TAB_SIGNATURE = CHUNK_SIGNATURES.settingsSpeseTab.text;
export const SETTINGS_GENERALE_TAB_SIGNATURE = CHUNK_SIGNATURES.settingsGeneraleTab.text;
export const MONTE_CARLO_TAB_SIGNATURE = CHUNK_SIGNATURES.monteCarloTab.text;
export const EVOLUZIONE_PLOT_SIGNATURE = CHUNK_SIGNATURES.evoluzionePlot.text;
export const HALL_OF_FAME_NOTE_DIALOG_SIGNATURE = CHUNK_SIGNATURES.hallOfFameNoteDialog.text;
export const PDF_EXPORT_DIALOG_SIGNATURE = CHUNK_SIGNATURES.pdfExportDialog.text;
export const SNAPSHOT_SEARCH_DIALOG_SIGNATURE = CHUNK_SIGNATURES.snapshotSearchDialog.text;
export const ASSISTANT_MODALS_SIGNATURE = CHUNK_SIGNATURES.assistantModals.text;
export const EGEO_COSTUME_SIGNATURE = CHUNK_SIGNATURES.egeoCostume.text;
export const ORBITA_PIECE_SIGNATURE = CHUNK_SIGNATURES.orbitaPiece.text;

const CHUNK_URL = /\/_next\/static\/chunks\/.+\.js(\?|$)/;

export interface ChunkProbe {
  /** The chunk URLs received so far whose body carries the signature, once every body has been read. */
  matching(): Promise<string[]>;
  /**
   * How many chunks have been asked for and not yet answered. An ABSENCE reads `matching()` only
   * once this is 0: a chunk still on the wire has no body to match.
   */
  pending(): number;
}

/** Start listening BEFORE the navigation: a chunk that arrived earlier is invisible to the probe. */
export function probeChunks(page: Page, signature: string): ChunkProbe {
  const bodies: Promise<string | null>[] = [];
  const onTheWire = new Set<unknown>();
  page.on('request', (request) => {
    if (CHUNK_URL.test(request.url())) onTheWire.add(request);
  });
  page.on('requestfinished', (request) => onTheWire.delete(request));
  page.on('requestfailed', (request) => onTheWire.delete(request));
  page.on('response', (response) => {
    const url = response.url();
    if (!CHUNK_URL.test(url)) return;
    bodies.push(response.text().then((body) => (body.includes(signature) ? url : null), () => null));
  });
  return {
    async matching() {
      const urls = await Promise.all(bodies);
      return urls.filter((url): url is string => url !== null);
    },
    pending: () => onTheWire.size,
  };
}

/**
 * A chunk passing through a route, with its body; `null` when the test ended, or the page moved on, while it was on
 * its way (reproduced 10 times out of 12 on 2026-12-27): nobody is waiting for it, so it is let go. Any other failure
 * is thrown. Every handler that reads a chunk's body reads it here.
 */
export async function readChunk(route: Route): Promise<{ response: APIResponse; body: string } | null> {
  try {
    const response = await route.fetch({ maxRetries: 2 });
    return { response, body: await response.text() };
  } catch (error) {
    if (!/disposed|Test ended|has been closed/.test(String(error))) throw error;
    await route.continue().catch(() => {});
    return null;
  }
}

/**
 * Hold back every chunk whose body carries the signature until `release()` is called — so the
 * placeholder that stands in for it stays on screen until the test has measured it. A fixed delay
 * is not enough: a chunk requested early (the Sankey's, from FlussoTile's module evaluation) can
 * outlast any delay before the page's reads return and the placeholder is drawn (seen 2026-09-30).
 */
export async function holdChunks(page: Page, signature: string | readonly string[]): Promise<{ release: () => void; held: () => number }> {
  let release!: () => void;
  let held = 0;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(CHUNK_URL, async (route) => {
    const chunk = await readChunk(route);
    // A chunk nobody waits for any more goes on unheld, and `held()` stays at 0.
    if (!chunk) return;
    const { response, body } = chunk;
    if ([signature].flat().some((text) => body.includes(text))) {
      held++;
      await released;
    }
    await route.fulfill({ response, body });
  });
  // `held()` is how many chunks the signature has stopped so far. A test whose check holds even when
  // nothing is stopped (Dividendi's: the tab's loading state IS the page's placeholder) asserts it, or
  // a signature that matches no chunk leaves it green asserting nothing — on the production build
  // until 2026-11-16, when the signatures were function names a minifier renames.
  return { release, held: () => held };
}

/**
 * Hold back every request matching the glob until `release()` is called (then let it through
 * untouched) — to keep a surface in its loading state while it is measured: Dividendi's
 * `/api/dividends/stats`, or Firestore's `Listen` channel for a read started after the call.
 */
export async function holdRequests(page: Page, glob: string): Promise<{ release: () => Promise<void> }> {
  let open!: () => void;
  const released = new Promise<void>((resolve) => {
    open = resolve;
  });
  const handler = async (route: Route) => {
    await released;
    await route.continue();
  };
  await page.route(glob, handler);
  return {
    async release() {
      open();
      await page.unroute(glob, handler);
    },
  };
}

/**
 * Record every `layout-shift` entry from the first frame, with the time it happened and whether a
 * user input had just preceded it (the browser's own `hadRecentInput`), on `window.__layoutShifts`.
 */
export async function recordLayoutShifts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const shifts: { value: number; startTime: number; hadRecentInput: boolean }[] = [];
    (window as unknown as { __layoutShifts: typeof shifts }).__layoutShifts = shifts;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as { value: number; startTime: number; hadRecentInput: boolean }[]) {
        shifts.push({ value: entry.value, startTime: entry.startTime, hadRecentInput: entry.hadRecentInput });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
}

/** The sum of the layout shifts recorded after `since` (a `performance.now()` of the page). */
export async function layoutShiftSince(page: Page, since: number): Promise<number> {
  return page.evaluate(
    (from) =>
      (window as unknown as { __layoutShifts: { value: number; startTime: number }[] }).__layoutShifts
        .filter((shift) => shift.startTime >= from)
        .reduce((sum, shift) => sum + shift.value, 0),
    since,
  );
}

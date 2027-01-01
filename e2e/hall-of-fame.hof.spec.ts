/**
 * Hall of Fame at 1440 — the page's FIRST browser spec (Impeccable critique of 2026-09-24).
 *
 * WHAT IS DELIBERATELY NOT HERE: the wording of every reading. Each sentence is pinned in
 * `__tests__/hallOfFameNarrative.test.ts`, where it costs milliseconds. A browser is spent here
 * only on what a browser alone can see (a label cut by its column, a chart's axis, where the
 * focus lands) and on the readings whose value crosses the WHOLE data path — Firestore → the
 * real recalculation route → the stored document → the summary → the tile.
 *
 * The account and the arithmetic are `scripts/seedHallOfFameE2E.mts`: 46 record months from
 * dicembre 2022, best month marzo 2024 (+18.400 €), income record dicembre 2025 (6900 € against
 * an average of 3660 € → «l'88,5% sopra»), a first year of two months. The seed writes NO
 * `hall-of-fame` document: the first test builds it through «Aggiorna i record», as the user
 * would, and the tests below read what the route wrote.
 */

import { test, expect, type Page } from '@playwright/test';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, type DocumentData } from 'firebase-admin/firestore';
import { FIRESTORE_DOCUMENTS, PROJECT_ID, pointAdminAtEmulator } from './emulator';
import { stopClockAtFixture } from './fixtureClock';

pointAdminAtEmulator();
const UID = 'hof-user';
const FIRESTORE = FIRESTORE_DOCUMENTS;
/** Without this header the emulator answers as an anonymous client and every read is silently empty. */
const OWNER_HEADERS = { Authorization: 'Bearer owner' };

/** The page as the seed leaves it: no document yet, so the empty verdict, or whatever is there. */
async function gotoPage(page: Page): Promise<void> {
  await stopClockAtFixture(page);
  await page.goto('/dashboard/hall-of-fame');
  // Never `networkidle`: Firestore keeps its sockets open for the life of the page.
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible({ timeout: 45_000 });
}

/**
 * The page WITH its rankings. The first test builds them; a test run alone (`--grep`) finds the
 * seed's empty state and builds them itself, so no test depends on the order for its data.
 */
async function openPage(page: Page): Promise<void> {
  await gotoPage(page);
  if (await page.getByRole('heading', { level: 2, name: 'I record cominciano dal secondo snapshot' }).isVisible()) {
    await page.getByRole('button', { name: 'Aggiorna i record' }).filter({ visible: true }).first().click();
  }
  await expect(page.getByRole('heading', { level: 2, name: 'Il tuo mese migliore è marzo 2024' })).toBeVisible({ timeout: 30_000 });
}

/** The stored document, as the emulator's REST API prints it. */
async function readDocument(): Promise<Record<string, unknown>> {
  const response = await fetch(`${FIRESTORE}/hall-of-fame/${UID}`, { headers: OWNER_HEADERS });
  expect(response.status).toBe(200);
  return ((await response.json()) as { fields: Record<string, unknown> }).fields;
}

/** The stored month note, as the emulator's REST API prints its fields. */
async function readMonthNote(id: string): Promise<Record<string, { stringValue?: string; timestampValue?: string }>> {
  const response = await fetch(`${FIRESTORE}/monthNotes/${UID}/months/${id}`, { headers: OWNER_HEADERS });
  expect(response.status).toBe(200);
  return ((await response.json()) as { fields: Record<string, { stringValue?: string; timestampValue?: string }> }).fields;
}

test.describe('Hall of Fame', () => {
  /**
   * THE DATA PATH. The seed leaves the account without rankings, so the page opens on the
   * empty verdict; the user's own button then runs the real route, and the page re-reads what
   * it wrote. Serial by construction: every later test reads this document.
   */
  test('builds the rankings through the real route, from the empty state', async ({ page }) => {
    await gotoPage(page);
    await expect(page.getByRole('heading', { level: 2, name: 'I record cominciano dal secondo snapshot' })).toBeVisible();

    const recalculated = page.waitForResponse((r) => r.url().includes('/api/hall-of-fame/recalculate'));
    await page.getByRole('button', { name: 'Aggiorna i record' }).filter({ visible: true }).first().click();
    expect((await recalculated).status()).toBe(200);

    await expect(page.getByRole('heading', { level: 2, name: 'Il tuo mese migliore è marzo 2024' })).toBeVisible({ timeout: 20_000 });
    // The header dates the rankings from their own stamp, not from `updatedAt`.
    await expect(page.locator('main')).toContainText(/record aggiornati il \d{2}\/\d{2}\/\d{4}/);

    const fields = await readDocument();
    expect(fields).toHaveProperty('rankingsUpdatedAt');
    const stats = (fields.stats as { mapValue: { fields: Record<string, unknown> } }).mapValue.fields;
    expect(stats).toHaveProperty('sinceWorstMonth');
  });

  /**
   * THE LAYOUT DEFECT THE CRITIQUE MEASURED: «2026 · ORA» was cut to «20…» inside a fixed 58px
   * column, at every width — the only row about the year the reader is living in, and the only
   * one unreadable. A cut year reads as no year.
   */
  test('never cuts the running year, and declares a partial first year', async ({ page }) => {
    await openPage(page);
    const anni = page.getByRole('region', { name: 'Gli anni con la crescita di patrimonio più alta' });
    const running = anni.getByRole('listitem').filter({ hasText: '2026' });
    await expect(running).toContainText('ora');

    const label = running.getByText('2026', { exact: true });
    const fits = await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().width > 20);
    expect(fits, 'the year label must be fully drawn, never truncated').toBe(true);

    // The first year holds two months: ranked beside whole years, and it says so.
    await expect(anni.getByRole('listitem').filter({ hasText: '2022' })).toContainText('2 mesi');
  });

  /**
   * THE HONESTY DEFECTS, through the whole path: the article follows the figure as printed
   * (Firestore → stats.averageMonthlyIncome → «l'88,5%»), and the verdict's figure is not printed
   * again by the tile under it.
   */
  test('reads the grammar from the figure and does not repeat the verdict', async ({ page }) => {
    await openPage(page);

    const entrate = page.getByRole('region', { name: 'I mesi con le entrate più alte' });
    await expect(entrate).toContainText("l'88,5% sopra la tua media mensile");

    const record = page.getByRole('region', { name: 'Record del patrimonio' });
    const text = await record.innerText();
    // Once: the podium's first row. The reading above it speaks of the podium's sum instead.
    expect(text.match(/18\.400/g)?.length ?? 0).toBe(1);
    await expect(record).toContainText('I tre mesi migliori valgono insieme');
    // The footer closes on the recovery, never on the red figure alone.
    await expect(record).toContainText(/da allora \d+ mesi su \d+ in crescita/);

    // The chart's axis dates the bars: the year under the first bar of each year.
    for (const year of ['2024', '2025', '2026']) {
      await expect(record.getByText(year, { exact: true })).toBeVisible();
    }
  });

  /**
   * THE FORM FROM A ROW. A record without a note is a figure without a cause; opened from the
   * row, the form arrives with the period and the ranking written, and the note lands in the
   * stored document — asserted on Firestore, not on the pixels.
   */
  test('a row opens the note form already filled, and the note reaches the document', async ({ page }) => {
    await openPage(page);
    const record = page.getByRole('region', { name: 'Record del patrimonio' });
    const firstRow = record.getByRole('listitem').filter({ hasText: 'mar 2024' });
    await firstRow.hover();
    await firstRow.getByRole('button', { name: 'Aggiungi una nota a marzo 2024' }).click();

    const dialog = page.getByRole('dialog', { name: 'Aggiungi una nota' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('La nota comparirà su una classifica di questo periodo.');
    await expect(dialog.getByRole('combobox').first()).toContainText('2024');
    await expect(dialog.getByRole('combobox').nth(1)).toContainText('Marzo');
    await expect(dialog.getByRole('checkbox', { name: 'Crescita del patrimonio' }).first()).toBeChecked();

    await dialog.getByRole('textbox', { name: 'Nota' }).fill('Vendita del fenicottero di famiglia.');
    await dialog.getByRole('button', { name: 'Salva', exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect(firstRow.getByRole('button', { name: 'Leggi la nota di marzo 2024' })).toBeAttached();

    const fields = await readDocument();
    const notes = (fields.notes as { arrayValue: { values?: Array<{ mapValue: { fields: Record<string, { stringValue?: string; integerValue?: string; arrayValue?: { values: Array<{ stringValue: string }> } }> } }> } })
      .arrayValue.values ?? [];
    const saved = notes.find((note) => note.mapValue.fields.text.stringValue?.includes('fenicottero'));
    expect(saved).toBeDefined();
    expect(saved!.mapValue.fields.year.integerValue).toBe('2024');
    expect(saved!.mapValue.fields.month.integerValue).toBe('3');
    expect(saved!.mapValue.fields.sections.arrayValue?.values.map((v) => v.stringValue)).toEqual(['bestMonthsByNetWorthGrowth']);
  });

  /** A controlled modal with no Radix Trigger used to drop the focus on `body` when it closed. */
  test('gives the focus back to the opener when a note window closes', async ({ page }) => {
    await openPage(page);
    const opener = page.getByRole('button', { name: 'Aggiungi una nota', exact: true }).filter({ visible: true }).first();
    await opener.click();
    await expect(page.getByRole('dialog', { name: 'Aggiungi una nota' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(opener).toBeFocused();
  });

  /** A note on a period no chosen ranking holds is kept — and said, never silently accepted. */
  test('says when the period chosen sits in none of the chosen rankings', async ({ page }) => {
    await openPage(page);
    await page.getByRole('button', { name: 'Aggiungi una nota', exact: true }).filter({ visible: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Aggiungi una nota' });

    // marzo 2024 is the best month: it sits in no decline ranking.
    await dialog.getByRole('combobox').first().click();
    await page.getByRole('option', { name: '2024' }).click();
    await dialog.getByRole('checkbox', { name: 'Calo del patrimonio' }).first().check();
    await dialog.getByRole('combobox').nth(1).click();
    await page.getByRole('option', { name: 'Marzo' }).click();

    await expect(dialog).toContainText('Questo periodo non è in nessuna delle classifiche scelte');
    await page.keyboard.press('Escape');
  });

  /** The twin of the phone's test: under the mouse the ring's column is held by a slot of its own width on the other rows. */
  test('keeps the figures of a ranking in one column beside a marker, under the mouse', async ({ page }) => {
    await openPage(page);
    const record = page.getByRole('region', { name: 'Record del patrimonio' });
    await expect(record.locator('[data-month-note-marker="2024-11"]')).toBeAttached();
    const rights = await record.getByRole('listitem').evaluateAll((rows) =>
      rows.map((row) => Math.round(row.querySelector('span.font-mono.text-right')!.getBoundingClientRect().right)),
    );
    expect(rights.length).toBeGreaterThan(1);
    expect(new Set(rights).size).toBe(1);
  });

  /**
   * The phone composition leaves 1440 alone (since 2026-10-10): no row trigger in the
   * grid (the «Dettaglio» has its own `aria-expanded`), the strip and «Il resto della pagina» not
   * shown, no «Il perché», and the verdict's two sentences in ONE `<p>` — `useMobileSections` hands
   * the page no `restCollapse` at 1440, so `PageVerdict` prints the paragraph of today; only the
   * punctuation changed («; il 2026» → «. Il 2026»: the phone's cut needs a full stop, at 1440 too —
   * 2026-09-27). This page passes no `scope`: its visibility at 1440 is asserted by Divisione, the
   * first page that does (since 2026-10-12, `cashflow.split.spec.ts`). Seen red on 2026-10-10 with
   * `useCompactLayout` answering `true` at every width (four triggers in the grid, the strip visible,
   * the sentence split in a `div`).
   */
  test('is the page of every width at 1440: no rows, no strip, one paragraph', async ({ page }) => {
    await openPage(page);
    await expect(page.locator('main [id$="-trigger"]')).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Le cifre del verdetto' })).toBeHidden();
    await expect(page.getByRole('heading', { level: 2, name: 'Il resto della pagina' })).toBeHidden();
    await expect(page.getByRole('button', { name: /^Il perché/ })).toHaveCount(0);

    const verdict = page.getByRole('region', { name: 'Verdetto sui record' });
    await expect(verdict).toContainText(/in un mese\. Il 2026 è finora/);
    await expect(verdict.locator('#perche-panel')).toHaveCount(0);
    // One block: the sentence is a `p`, the first sentence and the rest its text, not two blocks.
    const paragraphs = verdict.locator('p');
    await expect(paragraphs).toHaveCount(1);
    await expect(paragraphs).toContainText(/in un mese\. Il 2026 è finora/);
  });

  /** The Dettaglio's grammar and vocabulary, on the ranking that used to read «dal migliore» over costs. */
  test('orders the full ranking of costs in its own terms', async ({ page }) => {
    await openPage(page);
    await page.getByRole('button', { name: /^Dettaglio/ }).click();
    const tile = page.getByRole('region', { name: 'Classifica completa' });
    await tile.getByRole('radio', { name: 'Annuale' }).click();
    await tile.getByRole('radio', { name: 'Spese' }).click();
    await expect(tile).toContainText('I 5 anni con le spese più alte, dal più alto.');
    // The two pills pick a value the tile reads: a radiogroup, not a tablist promising a panel.
    await expect(tile.getByRole('radiogroup', { name: 'Categoria della classifica' })).toBeVisible();
  });
});

/**
 * THE APP'S NOTE ON A MONTH THAT JOLTED (doc/guide/nota-ai.md), seeded by `seedHallOfFameE2E.mts`. The second test
 * rewrites and removes novembre 2024; the document is put back as it was read.
 */
test.describe('Hall of Fame — the month note', () => {
  const NAME = "Nota dell'AI su novembre 2024";
  let noteRef: FirebaseFirestore.DocumentReference;
  let seeded: DocumentData;

  test.beforeAll(async () => {
    const app = getApps()[0] ?? initializeApp({ projectId: PROJECT_ID });
    noteRef = getFirestore(app).doc(`monthNotes/${UID}/months/2024-11`);
    seeded = (await noteRef.get()).data()!;
  });
  test.afterAll(async () => {
    await noteRef.set(seeded);
  });

  test('reads the note from the ring of its row, and lists both months in the Note tile', async ({ page }) => {
    await openPage(page);
    const row = page.getByRole('region', { name: 'Record del patrimonio' }).getByRole('listitem').filter({ hasText: 'nov 2024' });
    await row.hover();
    await row.getByRole('button', { name: NAME }).click();

    const dialog = page.getByRole('dialog', { name: 'Nota del mese' });
    await expect(dialog).toContainText('Hall of Fame · Novembre 2024');
    await expect(dialog).toContainText("Scritta dall'AI");
    await expect(dialog).toContainText('Novembre 2024: i mercati hanno aggiunto 11.000 € agli investimenti (+8,0%).');
    await expect(dialog).toContainText('I mercati hanno spinto il mese più del risparmio, che è rimasto nella norma.');
    await expect(dialog).toContainText('È il mese in cui le borse sono salite dopo le elezioni americane.');
    await expect(dialog.getByRole('link', { name: /Fonte: cnbc\.com/ })).toBeVisible();
    await page.keyboard.press('Escape');

    const notes = page.getByRole('region', { name: 'Note sui record' });
    await expect(notes.getByRole('heading', { name: 'Mesi movimentati · 2' })).toBeVisible();
    await expect(notes.getByRole('button', { name: /^Nota dell'app su maggio 2023: / })).toBeVisible();
  });

  test('rewrites it, removes it and takes the removal back', async ({ page }) => {
    await openPage(page);
    const record = page.getByRole('region', { name: 'Record del patrimonio' });
    const row = record.getByRole('listitem').filter({ hasText: 'nov 2024' });
    const marker = row.getByRole('button', { name: NAME });
    const dialog = page.getByRole('dialog', { name: /nota/i });
    const openFromRow = async () => {
      await row.hover();
      await marker.click();
      await expect(dialog).toBeVisible();
    };

    await openFromRow();
    await dialog.getByRole('button', { name: 'Modifica' }).click();
    await dialog.getByRole('textbox', { name: 'Testo della nota' }).fill('Il mese del fenicottero.');
    await dialog.getByRole('button', { name: 'Salva', exact: true }).click();
    await expect(dialog).toContainText("Scritta dall'AI, testo cambiato");
    expect((await readMonthNote('2024-11')).editedText?.stringValue).toBe('Il mese del fenicottero.');
    await dialog.getByRole('button', { name: 'Chiudi' }).last().click();
    await expect(dialog).toBeHidden();
    await expect(marker).toBeFocused();
    await expect(marker).not.toHaveClass(/--ai-accent/);

    await openFromRow();
    await dialog.getByRole('button', { name: 'Rimuovi' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Nota rimossa')).toBeVisible();
    await expect(marker).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Mesi movimentati · 1' })).toBeVisible();
    await expect(page.locator('[data-hof-note-cell]')).toBeFocused();

    await page.getByRole('button', { name: 'Annulla' }).click();
    await expect(marker).toBeAttached();
    await expect(page.getByRole('heading', { name: 'Mesi movimentati · 2' })).toBeVisible();
    await expect.poll(async () => 'removedAt' in (await readMonthNote('2024-11'))).toBe(false);
  });
});

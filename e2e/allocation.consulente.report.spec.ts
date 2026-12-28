/**
 * Allocazione › Consulente, the REPORT read as a BOOK at 1440px (2026-11-08): one page per section
 * and tile, turned from the footer and jumped to from the rail's labels; each page an address
 * (`?pagina=`, `replaceState`); the accent on the pages the model wrote and never on «Il colloquio»,
 * «Chiedi una modifica», «Applica»; the first page cascades once per JS session and the proposal
 * page counts up on its first mount; «Chiedi una modifica» asks its round and keeps its draft across
 * a turn; a failed run is a book too; a run still going shows its stage rows; a printer gets every
 * page; reduced motion plays nothing.
 *
 * Each test plants its own document (`e2e/consulenteReport.ts`); `afterAll` puts back what the
 * account held. The run route is ALWAYS faked (`installFakeRun`): no model is called. The operating
 * plan (2026-11-19): the row on «Applica» asks it, a failure says its sentence and leaves the report,
 * a success adds the page «Il piano operativo»; a revision rewrites it. The supervisor (2026-12-08): its
 * page with the points and the button that carries one into «Chiedi una modifica»; a reading asked from
 * the page, with its one correction, its second reading and the plan rewritten; the judgement lapsed after
 * the user's revision; a path cut on a stage, resumed from it.
 */

import { test, expect, type Page } from '@playwright/test';
import { REVISION_ROUND, installFakeRun, type FakeRunRecorder } from './consulenteInterview';
import { FAKE_PLAN_ERROR, PRINTABLE_TITLES, SUPERVISOR_OUTCOME_NOTE, SUPERVISOR_SERIOUS, SUPERVISOR_SUMMARY, bookCard, expectPage, openReport, plant, rememberHeld, restoreHeld } from './consulenteReport';
import { atRest } from './atRest';

declare global {
  interface Window {
    __report?: { minOpacity: number; pcts: string[]; transforms: string[] };
  }
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(rememberHeld);
test.afterAll(restoreHeld);

/** Frame by frame: the lowest opacity of the page's blocks, the proposal's first figure as it changes, the scene's transform. */
async function installProbe(page: Page) {
  await page.addInitScript(() => {
    window.__report = { minOpacity: 1, pcts: [], transforms: [] };
    const tick = () => {
      const probe = window.__report!;
      const scene = document.querySelector<HTMLElement>('[data-scene]');
      if (scene) {
        probe.transforms.push(getComputedStyle(scene).transform);
        for (const block of Array.from(scene.querySelectorAll(':scope > div > *'))) {
          const opacity = Number.parseFloat(getComputedStyle(block).opacity);
          if (opacity < probe.minOpacity) probe.minOpacity = opacity;
        }
        const text = scene.querySelector('[data-proposed-pct]')?.textContent ?? null;
        if (text !== null && probe.pcts[probe.pcts.length - 1] !== text) probe.pcts.push(text);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

const readProbe = (page: Page) => page.evaluate(() => window.__report!);
const resetProbe = (page: Page) =>
  page.evaluate(() => {
    window.__report = { minOpacity: 1, pcts: [], transforms: [] };
  });

const forward = (page: Page) => bookCard(page).getByRole('button', { name: 'Avanti' }).click();
const back = (page: Page) => bookCard(page).getByRole('button', { name: 'Indietro' }).click();
const rail = (page: Page) => page.getByRole('list', { name: 'Le pagine' });

let recorder: FakeRunRecorder;

test.beforeEach(async ({ page }) => {
  await installProbe(page);
  recorder = await installFakeRun(page, { delayRoundMs: () => 1_000 });
});

test('the cover cascades once, does not slide, and the proposal page counts up on its first mount only', async ({ page }) => {
  await plant('ready');
  await openReport(page);
  await expectPage(page, 'Pagina 1 di 11 · In una frase', 'copertina');
  await expect(page.locator('[data-generated]')).toHaveCount(1);
  await atRest(page);
  const opened = await readProbe(page);
  expect(opened.minOpacity).toBeLessThan(0.5);
  expect(opened.transforms.every((transform) => transform === 'none')).toBe(true);
  const settled = await page.evaluate(() => Array.from(document.querySelectorAll('[data-scene] > div > *')).every((block) => getComputedStyle(block).opacity === '1'));
  expect(settled).toBe(true);

  await resetProbe(page);
  await forward(page);
  await expectPage(page, "Pagina 2 di 11 · L'allocazione proposta", 'allocazione');
  await expect(bookCard(page).locator('[data-proposed-pct]').first()).toHaveText('70,0%');
  await atRest(page);
  const counted = await readProbe(page);
  expect(counted.pcts.length).toBeGreaterThan(1);
  expect(counted.pcts[counted.pcts.length - 1]).toBe('70,0%');

  await forward(page);
  await expectPage(page, 'Pagina 3 di 11 · Gli strumenti', 'strumenti');
  await resetProbe(page);
  await back(page);
  await expectPage(page, "Pagina 2 di 11 · L'allocazione proposta", 'allocazione');
  await atRest(page);
  const again = await readProbe(page);
  expect(again.pcts).toEqual(['70,0%']);
  expect(again.minOpacity).toBe(1);

  // Back to the Allocazione and in again, the same JS session: no cascade, no count.
  await page.getByRole('link', { name: "Torna all'Allocazione" }).click();
  await expect(page.getByRole('region', { name: "Verdetto sull'allocazione" })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('link', { name: 'Consulente' }).filter({ visible: true }).first().click();
  await expectPage(page, /^Pagina 1 di 11/, 'copertina');
  await resetProbe(page);
  await forward(page);
  await expectPage(page, /^Pagina 2 di 11/, 'allocazione');
  await atRest(page);
  const returned = await readProbe(page);
  expect(returned.pcts).toEqual(['70,0%']);
  expect(returned.minOpacity).toBe(1);
});

test('a session opened on «Gli strumenti» still counts up when it turns back to the proposal', async ({ page }) => {
  await plant('ready');
  await openReport(page, '?pagina=strumenti');
  await expectPage(page, 'Pagina 3 di 11 · Gli strumenti', 'strumenti');
  await resetProbe(page);
  await back(page);
  await expectPage(page, /^Pagina 2 di 11/, 'allocazione');
  await atRest(page);
  const probe = await readProbe(page);
  expect(probe.pcts.length).toBeGreaterThan(1);
  expect(probe.pcts[probe.pcts.length - 1]).toBe('70,0%');
});

test('the rail is the index: its label turns the page, one Tab stop between the header and the card', async ({ page }) => {
  await plant('ready');
  await openReport(page);
  await expectPage(page, /^Pagina 1 di 11/, 'copertina');
  await rail(page).getByRole('button', { name: 'Gli strumenti' }).click();
  await expectPage(page, 'Pagina 3 di 11 · Gli strumenti', 'strumenti');
  await expect(bookCard(page)).toContainText('ETF fenicottero breve · duration 1,9 anni · Borsa Italiana');
  await expect(bookCard(page)).toContainText("L'ETF ornitorinco copre le azioni.");

  // From the header's last control: one Tab lands on the rail's current page, the next one in the card.
  await page.getByRole('link', { name: "Torna all'Allocazione" }).focus();
  await page.keyboard.press('Tab');
  await expect(rail(page).getByRole('button', { name: 'Gli strumenti' })).toBeFocused();
  await page.keyboard.press('Tab');
  const inCard = await page.evaluate(() => Boolean(document.activeElement?.closest('section[aria-label^="Pagina "]')));
  expect(inCard).toBe(true);
});

// The defect phase E found on 2026-11-11: the grid stretched a short page's card to the ten-row
// rail, its footer left mid-card. `desktop:items-start` on the book's grid fixed it; this pins it
// (pinned 2026-11-12). «Cosa fare adesso» is the fixture's shortest page at 1440 (223px against the
// 338px rail); «Gli obiettivi» is as tall as the rail and proves nothing. The fixture holds no
// operating plan, so the book keeps its eleven pages and «Cosa fare adesso» stays the shortest
// (2026-11-19: the page «Il piano operativo» exists only with a plan).
test('a short page hugs its text: the card ends at its footer, shorter than the rail', async ({ page }) => {
  await plant('ready');
  await openReport(page, '?pagina=passi');
  await expectPage(page, 'Pagina 6 di 11 · Cosa fare adesso', 'passi');
  const card = bookCard(page);
  const footer = card.getByRole('button', { name: 'Avanti' });
  const [cardBox, footerBox, railBox] = await Promise.all([card.boundingBox(), footer.boundingBox(), rail(page).boundingBox()]);
  expect(cardBox && footerBox && railBox).toBeTruthy();
  expect(cardBox!.height).toBeLessThan(railBox!.height);
  expect(cardBox!.y + cardBox!.height - (footerBox!.y + footerBox!.height)).toBeLessThan(48);
});

test('a page is an address: replaceState on every turn, the history never grows, «Rifai il percorso» cleans it', async ({ page }) => {
  await plant('ready');
  await openReport(page, '?pagina=strumenti');
  await expectPage(page, /^Pagina 3 di 11/, 'strumenti');
  const length = await page.evaluate(() => history.length);
  await back(page);
  await expectPage(page, /^Pagina 2 di 11/, 'allocazione');
  expect(page.url()).toContain('pagina=allocazione');
  await forward(page);
  await expectPage(page, /^Pagina 3 di 11/, 'strumenti');
  await forward(page);
  await expectPage(page, /^Pagina 4 di 11/, 'obiettivi');
  expect(page.url()).toContain('pagina=obiettivi');
  expect(await page.evaluate(() => history.length)).toBe(length);
  await rail(page).getByRole('button', { name: 'In una frase' }).click();
  await expectPage(page, /^Pagina 1 di 11/, 'copertina');
  expect(page.url()).not.toContain('pagina=');

  await rail(page).getByRole('button', { name: 'Applica' }).click();
  await expectPage(page, 'Pagina 11 di 11 · Applica', 'applica');
  expect(page.url()).toContain('pagina=applica');
  await bookCard(page).getByRole('button', { name: 'Rifai il percorso' }).click();
  await expect(page.getByRole('heading', { name: /Passo 1 di 8/ })).toBeVisible({ timeout: 30_000 });
  expect(page.url()).not.toContain('pagina=');
});

test('the accent follows the author: «Il colloquio», «Chiedi una modifica» and «Applica» are not the model’s', async ({ page }) => {
  await plant('ready');
  await openReport(page, '?pagina=colloquio');
  await expectPage(page, 'Pagina 9 di 11 · Il colloquio', 'colloquio');
  await expect(page.locator('[data-generated]')).toHaveCount(0);
  const card = bookCard(page);
  await expect(card).toContainText('2 tornate');
  await expect(card).toContainText('Tornata 1');
  await expect(card).toContainText("Vedo un reddito concentrato: l'86% delle entrate da una fonte sola.");
  await expect(card).toContainText('Circa metà');
  await expect(card).toContainText('Preferisco non dire');
  await expect(card).toContainText('Sì, resta fuori');

  await forward(page);
  await expectPage(page, 'Pagina 10 di 11 · Chiedi una modifica', 'modifica');
  await expect(page.locator('[data-generated]')).toHaveCount(0);
  await expect(card).toContainText('1 richiesta');
  await expect(card).toContainText('meno cripto');
  const asked = card.locator('[data-revision-interview]');
  await expect(asked).toContainText('Il Consulente ha chiesto');
  await expect(asked).toContainText("Un po' di rendimento atteso");
  await expect(card.getByRole('button', { name: 'Rivedi il report' })).toHaveClass(/var\(--ai-glow\)/);

  await forward(page);
  await expectPage(page, 'Pagina 11 di 11 · Applica', 'applica');
  await expect(page.locator('[data-generated]')).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Avanti' })).toHaveCount(0);
});

test('«Applica» asks the operating plan: a failure keeps the report, a success adds the page', async ({ page }) => {
  await plant('ready');
  await openReport(page, '?pagina=applica');
  await expectPage(page, 'Pagina 11 di 11 · Applica', 'applica');
  const card = bookCard(page);
  const row = card.locator('[data-plan-row]');
  await expect(row).toHaveAttribute('data-plan-row', 'absent');
  await expect(row).toContainText("Il piano operativo non c'è ancora.");
  const write = row.getByRole('button', { name: 'Scrivi il piano operativo' });
  await expect(write).toHaveClass(/var\(--ai-glow\)/);

  recorder.planOutcome = 'failed';
  await write.click();
  await expect(row).toHaveAttribute('data-plan-row', 'failed', { timeout: 15_000 });
  await expect(row).toContainText(FAKE_PLAN_ERROR);
  await expectPage(page, 'Pagina 11 di 11 · Applica', 'applica');
  await expect(card.getByRole('button', { name: 'Applica alle impostazioni' })).toBeVisible();

  recorder.planOutcome = 'ready';
  await row.getByRole('button', { name: 'Scrivi il piano operativo' }).click();
  await expect(rail(page).getByRole('button', { name: 'Il piano operativo' })).toBeVisible({ timeout: 15_000 });
  await expect(card.locator('[data-plan-row]')).toHaveCount(0);
  expect(recorder.plan).toHaveLength(2);
  await rail(page).getByRole('button', { name: 'Il piano operativo' }).click();
  await expectPage(page, 'Pagina 7 di 12 · Il piano operativo', 'piano');
  await expect(card).toContainText('Piano finto n. 2.');
  await expect(card.getByRole('list', { name: 'Compra' })).toContainText('ETF fenicottero breve');
});

test('a revision rewrites the operating plan', async ({ page }) => {
  await plant('ready', 'headings', { operatingPlan: 'ready' });
  await openReport(page, '?pagina=piano');
  await expectPage(page, 'Pagina 7 di 12 · Il piano operativo', 'piano');
  const card = bookCard(page);
  await expect(card).toContainText('Il piano piantato.');

  await rail(page).getByRole('button', { name: 'Chiedi una modifica' }).click();
  await expectPage(page, /Chiedi una modifica$/, 'modifica');
  await page.locator('#consulente-revision').fill('niente ornitorinchi');
  await card.getByRole('button', { name: 'Rivedi il report' }).click();
  await card.getByRole('button', { name: 'Salta le domande' }).click();
  await expect(page.locator('#consulente-revision')).toHaveValue('', { timeout: 15_000 });
  await expect.poll(() => recorder.plan.length, { timeout: 15_000 }).toBe(1);

  await rail(page).getByRole('button', { name: 'Il piano operativo' }).click();
  await expectPage(page, /Il piano operativo$/, 'piano');
  await expect(card).toContainText('Piano finto n. 1.');
  await expect(card).not.toContainText('Il piano piantato.');
});

test('a text without headings is one page «Il report» after a plain cover', async ({ page }) => {
  await plant('ready', 'plain');
  await openReport(page);
  await expectPage(page, /^Pagina 1 di 10 · In una frase/, 'copertina');
  await expect(page.locator('[data-generated]')).toHaveCount(0);
  await forward(page);
  await expectPage(page, 'Pagina 2 di 10 · Il report', 'report');
  await expect(page.locator('[data-generated]')).toHaveCount(1);
  await expect(bookCard(page)).toContainText('Il report del Consulente, finto, senza titoli.');
});

test('«Rivedi il report» asks one round first, keeps the draft across a turn, then sends the answered round', async ({ page }) => {
  await plant('ready');
  await openReport(page, '?pagina=modifica');
  await expectPage(page, /^Pagina 10 di 11/, 'modifica');
  const card = bookCard(page);
  const primary = card.getByRole('button', { name: 'Rivedi il report' });
  await expect(primary).toBeDisabled();
  await expect(card.getByRole('button', { name: 'Salta le domande' })).toHaveCount(0);
  await page.locator('#consulente-revision').fill('niente ornitorinchi');
  await primary.click();
  await expect(card.locator('[aria-busy="true"]')).toBeVisible();
  await expect(page.locator('#consulente-revision')).toHaveAttribute('readonly', '');
  expect(recorder.interview).toHaveLength(1);
  expect(recorder.interview[0]).toMatchObject({ stage: 'interview', interview: { rounds: [], skipped: false }, revision: { requests: 'niente ornitorinchi' } });
  await expect(card.locator('[data-revision-round]')).toBeVisible();

  // The draft lives in the book: a turn away and back finds the request and the round.
  await back(page);
  await expectPage(page, /^Pagina 9 di 11/, 'colloquio');
  await forward(page);
  await expectPage(page, /^Pagina 10 di 11/, 'modifica');
  await expect(page.locator('#consulente-revision')).toHaveValue('niente ornitorinchi');
  const round = card.locator('[data-revision-round]');
  await expect(round).toContainText(REVISION_ROUND.note);
  await expect(round.locator('[data-question-card]')).toHaveCount(1);
  await expect(card.getByRole('status').last()).toHaveText('Rispondi a «Cosa accetti di cedere per avere meno cripto?», o scegli «Preferisco non dire».');
  await round.getByRole('radio', { name: 'Niente: solo spostare' }).click();
  await expect(primary).toBeEnabled();
  await primary.click();

  await expect(round).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('#consulente-revision')).toHaveValue('');
  // The revision keeps the reader on the page where the request was made.
  await expectPage(page, /Chiedi una modifica$/);
  expect(recorder.revise).toHaveLength(1);
  expect(recorder.revise[0].request).toBe('niente ornitorinchi');
  expect(recorder.revise[0].interview?.rounds).toHaveLength(1);
  expect((recorder.revise[0].interview?.rounds[0] as { answers: unknown[] }).answers).toEqual([{ questionId: 'cedere', value: 'niente' }]);
  expect(recorder.diagnosis).toHaveLength(0);
});

test('«Salta le domande» while the round is still asked sends the revision with no round, skipped', async ({ page }) => {
  await plant('ready');
  await openReport(page, '?pagina=modifica');
  await expectPage(page, /^Pagina 10 di 11/, 'modifica');
  const card = bookCard(page);
  await page.locator('#consulente-revision').fill('niente ornitorinchi');
  await card.getByRole('button', { name: 'Rivedi il report' }).click();
  await expect(card.locator('[aria-busy="true"]')).toBeVisible();
  const skip = card.getByRole('button', { name: 'Salta le domande' });
  await expect(skip).not.toHaveClass(/ai-glow/);
  await skip.click();
  await expect(page.locator('#consulente-revision')).toHaveValue('', { timeout: 15_000 });
  expect(recorder.revise).toHaveLength(1);
  expect(recorder.revise[0]).toMatchObject({ stage: 'revise', request: 'niente ornitorinchi', interview: { rounds: [], skipped: true } });
  // The round asked for was held 1 s: once the fake has delivered it to the request «Salta le
  // domande» left behind, and the page is at rest, a round that landed would be on the card.
  await expect.poll(() => recorder.roundsSettled, { timeout: 15_000 }).toBe(1);
  await atRest(page);
  await expect(card.locator('[data-revision-round]')).toHaveCount(0);
  expect(recorder.revise).toHaveLength(1);
});

test('a failed run is a book over its strategy: the negative verdict on the cover, «Rifai il percorso» alone at the end', async ({ page }) => {
  await plant('failed');
  await openReport(page);
  await expectPage(page, /^Pagina 1 di \d+ · La situazione/, 'copertina');
  await expect(bookCard(page).getByRole('heading', { level: 2 })).toContainText('Il percorso non si è concluso');
  await expect(page.locator('[data-generated]')).toHaveCount(1);
  await rail(page).getByRole('button', { name: 'Applica' }).click();
  await expectPage(page, /· Applica$/, 'applica');
  await expect(bookCard(page).getByRole('checkbox')).toHaveCount(0);
  await expect(bookCard(page).getByRole('button', { name: 'Applica alle impostazioni' })).toHaveCount(0);
  await expect(bookCard(page).getByRole('button', { name: 'Rifai il percorso' })).toBeVisible();
  await expect(rail(page).getByRole('button', { name: 'Chiedi una modifica' })).toHaveCount(0);
});

test('a run still going shows its stage rows with the typical duration and no clock', async ({ page }) => {
  await plant('running');
  await openReport(page);
  const stages = page.getByRole('region', { name: 'Le fasi' });
  await expect(stages).toHaveAttribute('data-generated', '');
  const active = stages.locator('li[data-state="active"]');
  await expect(active).toHaveCount(1);
  await expect(active).toContainText('Cerco gli strumenti');
  await expect(active).toContainText('di solito ~1 min');
  await expect(active).not.toContainText(/\d+:\d\d/);
  await expect(bookCard(page)).toHaveCount(0);
});

test('a printer gets every page but the two that act; the shell opens for it on this page only', async ({ page }) => {
  await plant('ready');
  await openReport(page);
  await expectPage(page, /^Pagina 1 di 11/, 'copertina');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('link', { name: "Torna all'Allocazione" }).filter({ visible: true })).toHaveCount(0);
  const sheet = page.locator('[data-book-print]');
  await expect(sheet).toBeVisible();
  // The pages' titles (`section > div > h2`), not the verdict's own heading (`section > h2`).
  expect(await sheet.locator(':scope > section > div > h2').allTextContents()).toEqual(PRINTABLE_TITLES);
  await expect(sheet).not.toContainText('Chiedi una modifica');
  await expect(page.locator('[data-consulente-report]')).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('page-main')!).overflowY)).toBe('visible');
  await expect(page.locator('[role="navigation"][aria-label="Navigazione principale"]')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await expect(sheet).toBeHidden();

  await page.goto('/dashboard/allocation', { waitUntil: 'load' });
  await expect(page.getByRole('region', { name: "Verdetto sull'allocazione" })).toBeVisible({ timeout: 60_000 });
  await page.emulateMedia({ media: 'print' });
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('page-main')!).overflowY)).toBe('auto');
  await page.emulateMedia({ media: 'screen' });
});

// ─── The supervisor (2026-12-08) ──────────────────────────────────────────────

test('«Il supervisore»: the points by weight, and a point carried into «Chiedi una modifica»', async ({ page }) => {
  await plant('ready', 'headings', { supervisor: 'serious' });
  await openReport(page, '?pagina=supervisore');
  await expectPage(page, 'Pagina 8 di 11 · Il supervisore', 'supervisore');
  const card = bookCard(page);
  // The page's body is a model's: it wears the accent.
  await expect(page.locator('[data-generated]')).toHaveCount(1);
  await expect(card).toContainText(SUPERVISOR_SUMMARY);
  const points = card.getByRole('list', { name: 'I punti del supervisore' }).getByRole('listitem');
  await expect(points).toHaveCount(2);
  await expect(points.nth(0)).toHaveAttribute('data-severity', 'grave');
  await expect(points.nth(0)).toContainText('Grave');
  await expect(points.nth(0)).toContainText(`Perché pesa: ${SUPERVISOR_SERIOUS.why}`);
  await expect(points.nth(0)).toContainText(`Da verificare: ${SUPERVISOR_SERIOUS.verify}`);
  await expect(points.nth(1)).toHaveAttribute('data-severity', 'lieve');
  // A reading that stands asks nothing more: the page has no button of its own.
  await expect(card.getByRole('button', { name: /Fai rileggere/ })).toHaveCount(0);

  await points.nth(0).getByRole('button', { name: 'Chiedi questa modifica' }).click();
  await expectPage(page, 'Pagina 10 di 11 · Chiedi una modifica', 'modifica');
  await expect(page.locator('#consulente-revision')).toHaveValue(`Il supervisore segnala: ${SUPERVISOR_SERIOUS.what} Da verificare: ${SUPERVISOR_SERIOUS.verify}`);
  await expect(card.getByRole('button', { name: 'Rivedi il report' })).toBeEnabled();
});

// A reload leaves this page's own chain idle while the correction — here its first half — still runs on the server: the report under
// «Applica» and «Rivedi il report» is about to be replaced, so both wait (the server refuses the revision too).
test('a correction going in another request: the page says so, and «Applica» and the revision wait', async ({ page }) => {
  await plant('ready', 'headings', { supervisor: 'serious', correcting: true, revisions: 'none' });
  await openReport(page, '?pagina=supervisore');
  const card = bookCard(page);
  await expect(card.locator('[data-supervisor="running"]')).toContainText('Il Consulente sta verificando i punti segnalati sui dati.');
  await expect(card.locator('[data-supervisor="running"]')).toContainText("Avviato da un'altra scheda o prima di un ricaricamento");
  await expect(card.getByRole('button', { name: /Fai rileggere|Fai correggere/ })).toHaveCount(0);

  await rail(page).getByRole('button', { name: 'Chiedi una modifica' }).click();
  await page.locator('#consulente-revision').fill('Meno pinguini.');
  await expect(card.getByRole('button', { name: 'Rivedi il report' })).toBeDisabled();

  await rail(page).getByRole('button', { name: 'Applica' }).click();
  await expect(card.getByRole('button', { name: 'Applica alle impostazioni' })).toBeDisabled();
});

// Red with the page reading a chain as over between two steps: it stopped rereading and gave «Applica» back.
test('between the two halves asked by another tab: «Applica» waits, and comes back by itself when nobody goes on', async ({ page }) => {
  test.setTimeout(90_000);
  await plant('ready', 'headings', { supervisor: 'light', betweenHalves: true, revisions: 'none' });
  await openReport(page, '?pagina=supervisore');
  const card = bookCard(page);
  await expect(card.locator('[data-supervisor="running"]')).toContainText('Il supervisore sta rileggendo gli obiettivi e le scelte del report.');
  await rail(page).getByRole('button', { name: 'Applica' }).click();
  const apply = card.getByRole('button', { name: 'Applica alle impostazioni' });
  await expect(apply).toBeDisabled();
  // The 20 s of the handover, on the page's clock of 15 s.
  await expect(apply).toBeEnabled({ timeout: 45_000 });
  await rail(page).getByRole('button', { name: 'Il supervisore' }).click();
  await expect(card.getByRole('button', { name: 'Completa la rilettura' })).toBeEnabled();
});

test('a reading asked from the page: a serious point is corrected once, reread, and the plan rewritten', async ({ page }) => {
  // Its own fake: the reading finds the serious point. The path was never revised: the reading may correct.
  await page.unroute('**/api/allocation-advice/run');
  const tail = await installFakeRun(page, { supervisor: 'serious' });
  await plant('ready', 'headings', { revisions: 'none', operatingPlan: 'ready' });
  await openReport(page, '?pagina=supervisore');
  await expectPage(page, /· Il supervisore$/, 'supervisore');
  const card = bookCard(page);
  await expect(card.locator('[data-supervisor]')).toHaveAttribute('data-supervisor', 'absent');
  await expect(card).toContainText('Se trova un punto medio o grave lo fa correggere');
  const launch = card.getByRole('button', { name: 'Fai rileggere il report' });
  await expect(launch).toHaveClass(/var\(--ai-glow\)/);
  await launch.click();

  // The chain decides each request from the document: the reading's two halves, the two of its correction, the second reading, the plan.
  await expect.poll(() => tail.stages, { timeout: 30_000 }).toEqual(['supervisor', 'supervisor2', 'remedies', 'correction', 'recheck', 'plan']);
  await expect(card.locator('[data-supervisor]')).toHaveAttribute('data-supervisor', 'ready', { timeout: 15_000 });
  const fixed = card.locator('[data-finding="P1"]');
  await expect(fixed.locator('[data-finding-outcome]')).toHaveText(`Corretto: ${SUPERVISOR_OUTCOME_NOTE}`);
  await expect(fixed.getByRole('button')).toHaveCount(0);
  await expect(card).toContainText('Il supervisore ha fatto correggere 1 punto');
  // The Consulente's answer to the points is read on this page, not on the cover.
  await expect(card).toContainText('P1: le due rate dei pinguini ora sono sommate.');
  // One correction per path: nothing more to ask.
  await expect(card.getByRole('button', { name: /Fai rileggere|Fai correggere/ })).toHaveCount(0);

  // The report says who asked: on the cover, and among the requests — where it is not one of the user's.
  await rail(page).getByRole('button', { name: 'In una frase' }).click();
  await expectPage(page, /· In una frase$/, 'copertina');
  await expect(card).toContainText('Il supervisore ha chiesto una correzione: questo è il report corretto.');
  await expect(card).not.toContainText('P1: le due rate dei pinguini');
  await rail(page).getByRole('button', { name: 'Chiedi una modifica' }).click();
  await expectPage(page, /Chiedi una modifica$/, 'modifica');
  await expect(card).toContainText('0 richieste');
  await expect(card.getByRole('list', { name: 'Le richieste fatte' })).toContainText('Correzione chiesta dal supervisore');
  // The plan was written again on the corrected report.
  await rail(page).getByRole('button', { name: 'Il piano operativo' }).click();
  await expectPage(page, /Il piano operativo$/, 'piano');
  await expect(card).toContainText('Piano finto n. 1.');
});

test('after the user’s revision the judgement lapsed: the page says so, and a new reading only flags', async ({ page }) => {
  await page.unroute('**/api/allocation-advice/run');
  const tail = await installFakeRun(page, { supervisor: 'serious' });
  // The fixture's path carries the user's «meno cripto».
  await plant('ready', 'headings', { operatingPlan: 'ready' });
  await openReport(page, '?pagina=supervisore');
  const card = bookCard(page);
  await expect(card.locator('[data-supervisor]')).toHaveAttribute('data-supervisor', 'lapsed');
  await expect(card).toContainText('Dopo una tua modifica segnala soltanto');
  await card.getByRole('button', { name: 'Fai rileggere il report' }).click();
  await expect(card.locator('[data-finding="P1"]')).toBeVisible({ timeout: 15_000 });
  await expect(card.locator('[data-finding="P2"]')).toBeVisible({ timeout: 15_000 });
  await atRest(page);
  // Both halves were read, the serious point is on the page, and no correction was asked.
  expect(tail.stages).toEqual(['supervisor', 'supervisor2']);
  await expect(card.locator('[data-finding="P1"]').getByRole('button', { name: 'Chiedi questa modifica' })).toBeVisible();
});

test('a path cut on a stage says so — no row left turning — and «Riprendi da qui» asks it again from that stage', async ({ page }) => {
  // The stage was last heard of ten minutes ago: no request lasts that long.
  await plant('running', 'headings', { silentMs: 10 * 60 * 1000 });
  await openReport(page);
  const view = page.locator('[data-run-view]');
  await expect(view).toHaveAttribute('data-run-view', 'cut');
  await expect(view).toContainText('Il percorso si è fermato.');
  await expect(view).toContainText('La fase «Cerco gli strumenti, prima metà» non è arrivata in fondo.');
  const stages = page.getByRole('region', { name: 'Le fasi' });
  await expect(stages.locator('li[data-state="active"]')).toHaveCount(0);
  await expect(stages.locator('li[data-state="failed"]')).toHaveCount(1);
  await expect(stages.locator('li[data-state="failed"]')).toContainText('Cerco gli strumenti, prima metà');
  await expect(view.getByRole('button', { name: 'Ricomincia il percorso' })).toBeVisible();

  await view.getByRole('button', { name: 'Riprendi da qui' }).click();
  // The diagnosis and the strategy the document holds are not asked again.
  await expect.poll(() => recorder.stages, { timeout: 15_000 }).toEqual(['instruments', 'instruments2', 'review']);
  expect(recorder.diagnosis).toHaveLength(0);
});

test('a path stopped between two stages says which one landed, and «Riprendi da qui» asks the next', async ({ page }) => {
  // The text of the proposal was written a minute ago and nothing asked the search: the page was closed.
  await plant('running', 'headings', { silentMs: 60 * 1000, running: 'landed' });
  await openReport(page);
  const view = page.locator('[data-run-view]');
  await expect(view).toHaveAttribute('data-run-view', 'between');
  await expect(view).toContainText('La fase «Scrivo la proposta» è arrivata in fondo, ma quella dopo non è partita');
  const stages = page.getByRole('region', { name: 'Le fasi' });
  // Nothing turns and nothing failed: the rows before the search are done, the search waits.
  await expect(stages.locator('li[data-state="active"]')).toHaveCount(0);
  await expect(stages.locator('li[data-state="failed"]')).toHaveCount(0);

  await view.getByRole('button', { name: 'Riprendi da qui' }).click();
  await expect.poll(() => recorder.stages, { timeout: 15_000 }).toEqual(['instruments', 'instruments2', 'review']);
  expect(recorder.diagnosis).toHaveLength(0);
});

test('a revision the platform cut leaves the report it was asked on, with «Applica» on it', async ({ page }) => {
  // `running` on a finished report, silent for ten minutes: the revision never wrote, the old report is still the answer.
  await plant('running', 'headings', { silentMs: 10 * 60 * 1000, running: 'revision' });
  await openReport(page, '?pagina=applica');
  await expect(page.locator('[data-run-view]')).toHaveCount(0);
  await expectPage(page, /· Applica$/, 'applica');
  await expect(bookCard(page).getByRole('button', { name: 'Applica alle impostazioni' })).toBeEnabled();
});

test('a path that failed before its report offers to resume it on «Applica»', async ({ page }) => {
  await plant('failed');
  await openReport(page, '?pagina=applica');
  await expectPage(page, /· Applica$/, 'applica');
  await bookCard(page).getByRole('button', { name: 'Riprendi dalla fase non riuscita' }).click();
  await expect.poll(() => recorder.stages, { timeout: 15_000 }).toEqual(['instruments', 'instruments2', 'review']);
});

test.describe('under reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the book neither cascades nor counts', async ({ page }) => {
    await plant('ready');
    await openReport(page);
    await expectPage(page, /^Pagina 1 di 11/, 'copertina');
    await atRest(page);
    expect((await readProbe(page)).minOpacity).toBe(1);
    await resetProbe(page);
    await forward(page);
    await expectPage(page, /^Pagina 2 di 11/, 'allocazione');
    await expect(bookCard(page).locator('[data-proposed-pct]').first()).toHaveText('70,0%');
    await atRest(page);
    const probe = await readProbe(page);
    expect(probe.pcts).toEqual(['70,0%']);
  });
});

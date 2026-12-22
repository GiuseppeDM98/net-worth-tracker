/**
 * Allocazione › Consulente — the eight screens and the run, at 1440px, on the base account.
 *
 * WHY IT EXISTS: the path is a pure reducer with one screen per question, and Vitest holds every
 * transition; what only a browser knows is that the page is reached from the Allocazione button,
 * that every screen shows its step and its controls, that «Avanti» stays still until the step is
 * complete, that «Indietro» goes back, that the draft survives a reload (localStorage), that the
 * summary points back to the right screen, and — since 2026-11-07 — that the rail says
 * where the reader is, that the headline takes the focus after the slide, and that the run shows
 * its stages, the failed one and «Riprova».
 *
 * It presses «Salta il colloquio e avvia la ricerca» only on a route faked with `page.route`: the
 * `.env.local` key enables the button, no request reaches the server (doc/guide/e2e-playwright.md
 * § Browser-Driven E2E). A real run is covered by `allocationAdviceRun` (the SDK simulated) and,
 * on 2026-10-20, by a real run on the mirror. The interview that precedes the run (2026-11-08) has
 * its own specs, `allocation.consulente.interview*.spec.ts`. The requests on the finished report — the
 * supervisor (2026-12-08) and the operating plan (2026-11-19) — are faked too: the page decides each of
 * them from the document it reads back, so the fake writes on the emulator what the route would (the
 * report, the reading, the plan), and `afterAll` puts back what the account held.
 */

import { test, expect } from '@playwright/test';
import { clearDraft, next, openConsulente, walkGoals, walkToSummary } from './consulentePath';
import { bookCard, plant, rememberHeld, restoreHeld, storedOperatingPlanStatus, writeOperatingPlan, writeSupervisorReading, writeSupervisorSecond } from './consulenteReport';

test.beforeAll(rememberHeld);
test.afterAll(restoreHeld);

test.beforeEach(async ({ page }) => {
  await clearDraft(page);
});

test('walks the eight screens, «Avanti» held until a screen is complete, and «Indietro» returns', async ({ page }) => {
  await openConsulente(page);

  // The rail: eight steps, the current one marked, beside the card at 1440.
  const rail = page.getByRole('list', { name: 'Il percorso' });
  await expect(rail.getByRole('listitem')).toHaveCount(8);
  await expect(rail.locator('[aria-current="step"]')).toHaveText('Chi sei');
  const railBox = (await rail.boundingBox())!;
  const cardBox = (await page.getByRole('region', { name: /^Passo 1 di 8/ }).boundingBox())!;
  expect(railBox.x + railBox.width).toBeLessThan(cardBox.x);

  // Step 1: without the horizon the screen says so and «Avanti» stays disabled.
  await page.locator('#consulente-age').fill('35');
  await page.locator('#consulente-horizon').fill('');
  await expect(page.getByRole('button', { name: 'Avanti' })).toBeDisabled();
  await expect(page.getByRole('status')).toContainText('quanti anni investi');
  await page.locator('#consulente-horizon').fill('20');
  await expect(page.getByRole('button', { name: 'Avanti' })).toBeEnabled();
  await next(page);

  // Step 2: three loss rows in euro, a radio of three; the rail moved, the headline took the focus.
  await expect(page.getByRole('heading', { name: /Passo 2 di 8/ })).toBeVisible();
  await expect(rail.locator('[aria-current="step"]')).toHaveText('Le perdite');
  await expect(page.locator('[data-scene] > p[tabindex="-1"]')).toBeFocused();
  const scenarios = page.getByRole('list', { name: 'Scenari di perdita sulla tua base' });
  await expect(scenarios.getByRole('listitem')).toHaveCount(3);
  await expect(scenarios).toContainText('−10%');
  await page.getByRole('radio', { name: /^Alta/ }).check();
  await next(page);

  // Step 3: the exchange is prefilled, the broker optional.
  await expect(page.getByRole('heading', { name: /Passo 3 di 8/ })).toBeVisible();
  // The exchange is a closed list with «Altra…» opening a free field; the default stays Borsa Italiana.
  await expect(page.locator('#consulente-exchange')).toContainText('Borsa Italiana');
  await page.locator('#consulente-exchange').click();
  await page.getByRole('option', { name: 'Altra…' }).click();
  await page.locator('#consulente-exchange-other').fill('SIX Swiss Exchange');
  await page.locator('#consulente-exchange').click();
  await page.getByRole('option', { name: /Borsa Italiana/ }).click();
  await expect(page.locator('#consulente-exchange-other')).toHaveCount(0);
  await page.locator('#consulente-broker').fill('Broker X');
  await next(page);

  await expect(page.getByRole('heading', { name: /Passo 4 di 8/ })).toBeVisible();
  await page.getByRole('radio', { name: /^Distribuzione/ }).check();
  await next(page);

  // Step 5: the goals, then «cosa manca» with its textarea and «Aggiungi un obiettivo».
  await expect(page.getByRole('heading', { name: /Passo 5 di 8/ })).toBeVisible();
  await walkGoals(page);
  await page.locator('#consulente-missing').fill('un fondo per i figli');
  await page.getByRole('button', { name: 'Aggiungi un obiettivo' }).click();
  // The new goal's screen: no name → blocked; a name → on.
  await expect(page.getByRole('button', { name: 'Avanti' })).toBeDisabled();
  await page.locator('input[id^="goal-"][id$="-name"]').fill('Fondo figli');
  await expect(page.getByRole('button', { name: 'Avanti' })).toBeEnabled();
  await next(page);
  await expect(page.locator('#consulente-missing')).toHaveValue('un fondo per i figli');
  await next(page);

  // Step 6: three role blocks.
  await expect(page.getByRole('heading', { name: /Passo 6 di 8/ })).toBeVisible();
  await expect(page.getByRole('radiogroup')).toHaveCount(3);
  await next(page);

  // Step 7: the constraints.
  await expect(page.getByRole('heading', { name: /Passo 7 di 8/ })).toBeVisible();
  await page.locator('#consulente-avoid').fill('niente leva');
  await next(page);

  // Step 8: the summary rows, each a link back; «Avvia il colloquio» (an AI control) beside the skip
  // that starts the run (never accented: DESIGN.md → The AI-Accent Rule); neither pressed here (2026-11-08).
  await expect(page.getByRole('heading', { name: /Passo 8 di 8/ })).toBeVisible();
  const summary = page.getByRole('list', { name: 'Le tue risposte' });
  await expect(summary).toContainText('35 anni · 20 anni di orizzonte');
  await expect(summary).toContainText('Broker X');
  await expect(summary).toContainText('distribuzione');
  await expect(summary).toContainText('Fondo figli');
  await expect(summary).toContainText('evita: niente leva');
  await expect(page.getByRole('button', { name: 'Avvia il colloquio' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Avvia il colloquio' })).toHaveClass(/var\(--ai-glow\)/);
  await expect(page.getByRole('button', { name: 'Salta il colloquio e avvia la ricerca' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salta il colloquio e avvia la ricerca' })).not.toHaveClass(/ai-glow/);

  // «Indietro» returns to the constraints; the summary's row opens its screen.
  await page.getByRole('button', { name: 'Indietro' }).click();
  await expect(page.getByRole('heading', { name: /Passo 7 di 8/ })).toBeVisible();
  await next(page);
  await summary.getByRole('button', { name: /Borsa e broker/ }).click();
  await expect(page.getByRole('heading', { name: /Passo 3 di 8/ })).toBeVisible();
  await expect(page.locator('#consulente-broker')).toHaveValue('Broker X');
});

test('the draft survives a reload on this browser', async ({ page }) => {
  await openConsulente(page);
  await page.locator('#consulente-age').fill('42');
  await page.locator('#consulente-horizon').fill('15');
  await next(page);
  await expect(page.getByRole('heading', { name: /Passo 2 di 8/ })).toBeVisible();

  await page.reload({ waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /Passo 2 di 8/ })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Indietro' }).click();
  await expect(page.locator('#consulente-age')).toHaveValue('42');
  await expect(page.locator('#consulente-horizon')).toHaveValue('15');
});

test('runs the stages on a faked route, a failed stage retried from itself, then the supervisor and the operating plan', async ({ page }) => {
  const order: string[] = [];
  const carriesAnswers: Record<string, boolean> = {};
  let instrumentsRequests = 0;
  let releaseRetry: () => void = () => {};
  const retryHeld = new Promise<void>((resolve) => {
    releaseRetry = resolve;
  });
  let releaseSupervisor: () => void = () => {};
  const supervisorHeld = new Promise<void>((resolve) => {
    releaseSupervisor = resolve;
  });
  let releaseSecond: () => void = () => {};
  const secondHeld = new Promise<void>((resolve) => {
    releaseSecond = resolve;
  });
  const sse = (events: object[]) => events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('');
  const stream = (events: object[]) => ({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse(events) });

  // Installed before the walk: no request of the run ever reaches the server.
  await page.route('**/api/allocation-advice/run', async (route) => {
    const body = route.request().postDataJSON() as { stage: string; answers?: unknown };
    order.push(body.stage);
    carriesAnswers[`${body.stage}#${order.length}`] = body.answers !== undefined;
    if (body.stage === 'diagnosis') {
      await route.fulfill(stream([{ type: 'stage', stage: 'context' }, { type: 'stage', stage: 'diagnosis' }, { type: 'done' }]));
    } else if (body.stage === 'strategy' || body.stage === 'explanation' || body.stage === 'instruments2') {
      await route.fulfill(stream([{ type: 'stage', stage: body.stage }, { type: 'done' }]));
    } else if (body.stage === 'instruments') {
      instrumentsRequests += 1;
      if (instrumentsRequests === 1) {
        await route.fulfill(stream([{ type: 'stage', stage: 'instruments' }, { type: 'error', error: 'Ricerca finta interrotta: ornitorinco.', retryable: true }]));
      } else {
        await retryHeld;
        await route.fulfill(stream([{ type: 'stage', stage: 'instruments' }, { type: 'done' }]));
      }
    } else if (body.stage === 'supervisor') {
      // Held, so the row is seen on; the light point comes with the second half, alone: no correction is due.
      await supervisorHeld;
      await writeSupervisorReading('light');
      await route.fulfill(stream([{ type: 'stage', stage: 'supervisor' }, { type: 'done' }]));
    } else if (body.stage === 'supervisor2') {
      await secondHeld;
      await writeSupervisorSecond();
      await route.fulfill(stream([{ type: 'stage', stage: 'supervisor2' }, { type: 'done' }]));
    } else if (body.stage === 'plan') {
      // The last request (2026-11-19): the fake writes the plan on the emulator, then answers.
      await writeOperatingPlan('ready', 'Piano finto della corsa.');
      await route.fulfill(stream([{ type: 'stage', stage: 'plan' }, { type: 'done' }]));
    } else {
      // The review ends the head: the fake writes the finished report the tail reads back (a path nobody revised).
      await plant('ready', 'headings', { revisions: 'none' });
      await route.fulfill(stream([{ type: 'stage', stage: 'review' }, { type: 'done' }]));
    }
  });

  await openConsulente(page);
  await walkToSummary(page);
  // The run without the interview (2026-11-08): the strategy body carries `{ rounds: [], skipped: true }`.
  const start = page.getByRole('button', { name: 'Salta il colloquio e avvia la ricerca' });
  await expect(start).toBeEnabled();
  await start.click();

  // The first instruments request fails: the stage marked, the decoy sentence, «Riprova».
  const card = page.getByRole('region', { name: 'Corsa del Consulente' });
  await expect(card.getByRole('status')).toHaveText('Il percorso non si è concluso.');
  await expect(card).toContainText('Ricerca finta interrotta: ornitorinco.');
  // The ten rows every run has (the strategy is its numbers, then their text; the supervisor reads in two halves): the
  // two halves of the correction and the second reading are rows only of a run that enters them.
  const rows = card.locator('ol[aria-label="Le fasi"] > li');
  await expect(rows).toHaveCount(10);
  for (const done of [0, 1, 2, 3]) await expect(rows.nth(done)).toHaveAttribute('data-state', 'done');
  await expect(rows.nth(2)).toContainText('Propongo la strategia');
  await expect(rows.nth(3)).toContainText('Scrivo la proposta');
  await expect(rows.nth(4)).toHaveAttribute('data-state', 'failed');
  for (const pending of [5, 6, 7, 8, 9]) await expect(rows.nth(pending)).toHaveAttribute('data-state', 'pending');
  await expect(card.getByRole('button', { name: 'Riprova' })).toBeVisible();

  // «Riprova» restarts from the instruments, whose request is held: the row is active with its
  // typical duration and a clock; the rail's fills are there, hidden; one live region.
  await card.getByRole('button', { name: 'Riprova' }).click();
  await expect(rows.nth(4)).toHaveAttribute('data-state', 'active');
  await expect(rows.nth(4)).toContainText('Cerco gli strumenti, prima metà');
  await expect(rows.nth(4)).toContainText(/di solito ~\d+ min/);
  await expect(rows.nth(4).locator('[aria-hidden="true"]').last()).toHaveText(/^\d+:\d\d$/);
  await expect(page.locator('ol[aria-label="Le fasi"][aria-hidden="true"]')).toHaveCount(1);
  await expect(card.locator('[aria-live]')).toHaveCount(1);
  releaseRetry();

  // The tail on the finished report: the supervisor's row lights when its request is sent, and the run's
  // screen stays although the document is already «ready».
  await expect(rows.nth(7)).toHaveAttribute('data-state', 'active', { timeout: 15_000 });
  await expect(rows.nth(7)).toContainText('Il supervisore rilegge i conti');
  await expect(rows.nth(6)).toHaveAttribute('data-state', 'done');
  await expect(rows.nth(8)).toHaveAttribute('data-state', 'pending');
  // Its second half waits on a row of its own, announced from the start.
  await expect(rows).toHaveCount(10);
  releaseSupervisor();
  await expect(rows.nth(7)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await expect(rows.nth(8)).toHaveAttribute('data-state', 'active');
  await expect(rows.nth(8)).toContainText('Il supervisore rilegge le scelte');
  await expect(rows.nth(9)).toHaveAttribute('data-state', 'pending');
  releaseSecond();

  // The run ends on the book: the cover's verdict, the page of the supervisor with its light point, the plan's page.
  await expect(bookCard(page)).toBeVisible({ timeout: 30_000 });
  await expect(bookCard(page).getByRole('heading', { level: 2 })).toContainText('La proposta è pronta');
  expect(order).toEqual(['diagnosis', 'strategy', 'explanation', 'instruments', 'instruments', 'instruments2', 'review', 'supervisor', 'supervisor2', 'plan']);
  expect(carriesAnswers).toEqual({
    'diagnosis#1': true,
    'strategy#2': false,
    'explanation#3': false,
    'instruments#4': false,
    'instruments#5': false,
    'instruments2#6': false,
    'review#7': false,
    'supervisor#8': false,
    'supervisor2#9': false,
    'plan#10': false,
  });
  // The document read after the run carries the plan the fake wrote.
  expect(await storedOperatingPlanStatus()).toBe('ready');
  const pages = page.getByRole('list', { name: 'Le pagine' });
  await expect(pages.getByRole('button', { name: 'Il piano operativo' })).toBeVisible();
  await pages.getByRole('button', { name: 'Il supervisore' }).click();
  await expect(bookCard(page)).toContainText('La data di revisione cade di domenica.');
});

test('the assistant links to the Consulente', async ({ page }) => {
  await page.goto('/dashboard/assistant', { waitUntil: 'load' });
  const link = page.getByRole('link', { name: /Imposta la tua allocazione con il Consulente/ });
  await expect(link).toBeVisible({ timeout: 60_000 });
  await expect(link).toHaveAttribute('href', '/dashboard/allocation/consulente');
});

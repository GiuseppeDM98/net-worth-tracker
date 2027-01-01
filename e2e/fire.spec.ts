/**
 * Calcolatore FIRE — desktop regressions that only a real browser can catch.
 *
 * Runs on the BASE account (test-user-1), whose FIRE figures are one month
 * of rows times twelve, so these tests assert STRUCTURE and FORMAT,
 * never exact amounts: the verdict is one of the headlines the narrative can produce, the
 * Traguardo's hero is a well-formed euro amount, the Scenari|Ventaglio toggle actually swaps the
 * chart (via the charts' aria-labels), and the Parametri disclosure really opens and closes
 * (measured by height — a collapsed region can still be "visible" to Playwright,
 * doc/guide/e2e-playwright.md § Browser-Driven E2E (Playwright)).
 *
 * The arithmetic (accumulation engine, percentiles, coherence with the deterministic
 * projection) lives in __tests__/monteCarloService.test.ts, the words in
 * __tests__/fireNarrative.test.ts — not here.
 *
 * The 1440 test of today's page (no closed row, no strip, no scope line, the Evento first) was seen
 * red on 2026-10-16, one at a time: `useCompactLayout` forced true (closed rows, the strip and «Il
 * perché» at 1440); the scope line passed at every width (two «fino al 2048» in the verdict's
 * region: the lock sentence and the scope together) — the falsification the mobile spec's header
 * claimed until then, which runs at 390 where `compact` is already true and cannot see it.
 */

import { test, expect, type Page } from '@playwright/test';
import { atRest } from './atRest';
import { FIRESTORE_DOCUMENTS } from './emulator';
import { plantSecondAccount, removeSecondAccount, switchToOwnAccount, switchToSecondAccount } from './secondAccount';

/**
 * A euro amount without cents as Intl prints it: a (non-breaking) space before €, the integer
 * part either dot-grouped ("604.000") or — Italian CLDR gives `minimumGroupingDigits = 2` —
 * plain up to four digits ("3270"). Anchored so "1821" can never pass as "821".
 */
const EURO_AMOUNT = /^(\d{1,3}(\.\d{3})+|\d{1,4})[\s ]*€$/;

/** Every headline `buildFireVerdict` can produce on an account with assets. */
const VERDICT_HEADLINE = /^(FIRE nel \d{4}(, a \d+ anni)?|Sei già FIRE|FIRE oltre i \d+ anni|Proiezione non disponibile|Numero FIRE non calcolabile|Nessun patrimonio FIRE)\.$/;

async function gotoFire(page: Page): Promise<void> {
  await page.goto('/dashboard/fire-simulations');
  // The Reddito passivo tile is the last thing to settle; waiting on its eyebrow makes every
  // later assertion stable. Text matched on textContent, so the CSS uppercase is irrelevant.
  await expect(page.getByRole('region', { name: 'Reddito passivo sostenibile' })).toBeVisible({ timeout: 30_000 });
}

test('the verdict and the Traguardo render: a rule headline and a well-formed FIRE number', async ({ page }) => {
  await gotoFire(page);

  const verdict = page.getByRole('region', { name: 'Verdetto sul FIRE' });
  await expect(verdict.getByRole('heading', { level: 2 })).toHaveText(VERDICT_HEADLINE);

  // The hero figure is the FIRE number: the span right after the «Numero FIRE» sub-eyebrow (the
  // reading line above it also carries mono spans, so «first mono span» would read the reading).
  // The count-up animates through valid formats, so the final state also matches — never "—".
  const traguardo = page.getByRole('region', { name: 'Traguardo FIRE' });
  await expect(traguardo.locator('p:has-text("Numero FIRE") + span')).toHaveText(EURO_AMOUNT);
  await expect(traguardo.getByRole('progressbar', { name: 'Progresso verso il numero FIRE' })).toBeVisible();

  // Four tiles, one question each.
  for (const name of ['Base di calcolo del FIRE', 'Reddito passivo sostenibile', 'Scenari di mercato']) {
    await expect(page.getByRole('region', { name })).toBeVisible();
  }
});

test('the Scenari | Ventaglio | Distribuzione toggle swaps the projection inside the Traguardo', async ({ page }) => {
  await gotoFire(page);

  const traguardo = page.getByRole('region', { name: 'Traguardo FIRE' });
  const scenariChart = page.locator('[role="img"][aria-label*="proiezione scenari"]');
  const fanChart = page.locator('[role="img"][aria-label*="Ventaglio Monte Carlo"]');
  const distributionChart = page.locator('[role="img"][aria-label*="Distribuzione dell\'anno FIRE"]');
  const toggle = page.getByRole('group', { name: 'Vista della proiezione' });

  // Default view: deterministic scenarios, no fan mounted.
  await expect(scenariChart).toBeVisible({ timeout: 15_000 });
  await expect(fanChart).toHaveCount(0);
  await expect(distributionChart).toHaveCount(0);

  // Switch to Ventaglio: the fan replaces the scenario chart (same tile, one chart at a time).
  await toggle.getByRole('button', { name: 'Ventaglio' }).click();
  await expect(toggle.getByRole('button', { name: 'Ventaglio' })).toHaveAttribute('aria-pressed', 'true');
  await expect(fanChart).toBeVisible({ timeout: 15_000 });
  await expect(scenariChart).toHaveCount(0);

  // The tile's footer states the cumulative FIRE probability — or, on an account already past
  // its target, that every path starts there.
  await expect(traguardo.getByText(/Probabilità di FIRE entro il|FIRE già raggiunto oggi/)).toBeVisible();

  // Switch to Distribuzione: the histogram of the FIRE year, its three percentile years as KPIs,
  // the reading that names the median against the base, and the method behind «Come si calcola».
  await toggle.getByRole('button', { name: 'Distribuzione' }).click();
  await expect(toggle.getByRole('button', { name: 'Distribuzione' })).toHaveAttribute('aria-pressed', 'true');
  await expect(distributionChart).toBeVisible({ timeout: 15_000 });
  await expect(fanChart).toHaveCount(0);
  await expect(scenariChart).toHaveCount(0);
  await expect(traguardo.getByText('Mediana', { exact: true })).toBeVisible();
  await expect(traguardo.getByText(/Metà dei percorsi è FIRE entro il|Meno di metà dei percorsi è FIRE|FIRE già raggiunto oggi, quindi in tutti/)).toBeVisible();
  await expect(traguardo.getByRole('button', { name: "Come si calcola: Distribuzione dell'anno FIRE" })).toBeVisible();

  // And back.
  await toggle.getByRole('button', { name: 'Scenari' }).click();
  await expect(scenariChart).toBeVisible({ timeout: 15_000 });
  await expect(fanChart).toHaveCount(0);
  await expect(distributionChart).toHaveCount(0);
});

test('the Parametri disclosure opens and closes, measured by height', async ({ page }) => {
  await gotoFire(page);

  // Radix stamps data-state + aria-controls on the trigger. The initial state depends on the
  // account (config-first opens it when no SWR is saved), so the test drives a full cycle
  // from whatever state it finds.
  // The trigger's accessible name is its visible text (eyebrow + description), so «Anteprima non
  // salvata» reaches a screen reader; the spec matches the eyebrow.
  const trigger = page.getByRole('button', { name: /^Parametri/ });
  await expect(trigger).toBeVisible();
  const contentId = await trigger.getAttribute('aria-controls');
  expect(contentId).toBeTruthy();
  const content = page.locator(`[id="${contentId}"]`);

  const measuredHeight = async (): Promise<number> => {
    if ((await content.count()) === 0) return 0;
    return content.evaluate((el) => el.getBoundingClientRect().height);
  };

  // Normalize to open.
  if ((await trigger.getAttribute('data-state')) === 'closed') {
    await trigger.click();
  }
  await expect(trigger).toHaveAttribute('data-state', 'open');
  await expect.poll(measuredHeight).toBeGreaterThan(100);
  // Open panel really contains the SWR input and the scenario parameters.
  await expect(page.getByLabel('Safe Withdrawal Rate (%)')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Parametri degli scenari' })).toBeVisible();

  // Close: the content collapses to (near) zero height or unmounts entirely.
  await trigger.click();
  await expect(trigger).toHaveAttribute('data-state', 'closed');
  await expect.poll(measuredHeight).toBeLessThan(1);

  // Re-open: the cycle is symmetric.
  await trigger.click();
  await expect(trigger).toHaveAttribute('data-state', 'open');
  await expect.poll(measuredHeight).toBeGreaterThan(100);
});

test('the pension-lock switch in Base di calcolo persists and is reflected in the verdict', async ({ page }) => {
  await gotoFire(page);

  const lockSwitch = page.getByRole('switch', { name: 'Considera il fondo pensione come capitale bloccato fino allo sblocco' });
  await expect(lockSwitch).toBeVisible();
  const initial = (await lockSwitch.getAttribute('aria-checked')) === 'true';

  // The painted switch is 36×20 and its TARGET is 44×44 (the pseudo-element of `components/ui/switch.tsx`,
  // 2026-10-08): a tap 8px above or below the paint still lands on the switch. `boundingBox` cannot see a
  // pseudo-element, so the probe is hit-testing. Seen red with the `before:` classes removed.
  const paint = await lockSwitch.boundingBox();
  if (!paint) throw new Error('the switch has no box');
  const hits = await page.evaluate(
    ({ x, y, h }) => {
      const at = (py: number) => document.elementFromPoint(x, py)?.closest('[role="switch"]') !== null;
      return { above: at(y - 8), below: at(y + h + 8) };
    },
    { x: paint.x + paint.width / 2, y: paint.y, h: paint.height },
  );
  expect(hits).toEqual({ above: true, below: true });

  // Flip, and expect the saved-state toast (the switch saves on change).
  await lockSwitch.click();
  await expect(page.getByText(initial ? 'Fondo pensione considerato disponibile' : 'Fondo pensione considerato bloccato')).toBeVisible({ timeout: 10_000 });
  await expect(lockSwitch).toHaveAttribute('aria-checked', String(!initial));

  // The setting survives a reload: it was written, not previewed.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Reddito passivo sostenibile' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('switch', { name: 'Considera il fondo pensione come capitale bloccato fino allo sblocco' })).toHaveAttribute('aria-checked', String(!initial));

  // Restore the fixture's state so the Coast spec reads what it seeded.
  await page.getByRole('switch', { name: 'Considera il fondo pensione come capitale bloccato fino allo sblocco' }).click();
  await expect(page.getByText(initial ? 'Fondo pensione considerato bloccato' : 'Fondo pensione considerato disponibile')).toBeVisible({ timeout: 10_000 });
});

test('at 1440 the tabs are the tabs of today: no closed row, no strip, no scope line; «Da allora» is a sentence; the Evento is the left cell of What If', async ({ page }) => {
  await gotoFire(page);
  await expect(page.locator('main [id$="-trigger"]')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Le cifre del verdetto' })).toBeHidden();
  const verdict = page.getByRole('region', { name: 'Verdetto sul FIRE' });
  // The scope line exists below `desktop:` only (The Binding-Clause Rule): at 1440 the paragraph states the lock.
  await expect(verdict.getByText(/^Modello ponte: fondo pensione escluso/)).toHaveCount(0);
  await expect(verdict.getByRole('button', { name: /^Il perché/ })).toHaveCount(0);
  // Since 2026-10-15 the passive income is a sentence of its own, at 1440 too (the cut needs a full stop) —
  // on a plan that lands on a year; a reached target has no «Da allora».
  const headline = await verdict.getByRole('heading', { level: 2 }).textContent();
  if (/^FIRE nel/.test(headline ?? '')) {
    await expect(verdict).toContainText(/anni?\. Da allora /);
    await expect(verdict).not.toContainText(', e da allora');
  }

  // What If: the Evento is the first tile of the DOM and the left cell of the first row (The Input Tile Rule).
  await page.getByRole('tab', { name: 'What If' }).click();
  await expect(page.getByRole('region', { name: 'Verdetto sul What If' })).toBeVisible({ timeout: 30_000 });
  const evento = (await page.getByRole('region', { name: 'Evento simulato' }).boundingBox())!;
  const primaDopo = (await page.getByRole('region', { name: "Prima e dopo l'evento" }).boundingBox())!;
  expect(evento.x).toBeLessThan(primaDopo.x);
  expect(Math.abs(evento.y - primaDopo.y)).toBeLessThan(2);
  const panel = page.getByRole('tabpanel', { name: 'What If' });
  expect((await panel.locator('section.rounded-2xl').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label'))))[0]).toBe('Evento simulato');
});

/** One of the page's saved switches, written from outside; `undefined` drops the field. */
async function saveFlag(field: 'includePrimaryResidenceInFIRE' | 'respectPensionLockInFire', value: boolean | undefined): Promise<void> {
  const url = `${FIRESTORE_DOCUMENTS}/assetAllocationTargets/test-user-1?updateMask.fieldPaths=${field}`;
  const fields = value === undefined ? {} : { [field]: { booleanValue: value } };
  const res = await fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  expect(res.ok).toBe(true);
}

// The base account's home is worth 250.000 €. Seen red on 2026-12-24 with the whole net worth as the starting capital
// (the two readings equal), with the mix read from every asset («Immobili» above 0 without
// the home), and with the home's save leaving the cache to the reread (Monte Carlo opened on the setting of before),
// and with the plan seeded once for good (the fund missing from the plan one way, counted twice the other).
test('Monte Carlo parte dal patrimonio FIRE: la casa di abitazione segue l\'impostazione del Calcolatore', async ({ page }) => {
  test.setTimeout(90_000); // four saves, each with its reread held back
  const read = await fetch(`${FIRESTORE_DOCUMENTS}/assetAllocationTargets/test-user-1`, { headers: { Authorization: 'Bearer owner' } });
  const saved = (await read.json()).fields ?? {};
  const before: boolean | undefined = saved.includePrimaryResidenceInFIRE?.booleanValue;
  const lockBefore: boolean | undefined = saved.respectPensionLockInFire?.booleanValue;
  const plan = page.getByRole('region', { name: 'Parametri della simulazione' });
  const capital = page.locator('#mc-initialPortfolio');
  const openMonteCarlo = async () => {
    await gotoFire(page);
    await page.locator('[role="tablist"]:visible').getByRole('tab', { name: 'Monte Carlo' }).click();
    await expect(capital).toHaveValue(/\d/, { timeout: 30_000 });
    return Number((await capital.inputValue()).replace(/\./g, '').replace(',', '.'));
  };
  try {
    await saveFlag('includePrimaryResidenceInFIRE', false);
    await saveFlag('respectPensionLockInFire', true);
    const without = await openMonteCarlo();
    await expect(page.locator('#mc-realEstatePercentage')).toHaveValue('0');
    await expect(plan).toContainText('il patrimonio senza la casa di abitazione');
    // An amount of one's own is not «il patrimonio senza…».
    await capital.fill('500000');
    await expect(plan).toContainText('Parti da 500.000');
    await expect(plan).not.toContainText(/casa di abitazione|fondo pensione bloccato/);

    // Switched on in the Calcolatore, Monte Carlo opens on it at the first try.
    await page.locator('[role="tablist"]:visible').getByRole('tab', { name: 'Calcolatore FIRE' }).click();
    const residence = page.getByRole('switch', { name: /Includi casa di abitazione/ });
    await page.getByRole('button', { name: /^Parametri/ }).click();
    await residence.click();
    // The reread after the save is held back: the tab opens on what the save itself wrote in the cache.
    await page.route('**/google.firestore.v1.Firestore/Listen/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.getByRole('button', { name: /^Salva/ }).first().click();
    await expect(page.getByText('Impostazioni FIRE salvate con successo')).toBeVisible({ timeout: 15_000 });
    await page.locator('[role="tablist"]:visible').getByRole('tab', { name: 'Monte Carlo' }).click();
    await expect(capital).toHaveValue(/\d/, { timeout: 30_000 });
    expect(Math.round(Number((await capital.inputValue()).replace(/\./g, '')) - without)).toBe(250_000);
    await expect(page.locator('#mc-realEstatePercentage')).not.toHaveValue('0');
    await expect(plan).not.toContainText('casa di abitazione');

    // The pension lock, Monte Carlo opened BEFORE its save is confirmed: seeded on the old one, the untouched plan takes
    // the fund in when the switch arrives, and runs again by itself.
    const locked = await capital.inputValue();
    await page.locator('[role="tablist"]:visible').getByRole('tab', { name: 'Calcolatore FIRE' }).click();
    await page.getByRole('switch', { name: 'Considera il fondo pensione come capitale bloccato fino allo sblocco' }).click();
    await page.locator('[role="tablist"]:visible').getByRole('tab', { name: 'Monte Carlo' }).click();
    await expect(capital).toHaveValue(locked, { timeout: 30_000 });
    await expect(page.getByText('Fondo pensione considerato disponibile')).toBeVisible({ timeout: 15_000 });
    await expect(capital).not.toHaveValue(locked);
    await expect(plan).toContainText('Ultima esecuzione con questi parametri', { timeout: 30_000 });

    // And back on, the direction where the fund would count twice: the capital is the one without it again.
    const available = await capital.inputValue();
    await page.locator('[role="tablist"]:visible').getByRole('tab', { name: 'Calcolatore FIRE' }).click();
    await page.getByRole('switch', { name: 'Considera il fondo pensione come capitale bloccato fino allo sblocco' }).click();
    await page.locator('[role="tablist"]:visible').getByRole('tab', { name: 'Monte Carlo' }).click();
    await expect(capital).toHaveValue(available, { timeout: 30_000 });
    await expect(capital).toHaveValue(locked, { timeout: 15_000 });
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await saveFlag('includePrimaryResidenceInFIRE', before);
    await saveFlag('respectPensionLockInFire', lockBefore);
  }
});

// Seen red without the key on the account in the page (2026-12-19), each tab alone: Monte Carlo kept the first
// account's capital and the 12, the Calcolatore the 11, and «Salva scenari» would have written them on the second.
test('cambiando conto le ipotesi non salvate del primo non passano al secondo', async ({ page }) => {
  try {
    // Its settings carry no scenario: it must read the defaults, not what the first one typed.
    await plantSecondAccount();

    await gotoFire(page);
    await page.locator('[role="tablist"]:visible').getByRole('tab', { name: 'Monte Carlo' }).click();
    const equityReturn = page.locator('#mc-base-equityReturn');
    await expect(equityReturn).toHaveValue('7', { timeout: 30_000 });
    await equityReturn.fill('12');

    await switchToSecondAccount(page);
    // The second account's own capital first: the form on screen is the one it was seeded with.
    await expect(page.locator('#mc-initialPortfolio')).toHaveValue('120.000', { timeout: 30_000 });
    await expect(equityReturn).toHaveValue('7');

    // The Calcolatore's scenarios too, back on the first account and over again.
    await switchToOwnAccount(page);
    await page.locator('[role="tablist"]:visible').getByRole('tab', { name: 'Calcolatore FIRE' }).click();
    await expect(page.getByRole('region', { name: 'Reddito passivo sostenibile' })).toBeVisible({ timeout: 30_000 });
    const growth = page.locator('#base-growth');
    if (!(await growth.isVisible())) await page.getByRole('button', { name: /^Parametri/ }).click();
    await expect(growth).toHaveValue('7');
    await growth.fill('11');
    await switchToSecondAccount(page);
    await expect(page.getByRole('region', { name: 'Reddito passivo sostenibile' })).toBeVisible({ timeout: 30_000 });
    if (!(await growth.isVisible())) await page.getByRole('button', { name: /^Parametri/ }).click();
    await expect(growth).toHaveValue('7');
  } finally {
    await removeSecondAccount();
  }
});

// L'ultimo anno è quello in cui si sblocca il fondo: la sua frase allargava il riquadro sopra la tessera accanto. Visto rosso
// il 2027-01-01 senza la larghezza massima.
test('What If: il riquadro dell’anno dello sblocco resta nella sua tessera, a 1440', async ({ page }) => {
  await page.goto('/dashboard/fire-simulations');
  await page.getByRole('tab', { name: 'What If' }).click({ timeout: 30_000 });
  const tile = page.getByRole('tabpanel', { name: 'What If' }).getByRole('region', { name: "Prima e dopo l'evento" });
  const plot = tile.locator('.recharts-wrapper');
  await expect(plot).toBeVisible({ timeout: 30_000 });
  await plot.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await atRest(page);
  const box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width - 24, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
  const card = plot.locator('.recharts-tooltip-wrapper > *');
  await expect(card).toContainText('Sblocco del fondo pensione');
  await atRest(page);
  const [inner, outer] = [(await card.boundingBox())!, (await tile.boundingBox())!];
  expect(inner.x).toBeGreaterThanOrEqual(outer.x);
  expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width);
});

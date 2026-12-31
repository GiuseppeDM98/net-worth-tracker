/**
 * Impostazioni — quello che solo un layout vero può dire, a 1440px.
 *
 * PERCHÉ ESISTE: fino al 2026-09-22 Impostazioni non aveva nessuna spec (doc/guide/impostazioni.md →
 * Per-page blind spots), e la critique di quel giorno ha trovato cinque difetti che né Vitest né
 * `tsc` possono vedere:
 *  1. una lettura fallita degli accessi condivisi diventava «Nessun accesso condiviso»;
 *  2. le modifiche non salvate non dicevano QUALE dei sei tab le teneva, e non si potevano annullare;
 *  3. l'Auto-calcolo in Allocazione restava spento finché non si compilava un campo di un ALTRO tab;
 *  4. «Salva» con un gruppo di sottocategorie che non somma 100 rispondeva con un toast e lasciava lì;
 *  5. cinque `aria-controls` puntavano a pannelli mai montati.
 *
 * Tre test qui SCRIVONO, i due di «Email periodiche» (2026-11-28) e «Ticker o ISIN» (2026-12-02): salvano, rileggono
 * il campo sull'emulatore e alla fine rimettono il documento delle impostazioni INTERO com'era (un «Salva» della
 * pagina normalizza anche i sotto-target del seed, che i test di questo worker leggono). «cambiando conto» (2026-12-19) pianta un secondo conto e lo toglie. Gli altri modificano il modulo e annullano, o premono «Salva» su
 * un albero che la validazione rifiuta («Installa l'app» non scrive nulla): che nulla sia stato scritto si verifica sull'emulatore
 * (l'`updateTime` del documento delle impostazioni), non sull'aspetto della pagina.
 *
 * Account base (`test@example.com`): target 60/30/10 su azioni, obbligazioni e criptovalute, due
 * sotto-target su equity (World 80 / Single Stock 20) con le sottocategorie SPENTE, età impostata e
 * risk-free no.
 *
 * REGRESSION GUARD, visti rossi rompendo una cosa alla volta (2026-09-22): `renderedPanels` tolto da
 * `PageTabs`; la chiamata a `revealTargetProblem` tolta da «Salva» (resta il toast); il ramo
 * `loadFailed` tolto da `AccountSharingSection`; `unsaved` forzato a false nelle definizioni dei tab.
 */

import { test, expect, type Page } from '@playwright/test';
import { expectColumnsEndTogether, forceColumnTaller } from './tileColumns';
import { FIRESTORE_DOCUMENTS } from './emulator';

const SETTINGS_DOC = `${FIRESTORE_DOCUMENTS}/assetAllocationTargets/test-user-1`;
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

/** One boolean field of the settings document, as the emulator holds it (absent → undefined). */
async function settingsBoolean(field: string): Promise<boolean | undefined> {
  const res = await fetch(SETTINGS_DOC, { headers: { Authorization: 'Bearer owner' } });
  const doc = (await res.json()) as { fields?: Record<string, { booleanValue?: boolean }> };
  return doc.fields?.[field]?.booleanValue;
}

/** When the settings document was last written — read from the emulator, not from the page. */
async function settingsUpdateTime(): Promise<string> {
  const res = await fetch(SETTINGS_DOC, { headers: { Authorization: 'Bearer owner' } });
  const doc = (await res.json()) as { updateTime: string };
  return doc.updateTime;
}

async function openSettings(page: Page, tab = 'allocazione') {
  await page.goto(`/dashboard/settings?tab=${tab}`, { waitUntil: 'load' });
  await expect(page.locator('h1:visible')).toContainText('Impostazioni', { timeout: 60_000 });
  // The opened tab's panel, with a tile in it, is the load's positive anchor (Radix unmounts the
  // CONTENT of an inactive panel, so no other tab's tiles exist).
  await expect(page.locator(`#settings-tab-pill-panel-${tab} section`).first()).toBeVisible({ timeout: 30_000 });
}

const unsavedBar = (page: Page) => page.getByRole('region', { name: 'Modifiche non salvate' });
/** A tab of the VISIBLE bar (the other one is `display:none`); a string name matches exactly. */
const visibleTab = (page: Page, name: string | RegExp) =>
  page.locator('[role="tablist"]:visible').getByRole('tab', typeof name === 'string' ? { name, exact: true } : { name });

test('ogni aria-controls dei tab nomina un pannello che esiste', async ({ page }) => {
  await openSettings(page);

  const dangling = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[role="tab"][aria-controls]'))
      .map((tab) => tab.getAttribute('aria-controls')!)
      .filter((id) => !document.getElementById(id))
  );
  expect(dangling).toEqual([]);
});

test('età e risk-free stanno nella tessera della formula, non in un altro tab', async ({ page }) => {
  await openSettings(page);

  const autoCalc = page.locator('section[aria-label="Auto-calcolo Azioni / Obbligazioni"]');
  await expect(autoCalc.locator('#userAge')).toBeVisible();
  // The risk-free reference (2026-12-07): an account that never chose is on the BTP — no field, the
  // formula's rate standing (the seed has an age and no rate: a dash), the BTP of now beside it
  // (the emulators' series, scripts/btpYieldFixture.ts: December is 4,40%).
  const reference = autoCalc.getByRole('combobox', { name: 'Risk-free di riferimento' });
  await expect(reference).toHaveText('BTP a 10 anni');
  await expect(autoCalc.locator('#riskFreeRate')).toHaveCount(0);
  await expect(autoCalc.locator('#riskFreeFormulaRate')).toHaveText('—');
  await expect(autoCalc).toContainText(`BTP ora 4,40% (dicembre ${new Date().getFullYear()})`, { timeout: 30_000 });
  // The reading names the ONE missing input, here.
  await expect(autoCalc).toContainText('manca il risk-free rate, qui sotto');

  // «Aggiorna» copies the yield into the DRAFT: the reading computes on it, the tab is dirty,
  // nothing is written until «Salva» (not pressed: the base account is shared).
  const before = await settingsUpdateTime();
  await autoCalc.getByRole('button', { name: 'Aggiorna il risk-free della formula al 4,40%' }).click();
  await expect(autoCalc.locator('#riskFreeFormulaRate')).toHaveText('4,40%');
  await expect(autoCalc).toContainText('4,4% le Azioni andrebbero al');
  await expect(autoCalc.getByRole('button', { name: /^Aggiorna il risk-free/ })).toHaveCount(0);
  await expect(unsavedBar(page)).toContainText('Modifiche non salvate in Allocazione');

  // «Un mio valore» brings the field back, holding the rate just taken.
  await reference.click();
  await page.getByRole('option', { name: 'Un mio valore' }).click();
  await expect(autoCalc.locator('#riskFreeRate')).toHaveValue('4.4');
  await expect(autoCalc).toContainText('Sharpe e Sortino leggono il tuo valore, lo stesso per ogni periodo');
  expect(await settingsUpdateTime()).toBe(before);

  await visibleTab(page, 'Preferenze').click();
  await expect(page.locator('section[aria-label="Calcolo dei rendimenti"]')).toBeVisible();
  await expect(page.locator('#userAge')).toHaveCount(0);
});

test('le modifiche non salvate si vedono per tab e «Annulla modifiche» torna al salvato senza scrivere', async ({ page }) => {
  await openSettings(page);
  const before = await settingsUpdateTime();
  const crypto = page.getByRole('spinbutton', { name: 'Target Criptovalute' });
  const saved = await crypto.inputValue();

  await expect(unsavedBar(page)).toHaveCount(0);
  await crypto.fill('15');

  await expect(visibleTab(page, 'Allocazione, modifiche non salvate')).toBeVisible();
  await expect(unsavedBar(page)).toContainText('Modifiche non salvate in Allocazione');

  await visibleTab(page, 'Preferenze').click();
  await page.getByRole('switch', { name: 'Centri di Costo' }).click();
  await expect(unsavedBar(page)).toContainText('Modifiche non salvate in Allocazione e Preferenze');
  await expect(visibleTab(page, 'Preferenze, modifiche non salvate')).toBeVisible();

  await unsavedBar(page).getByRole('button', { name: 'Annulla modifiche' }).click();

  await expect(unsavedBar(page)).toHaveCount(0);
  await expect(visibleTab(page, 'Preferenze')).toBeVisible();
  await visibleTab(page, 'Allocazione').click();
  await expect(crypto).toHaveValue(saved);
  expect(await settingsUpdateTime()).toBe(before);
});

test('«Salva» con un gruppo che non somma 100 non scrive e porta il fuoco sul campo', async ({ page }) => {
  await openSettings(page);
  const before = await settingsUpdateTime();

  // Switch Azioni's subcategories on (80 + 20, valid), break the sum inside the group, then CLOSE it.
  await page.getByRole('button', { name: /^Apri sottocategorie di Azioni/ }).click();
  await page.locator('#toggle-equity').click();
  const firstSubPct = page.locator('input[id^="target-equity-sub-"][id$="-pct"]').first();
  await firstSubPct.fill(String(Number(await firstSubPct.inputValue()) - 10));
  await page.getByRole('button', { name: /^Chiudi sottocategorie di Azioni/ }).click();

  // Closed, the class row still says it: the sum is ON the row and in its name.
  await expect(page.getByRole('button', { name: /^Apri sottocategorie di Azioni \(sommano 90/ })).toBeVisible();
  await expect(page.locator('section[aria-label="Target per classe"]')).toContainText(
    /Le sottocategorie di Azioni sommano 90\s?% invece del 100\s?%/
  );

  // From ANOTHER tab: «Salva» brings the reader back to the field.
  await visibleTab(page, 'Preferenze').click();
  await page.locator('button:visible', { hasText: /^Salva$/ }).first().click();

  await expect(visibleTab(page, /^Allocazione/)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: /^Chiudi sottocategorie di Azioni/ })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.id ?? ''))
    .toMatch(/^target-equity-sub-\d+-pct$/);
  expect(await settingsUpdateTime()).toBe(before);

  await unsavedBar(page).getByRole('button', { name: 'Annulla modifiche' }).click();
  await expect(unsavedBar(page)).toHaveCount(0);
});

// «Ticker o ISIN» on a leaf of the targets (2026-12-02). «Salva» is fired WITHOUT moving the focus (a shortcut, a
// voice command): the field upper-cases on blur too, and a click would hide a save that does not. Seen red with
// `normalizeInstrumentCode` not called by the draft's save.
test('«Ticker o ISIN»: uno scritto male blocca «Salva», uno in minuscolo si salva in maiuscolo', async ({ page }) => {
  await openSettings(page);
  const before = await fetch(SETTINGS_DOC, { headers: OWNER });
  expect(before.ok).toBe(true);
  const { fields: savedFields, updateTime } = (await before.json()) as { fields: Record<string, unknown>; updateTime: string };
  const save = () => page.locator('button:visible', { hasText: /^Salva$/ }).first();

  try {
    await page.getByRole('button', { name: /^Apri sottocategorie di Azioni/ }).click();
    await page.locator('#toggle-equity').click();
    const code = page.getByRole('textbox', { name: 'Ticker o ISIN di World' });

    await code.fill('non un codice');
    await save().click();
    await expect(page.getByText('Ticker o ISIN non valido: lettere, cifre e . - = ^, al massimo 20 caratteri.').first()).toBeVisible();
    await expect(code).toBeFocused();
    expect(await settingsUpdateTime()).toBe(updateTime);

    await code.fill('alfa.mi');
    await expect(code).toHaveValue('alfa.mi');
    // Every value the field shows from here on, frame by frame: «Salva» rebuilds the form from a read.
    await page.evaluate(() => {
      const shown = ((window as unknown as { __shown: string[] }).__shown = [] as string[]);
      const tick = () => {
        const field = document.querySelector<HTMLInputElement>('input[aria-label="Ticker o ISIN di World"]');
        const value = field ? field.value : 'closed';
        if (shown[shown.length - 1] !== value) shown.push(value);
        requestAnimationFrame(tick);
      };
      tick();
    });
    await save().dispatchEvent('click');
    await expect(unsavedBar(page)).toHaveCount(0, { timeout: 15_000 });
    const stored = await fetch(SETTINGS_DOC, { headers: OWNER }).then((res) => res.text());
    expect(stored).toContain('"ALFA.MI"');
    // The group stays open, and the code saved never gives way to the one from before.
    await page.waitForTimeout(1_500);
    expect(await page.evaluate(() => (window as unknown as { __shown: string[] }).__shown)).toEqual(['alfa.mi', 'ALFA.MI']);

    await page.reload({ waitUntil: 'load' });
    await page.getByRole('button', { name: /^Apri sottocategorie di Azioni/ }).click({ timeout: 60_000 });
    // Opened on the cached document: still open once the fresh read has landed.
    await page.waitForTimeout(1_500);
    await expect(code).toHaveValue('ALFA.MI');
  } finally {
    // No update mask: the whole document is replaced by the one read before the save.
    const res = await fetch(SETTINGS_DOC, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: savedFields }) });
    expect(res.ok).toBe(true);
  }
});

// The form belongs to the account (2026-12-19). Seen red with the `key` taken off `SettingsForm`: the second account
// showed the 70 / 20 typed on the first, and «Salva» would have written them there.
test('cambiando conto le modifiche non salvate del primo non passano al secondo', async ({ page }) => {
  const OTHER = 'settings-second-account';
  const text = (value: string) => ({ stringValue: value });
  const map = (fields: Record<string, unknown>) => ({ mapValue: { fields } });
  const target = (value: number) => map({ targetPercentage: { integerValue: String(value) } });
  const plant = async (path: string, fields: Record<string, unknown>) => {
    const res = await fetch(`${FIRESTORE_DOCUMENTS}/${path}`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields }) });
    expect(res.ok).toBe(true);
  };
  const before = await settingsUpdateTime();

  try {
    await plant(`assetAllocationTargets/${OTHER}`, { userId: text(OTHER), targets: map({ equity: target(40), bonds: target(60) }) });
    await plant(`account-access/${OTHER}`, {
      ownerUid: text(OTHER),
      ownerEmail: text('bruno@example.com'),
      ownerDisplayName: text('Bruno Prova'),
      memberUids: { arrayValue: { values: [text('test-user-1')] } },
      members: { arrayValue: { values: [] } },
    });
    await openSettings(page);
    await page.locator('#equity').fill('70');
    await page.locator('#bonds').fill('20');
    await expect(unsavedBar(page)).toBeVisible();

    await page.locator('[data-sidebar="footer"] button').first().click();
    await page.getByRole('menuitem', { name: /Bruno/ }).click();

    await expect(page.locator('#equity')).toHaveValue('40');
    await expect(page.locator('#bonds')).toHaveValue('60');
    await expect(unsavedBar(page)).toHaveCount(0);
    expect(await settingsUpdateTime()).toBe(before);
  } finally {
    for (const collection of ['assetAllocationTargets', 'account-access']) {
      await fetch(`${FIRESTORE_DOCUMENTS}/${collection}/${OTHER}`, { method: 'DELETE', headers: OWNER });
    }
  }
});

// Seen red without the check in «Salva»: the read waits for the network, no word is said and the panels stay `inert`.
test('senza rete «Salva» lo dice e il modulo resta modificabile', async ({ page, context }) => {
  await openSettings(page);
  const before = await settingsUpdateTime();
  await page.locator('#equity').fill('70');
  await page.locator('#bonds').fill('20');
  await context.setOffline(true);
  await page.locator('button:visible', { hasText: /^Salva$/ }).first().click();

  await expect(page.getByText('Sei senza rete: le modifiche restano nel modulo, premi «Salva» quando la rete torna.')).toBeVisible();
  await page.locator('#equity').click();
  await expect(page.locator('#equity')).toBeFocused();
  await context.setOffline(false);
  expect(await settingsUpdateTime()).toBe(before);
});

test('una lettura fallita degli accessi non diventa «nessun accesso»', async ({ page }) => {
  // Positive control first: the members read works and the tile reads.
  await openSettings(page, 'condivisione');
  const tile = page.locator('section[aria-label="Condivisione account"]');
  // The count in the aside appears only once the read has come back.
  await expect(tile).toContainText(/\d+ access[oi]/);
  await expect(page.getByText('Condivisione account · lettura fallita')).toHaveCount(0);

  // The same page with the read cut.
  await page.route('**/api/account/members', (route) => route.abort());
  await openSettings(page, 'condivisione');
  const notice = page.getByRole('alert').filter({ hasText: 'Condivisione account · lettura fallita' });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('non vuol dire che non ce l');
  await expect(page.getByText('Nessun accesso condiviso')).toHaveCount(0);

  // And it recovers in place once the read works again.
  await page.unroute('**/api/account/members');
  await notice.getByRole('button', { name: 'Riprova' }).click();
  await expect(page.locator('section[aria-label="Condivisione account"]')).toBeVisible();
});

// Impostazioni › Spese: the left column's last tile (Ruoli 50/30/20) ends with the single import cell beside it
// (owner, 2026-11-23). The import cell is stretched by a style tag and `forceColumnTaller` proves it is
// the taller before anything is measured. Seen red with the class off Ruoli 50/30/20's cell.
test('Spese: the left column ends where the import tile ends', async ({ page }) => {
  await openSettings(page, 'spese');
  const scope = page.locator('#settings-tab-pill-panel-spese');

  const undo = await forceColumnTaller(page, scope, 1);
  await expectColumnsEndTogether(page, scope, 'Spese, import più alto');
  await undo();
});

// Impostazioni › Preferenze › «Email periodiche» (2026-11-28): two periods and, since 2026-11-29, the
// spending review, each email of the 1st about the period just closed. The yearly switch saved reaches the
// document; the three removed rows are gone.
test('Email periodiche: «Annuale» salvato arriva al documento, e non c\'è nessun altro periodo', async ({ page }) => {
  await openSettings(page, 'generale');
  const emails = page.locator('section[aria-label="Email periodiche"]');
  await expect(emails.getByRole('switch')).toHaveCount(3);
  await expect(emails.getByRole('switch', { name: 'Mensile' })).toBeVisible();
  for (const gone of [/Trimestrale/i, /Semestrale/i, /Budget/i]) {
    await expect(emails.getByText(gone)).toHaveCount(0);
  }

  const yearly = emails.getByRole('switch', { name: 'Annuale' });
  const initially = (await yearly.getAttribute('aria-checked')) === 'true';
  // The whole document, read before the save: a page «Salva» rewrites every field and drops the seed's
  // sub-targets of a disabled group, which the other specs of this worker read.
  const before = await fetch(SETTINGS_DOC, { headers: OWNER });
  expect(before.ok).toBe(true);
  const savedFields = ((await before.json()) as { fields: Record<string, unknown> }).fields;

  try {
    await yearly.click();
    await page.locator('button:visible', { hasText: /^Salva$/ }).first().click();
    await expect(unsavedBar(page)).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(() => settingsBoolean('yearlyEmailEnabled')).toBe(!initially);
  } finally {
    // No update mask: the whole document is replaced by the one read before the save.
    const res = await fetch(SETTINGS_DOC, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: savedFields }) });
    expect(res.ok).toBe(true);
  }
});

// «Revisione delle spese» (2026-11-29): its own switch, saved through «Salva» like the other two.
test('Email periodiche: «Revisione delle spese» salvata arriva al documento', async ({ page }) => {
  await openSettings(page, 'generale');
  const review = page.locator('section[aria-label="Email periodiche"]').getByRole('switch', { name: 'Revisione delle spese' });
  const initially = (await review.getAttribute('aria-checked')) === 'true';
  const before = await fetch(SETTINGS_DOC, { headers: OWNER });
  expect(before.ok).toBe(true);
  const savedFields = ((await before.json()) as { fields: Record<string, unknown> }).fields;

  try {
    await review.click();
    await page.locator('button:visible', { hasText: /^Salva$/ }).first().click();
    await expect(unsavedBar(page)).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(() => settingsBoolean('spendingReviewEmailEnabled')).toBe(!initially);
  } finally {
    // No update mask: the whole document is replaced by the one read before the save.
    const res = await fetch(SETTINGS_DOC, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: savedFields }) });
    expect(res.ok).toBe(true);
  }
});

test('«Installa l\'app»: l\'offerta del browser è trattenuta, la tessera la usa a una pressione sola', async ({ page }) => {
  // Only the offer this test makes reaches the app: a browser's own one, between it and the press,
  // would take the counting offer's place.
  await page.addInitScript(() => {
    window.addEventListener('beforeinstallprompt', (event) => event.isTrusted && event.stopImmediatePropagation(), true);
  });
  await page.goto('/dashboard', { waitUntil: 'load' });
  // The account's footer is what says the session is there and the shell hydrated.
  const account = page.locator('[data-sidebar="footer"] button');
  await expect(account).toContainText('test@example.com', { timeout: 60_000 });

  // The offer as Chromium makes it, before the tile exists: the document's script must hold it.
  const held = await page.evaluate(() => {
    const counter = window as unknown as { installPrompts: number };
    counter.installPrompts = 0;
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {
        counter.installPrompts += 1;
      },
      userChoice: Promise.resolve({ outcome: 'dismissed' }),
    });
    window.dispatchEvent(offer);
    return offer.defaultPrevented;
  });
  expect(held).toBe(true);

  // Client navigation: the same document, so the parked offer is still there.
  await account.click();
  await page.getByRole('menuitem', { name: 'Impostazioni' }).click();
  await expect(page).toHaveURL(/\/dashboard\/settings/, { timeout: 60_000 });
  await visibleTab(page, 'Aspetto').click();

  const tile = page.locator('#settings-tab-pill-panel-aspetto section').filter({ has: page.getByRole('heading', { name: 'App', exact: true }) });
  const install = tile.getByRole('button', { name: 'Installa l\'app' });
  await expect(install).toBeVisible({ timeout: 30_000 });
  const prompts = () => page.evaluate(() => (window as unknown as { installPrompts: number }).installPrompts);
  expect(await prompts()).toBe(0);
  await install.click();
  await expect(install).toHaveCount(0);
  expect(await prompts()).toBe(1);

  // Without an offer (the one above is cleared by hand): the browser's line.
  await openSettings(page, 'aspetto');
  await page.evaluate(() => {
    (window as unknown as Record<string, unknown>).__nwtInstallPrompt = null;
    window.dispatchEvent(new Event('nwt:installprompt'));
  });
  await expect(tile).toContainText('Dal menu del browser scegli «Installa app»');
  await expect(tile.getByRole('button')).toHaveCount(0);
});

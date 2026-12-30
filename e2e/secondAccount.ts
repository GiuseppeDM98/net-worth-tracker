/**
 * A second account shared with the base one (`test@example.com`), for the specs that switch between the two
 * (2026-12-19). A helper, not a spec: no project collects it. «Bruno Prova» holds one fund worth 120.000 €, an
 * allocation of 100% equity and nothing else; `removeSecondAccount` deletes the three documents and the two the
 * app computes for it when it is opened.
 */
import { expect, type Page } from '@playwright/test';
import { FIRESTORE_DOCUMENTS } from './emulator';

export const SECOND_ACCOUNT = 'e2e-second-account';

const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const text = (value: string) => ({ stringValue: value });
const number = (value: number) => ({ doubleValue: value });
const map = (fields: Record<string, unknown>) => ({ mapValue: { fields } });
const DATE = { timestampValue: '2026-01-01T12:00:00Z' };

const DOCUMENTS: Record<string, Record<string, unknown>> = {
  [`assetAllocationTargets/${SECOND_ACCOUNT}`]: { userId: text(SECOND_ACCOUNT), targets: map({ equity: map({ targetPercentage: number(100) }) }) },
  [`assets/${SECOND_ACCOUNT}-etf`]: {
    userId: text(SECOND_ACCOUNT), ticker: text('ALFA.MI'), name: text('Fondo Alfa'), type: text('etf'), assetClass: text('equity'), currency: text('EUR'),
    quantity: number(1000), averageCost: number(100), currentPrice: number(120), lastPriceUpdate: DATE, createdAt: DATE, updatedAt: DATE,
  },
  [`account-access/${SECOND_ACCOUNT}`]: {
    ownerUid: text(SECOND_ACCOUNT),
    ownerEmail: text('bruno@example.com'),
    ownerDisplayName: text('Bruno Prova'),
    memberUids: { arrayValue: { values: [text('test-user-1')] } },
    members: { arrayValue: { values: [] } },
  },
};

export async function plantSecondAccount(): Promise<void> {
  for (const [path, fields] of Object.entries(DOCUMENTS)) {
    const res = await fetch(`${FIRESTORE_DOCUMENTS}/${path}`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields }) });
    expect(res.ok).toBe(true);
  }
}

export async function removeSecondAccount(): Promise<void> {
  const computed = [`performance-cache/${SECOND_ACCOUNT}`, `dashboardOverviewSummaries/${SECOND_ACCOUNT}`, `storicoSummaries/${SECOND_ACCOUNT}`, `analisiSummaries/${SECOND_ACCOUNT}`];
  for (const path of [...Object.keys(DOCUMENTS), ...computed]) {
    const res = await fetch(`${FIRESTORE_DOCUMENTS}/${path}`, { method: 'DELETE', headers: OWNER });
    expect(res.ok).toBe(true);
  }
}

/** The sidebar's menu, at 1440: the reader's own account is its first item. */
const openAccountMenu = (page: Page) => page.locator('[data-sidebar="footer"] button').first().click();

export async function switchToSecondAccount(page: Page): Promise<void> {
  await openAccountMenu(page);
  await page.getByRole('menuitem', { name: /Bruno/ }).click();
  await expect(page.getByRole('menuitem')).toHaveCount(0);
}

export async function switchToOwnAccount(page: Page): Promise<void> {
  await openAccountMenu(page);
  await page.getByRole('menuitem').first().click();
  await expect(page.getByRole('menuitem')).toHaveCount(0);
}

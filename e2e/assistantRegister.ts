/**
 * Assistente › Registra in a browser, shared by its two specs (1440 and 390; 2026-11,
 * doc/guide/e2e-playwright.md § Browser-Driven E2E). A helper, not a spec: no project collects it.
 *
 * THE STREAM IS ALWAYS FAKED (`installFakeStream`): `dev:e2e` loads `.env.local`, so the real key
 * makes the composer usable — it is never what answers. The fake does what the route does around
 * the model: it writes the thread and the two messages in the emulator (Admin SDK), then answers
 * the SSE body — `meta` with the thread, `route` with the router's reading (a registration by
 * default, 2026-11-12: the page is only a chat and every message goes as `mode: 'auto'`),
 * `register` with a summary of 4 rows read, one `text` with the answer, `done` with the id of
 * the assistant message it wrote and, as the route's, the saved text and the next questions
 * (2026-11-25: the ```assistant-followups tail is cut off the saved text outside Registra). So the
 * card's PATCH and the thread's reload go through the REAL routes against real documents.
 *
 * The fixture lives on the base account (`test@example.com`) under ids prefixed `e2e-reg-`, absent
 * from the seed: the categories «Cibo» › «Spesa» (variable) and «Salute» › «Farmacia» (fixed), the
 * cash account «Conto principale» as the default of both directions, and a decoy row whose note
 * says «ornitorinco» that no test may touch. `removeFixture` deletes it all and puts the settings'
 * two default fields back as they were.
 *
 * The trades (2026-11-30): the ledger's meta document `assetTransactionsMeta/{UID}` when absent (removed
 * at the end only if planted here), and «Azione Alfa» (ALFA.MI, EUR, 10 units held through a baseline
 * trade). `resetFixture` deletes every trade but the baseline, the instruments a card created
 * (ticker `E2E…`) and puts Alfa back at 10. The specs route the quote and the rate: no test reaches
 * Yahoo or Frankfurter.
 *
 * The yearly budget review's invites (2026-12-17): a `FakeAnswer` may carry the review's table (`budgetReview`,
 * stored on the answer and sent with `done`) and `beforeAnswer`, what the route does before `done` — marking the
 * year on `budgets/{UID}`. `plantReviewBudgets` writes two budgets on the fixture's categories, the year not
 * reviewed; the specs delete the document themselves.
 */

import { expect, type Page } from '@playwright/test';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

export const UID = 'test-user-1';
export const ACCOUNT_ID = 'e2e-reg-account';
export const ACCOUNT_START = 5000;
export const FOOD_ID = 'e2e-reg-cibo';
export const FOOD_SUB_ID = 'e2e-reg-spesa';
export const HEALTH_ID = 'e2e-reg-salute';
export const HEALTH_SUB_ID = 'e2e-reg-farmacia';
export const THREAD_ID = 'e2e-reg-thread';
export const DECOY_ID = 'e2e-reg-decoy';
export const ALFA_ID = 'e2e-reg-alfa';
export const ALFA_START = 10;
/** The ticker prefix of an instrument a card creates in a spec: the reset finds and removes it. */
export const CREATED_TICKER_PREFIX = 'E2E';
const DECOY = { type: 'variable', categoryId: FOOD_ID, categoryName: 'Cibo', amount: -7, notes: 'ornitorinco' };

export async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return getFirestore(app);
}

type Db = Awaited<ReturnType<typeof admin>>;

/** The Italian calendar day of an instant, as `YYYY-MM-DD` (a spec cannot import `lib/`). */
export function italyDateIso(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(date);
}

/** `days` after (or before) the Italian today, at noon UTC so the day is the same in every zone. */
export function italyDayOffsetIso(days: number): string {
  const [year, month, day] = italyDateIso(new Date()).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days, 12)).toISOString().slice(0, 10);
}

/** A day of the month before the Italian current one (the 15th unless asked). */
export function previousMonthFifteenthIso(day = 15): string {
  const [year, month] = italyDateIso(new Date()).split('-').map(Number);
  return new Date(Date.UTC(year, month - 2, day, 12)).toISOString().slice(0, 10);
}

let settingsBefore: { debit: unknown; credit: unknown } | null = null;
let plantedMeta = false;

/** Plants the categories, the account, its two default roles and the decoy row. */
export async function plantFixture(): Promise<void> {
  const db = await admin();
  const now = new Date();
  const settingsRef = db.collection('assetAllocationTargets').doc(UID);
  const settings = (await settingsRef.get()).data() ?? {};
  // Read once: a second spec file's `beforeAll` must not record this fixture's own values as «before».
  if (settings.defaultDebitCashAssetId !== ACCOUNT_ID) {
    settingsBefore = { debit: settings.defaultDebitCashAssetId, credit: settings.defaultCreditCashAssetId };
  }
  await db.collection('expenseCategories').doc(FOOD_ID).set({ userId: UID, name: 'Cibo', type: 'variable', subCategories: [{ id: FOOD_SUB_ID, name: 'Spesa' }], createdAt: now, updatedAt: now });
  await db.collection('expenseCategories').doc(HEALTH_ID).set({ userId: UID, name: 'Salute', type: 'fixed', subCategories: [{ id: HEALTH_SUB_ID, name: 'Farmacia' }], createdAt: now, updatedAt: now });
  await db.collection('assets').doc(ACCOUNT_ID).set({
    userId: UID, ticker: 'CASH', name: 'Conto principale', type: 'cash', assetClass: 'cash', currency: 'EUR',
    quantity: ACCOUNT_START, currentPrice: 1, subCategory: 'Conto Corrente', lastPriceUpdate: now, createdAt: now, updatedAt: now,
  });
  await settingsRef.set({ defaultDebitCashAssetId: ACCOUNT_ID, defaultCreditCashAssetId: ACCOUNT_ID }, { merge: true });
  await db.collection('expenses').doc(DECOY_ID).set({ ...DECOY, userId: UID, currency: 'EUR', date: now, createdAt: now, updatedAt: now });
  // The ledger, so a trade card can write (the precedent: e2e/assets.trade-fee.spec.ts).
  const metaRef = db.collection('assetTransactionsMeta').doc(UID);
  if (!(await metaRef.get()).exists) {
    plantedMeta = true;
    await metaRef.set({ userId: UID, migratedAt: now, baselineDate: new Date(2025, 0, 1), migratedAssetCount: 0, createdAt: now, updatedAt: now });
  }
  await db.collection('assets').doc(ALFA_ID).set({
    userId: UID, ticker: 'ALFA.MI', name: 'Azione Alfa', type: 'stock', assetClass: 'equity', currency: 'EUR',
    quantity: ALFA_START, averageCost: 50, averageCostEur: 50, currentPrice: 50, isLiquid: true, autoUpdatePrice: false,
    taxRate: 26, allocationRole: 'tradable', lastPriceUpdate: now, createdAt: now, updatedAt: now,
  });
  await db.collection('assetTransactions').doc(`${ALFA_ID}-baseline`).set({
    userId: UID, assetId: ALFA_ID, type: 'buy', date: new Date(2026, 0, 2, 12), quantity: ALFA_START,
    pricePerUnit: 50, priceEur: 50, isBaseline: true, createdAt: now, updatedAt: now,
  });
}

/** The trades a card wrote: every trade of Alfa and of the created instruments but the planted baseline. */
export async function writtenTrades(db: Db) {
  const created = new Set((await createdInstruments(db)).map((doc) => doc.id));
  const snap = await db.collection('assetTransactions').where('userId', '==', UID).get();
  return snap.docs.filter((doc) => {
    const assetId = String(doc.data().assetId);
    return !doc.data().isBaseline && (assetId === ALFA_ID || created.has(assetId) || createdIds.has(assetId));
  });
}

/** The instruments a card created in a spec (ticker `E2E…`). */
export async function createdInstruments(db: Db) {
  const snap = await db.collection('assets').where('userId', '==', UID).get();
  return snap.docs.filter((doc) => String(doc.data().ticker ?? '').startsWith(CREATED_TICKER_PREFIX));
}
const createdIds = new Set<string>();

/** Every trade of Alfa and of the created instruments but the baseline, the created instruments, Alfa back at its start. */
async function resetTrades(db: Db): Promise<void> {
  for (const doc of await createdInstruments(db)) createdIds.add(doc.id);
  const batch = db.batch();
  for (const trade of await writtenTrades(db)) batch.delete(trade.ref);
  for (const doc of await createdInstruments(db)) batch.delete(doc.ref);
  batch.update(db.collection('assets').doc(ALFA_ID), { quantity: ALFA_START, averageCost: 50, averageCostEur: 50 });
  await batch.commit();
}

/** The rows the tests wrote: every expense of the account in one of the fixture's categories, the planted ones (decoy, fillers) apart. */
export async function writtenRows(db: Db) {
  const snap = await db.collection('expenses').where('userId', '==', UID).get();
  return snap.docs.filter((doc) => String(doc.data().categoryId ?? '').startsWith('e2e-reg-') && !doc.id.startsWith('e2e-reg-'));
}

/** `count` rows on one day, ids `e2e-reg-filler-N`: what pushes another row past a list's first page. */
export async function plantFillers(dateIso: string, count: number): Promise<void> {
  const db = await admin();
  const now = new Date();
  const batch = db.batch();
  for (let index = 0; index < count; index += 1) {
    batch.set(db.collection('expenses').doc(`e2e-reg-filler-${index}`), {
      userId: UID, type: 'variable', categoryId: FOOD_ID, categoryName: 'Cibo', amount: -1, currency: 'EUR', notes: `riempitivo ${index + 1}`,
      date: new Date(`${dateIso}T12:00:00Z`), createdAt: now, updatedAt: now,
    });
  }
  await batch.commit();
}

async function removeFillers(db: Db): Promise<void> {
  const snap = await db.collection('expenses').where('userId', '==', UID).get();
  const batch = db.batch();
  snap.docs.filter((doc) => doc.id.startsWith('e2e-reg-filler-')).forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
}

async function deleteThread(db: Db): Promise<void> {
  const thread = db.collection('assistantThreads').doc(THREAD_ID);
  const messages = await thread.collection('messages').get();
  const batch = db.batch();
  messages.docs.forEach((doc) => batch.delete(doc.ref));
  batch.delete(thread);
  await batch.commit();
}

/** Before each test: no row written, the account at its start, no register thread. */
export async function resetFixture(): Promise<void> {
  const db = await admin();
  const batch = db.batch();
  for (const row of await writtenRows(db)) batch.delete(row.ref);
  batch.update(db.collection('assets').doc(ACCOUNT_ID), { quantity: ACCOUNT_START });
  await batch.commit();
  await resetTrades(db);
  await removeFillers(db);
  await deleteThread(db);
}

export async function removeFixture(): Promise<void> {
  const db = await admin();
  const { FieldValue } = await import('firebase-admin/firestore');
  await resetFixture();
  const batch = db.batch();
  batch.delete(db.collection('expenseCategories').doc(FOOD_ID));
  batch.delete(db.collection('expenseCategories').doc(HEALTH_ID));
  batch.delete(db.collection('assets').doc(ACCOUNT_ID));
  batch.delete(db.collection('expenses').doc(DECOY_ID));
  batch.delete(db.collection('assets').doc(ALFA_ID));
  batch.delete(db.collection('assetTransactions').doc(`${ALFA_ID}-baseline`));
  if (plantedMeta) batch.delete(db.collection('assetTransactionsMeta').doc(UID));
  if (settingsBefore) {
    batch.set(
      db.collection('assetAllocationTargets').doc(UID),
      {
        defaultDebitCashAssetId: settingsBefore.debit ?? FieldValue.delete(),
        defaultCreditCashAssetId: settingsBefore.credit ?? FieldValue.delete(),
      },
      { merge: true },
    );
  }
  await batch.commit();
}

/** The decoy row as the fixture wrote it: no test changed, moved or removed it. */
export async function expectDecoyUntouched(): Promise<void> {
  const db = await admin();
  const decoy = await db.collection('expenses').doc(DECOY_ID).get();
  expect(decoy.exists, 'the decoy row «ornitorinco» is still there').toBe(true);
  expect(decoy.data()).toMatchObject(DECOY);
}

export async function quantityOf(db: Db, assetId: string): Promise<number> {
  return (await db.collection('assets').doc(assetId).get()).data()!.quantity as number;
}

export interface ProposedRow {
  kind?: 'expense' | 'income';
  type?: 'fixed' | 'variable' | 'income';
  amount: number;
  dateIso?: string;
  categoryId?: string;
  subCategoryId?: string;
  note?: string;
  reason?: string;
}

/** An ```expense-proposal block as the model writes it, on the fixture's ids. */
export function proposalBlock(row: ProposedRow): string {
  const proposal = {
    kind: row.kind ?? 'expense',
    type: row.type ?? 'variable',
    amount: row.amount,
    dateIso: row.dateIso ?? italyDateIso(new Date()),
    categoryId: row.categoryId ?? FOOD_ID,
    subCategoryId: row.subCategoryId ?? FOOD_SUB_ID,
    ...(row.note ? { note: row.note } : {}),
    reason: row.reason ?? 'Come le ultime spese al supermercato.',
  };
  return ['```expense-proposal', JSON.stringify(proposal), '```'].join('\n');
}

/** A ```trade-proposal block as the model writes it (2026-11-30), the day today unless given. */
export function tradeBlock(proposal: Record<string, unknown>): string {
  return ['```trade-proposal', JSON.stringify({ dateIso: italyDateIso(new Date()), reason: 'Lo strumento è nel blocco STRUMENTI.', ...proposal }), '```'].join('\n');
}

/** An ```asset-proposal block as the model writes it (2026-12-01): an account, a property, a pension fund or a loan. */
export function assetBlock(proposal: Record<string, unknown>): string {
  return ['```asset-proposal', JSON.stringify({ reason: 'Non è fra i tuoi conti e immobili.', ...proposal }), '```'].join('\n');
}

/**
 * The assets of the fixture's user whose name is in `names`, deleted (2026-12-01): a card creates them
 * with a new id at every run, and one left behind would make the next run a duplicate.
 */
export async function removeCreatedAssets(names: string[]): Promise<void> {
  const db = await admin();
  const snap = await db.collection('assets').where('userId', '==', UID).get();
  const batch = db.batch();
  snap.docs.filter((doc) => names.includes(String(doc.data().name ?? ''))).forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
}

/**
 * Routes the quote service and the ECB rate (2026-11-30): a ticker in `quotes` answers its price and
 * currency, any other one no quote; the rate is a fixed 0,9 € per unit. No test reaches Yahoo or Frankfurter.
 */
export async function routeQuotesAndRates(page: Page, quotes: Record<string, { price: number; currency: string }> = {}): Promise<void> {
  await page.route('**/api/prices/quote?*', async (route) => {
    const ticker = new URL(route.request().url()).searchParams.get('ticker') ?? '';
    const quote = quotes[ticker];
    if (!quote) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ticker, ...quote }) });
  });
  await page.route('**/api/fx/rate?*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rate: 0.9, isLatest: false }) }),
  );
}

let messageSerial = 0;

/** How the router read a message, as the `route` event carries it and the route stores it on the answer. */
export interface FakeReading {
  route: { intent: string; period: Record<string, unknown>; webSearch: boolean; confidence: number };
  source: 'router' | 'override' | 'carried' | 'fallback';
}
export const REGISTER_READING: FakeReading = {
  route: { intent: 'register', period: { kind: 'none' }, webSearch: false, confidence: 0.95 },
  source: 'router',
};
// The intents are the modes' own names (lib/utils/assistantRoute.ts).
const modeOf = (reading: FakeReading | null) => reading?.route.intent ?? 'register';

// The tail of an answer, as `BLOCK` in lib/utils/assistantAnswerTail.ts reads it (a helper cannot import `lib/`).
const FOLLOW_UPS_BLOCK = new RegExp('(?:^|\\n)```assistant-followups[ \\t]*\\n([\\s\\S]*?)\\n?```[ \\t]*(?=\\n|$)');

/** The text the route saves: the tail block cut out, Registra's text as it came. */
export function withoutTail(text: string, mode: string): string {
  if (mode === 'register') return text;
  const match = FOLLOW_UPS_BLOCK.exec(text);
  return match ? (text.slice(0, match.index) + text.slice(match.index + match[0].length)).trim() : text;
}

/** The block the model writes after an answer, holding its next questions. */
export function followUpsBlock(followUps: string[]): string {
  return ['```assistant-followups', JSON.stringify(followUps), '```'].join('\n');
}

/**
 * Writes the thread and one exchange in it, as the route does; returns the assistant message's id.
 * The answer stores `routeReading` like the route; `reading: null` plants a message saved before
 * the router (no reading, the register mode). Outside Registra the text is stored without its
 * tail block and `followUps` on the message, as the route stores them. `extra` is spread on the assistant message
 * (the yearly budget review's `budgetReview` table, 2026-12-17).
 */
export async function plantExchange(
  userContent: string,
  assistantContent: string,
  reading: FakeReading | null = REGISTER_READING,
  followUps: string[] = [],
  extra: Record<string, unknown> = {},
): Promise<string> {
  const db = await admin();
  const now = new Date();
  messageSerial += 1;
  const thread = db.collection('assistantThreads').doc(THREAD_ID);
  const messages = await thread.collection('messages').get();
  await thread.set(
    {
      userId: UID, title: 'Registrazioni · e2e', mode: 'register', pinnedMonth: null,
      ...(messages.empty ? { createdAt: now } : {}),
      updatedAt: now, lastMessagePreview: userContent, messageCount: messages.size + 2,
    },
    { merge: true },
  );
  const assistantId = `e2e-reg-msg-${messageSerial}`;
  const mode = modeOf(reading);
  await thread.collection('messages').doc(`e2e-reg-user-${messageSerial}`).set({ userId: UID, role: 'user', content: userContent, mode, monthContext: null, webSearchUsed: false, createdAt: new Date(now.getTime() - 1000) });
  await thread.collection('messages').doc(assistantId).set({
    userId: UID, role: 'assistant', content: withoutTail(assistantContent, mode), mode, monthContext: null, webSearchUsed: false, createdAt: now,
    ...(reading ? { routeReading: reading } : {}),
    ...(followUps.length && mode !== 'register' ? { followUps } : {}),
    ...extra,
  });
  return assistantId;
}

export interface StreamRecorder {
  /** Every body the page posted to the stream route. */
  requests: {
    mode: string; prompt: string; threadId?: string; month?: unknown; year?: unknown;
    route?: { intent: string; period: Record<string, unknown>; webSearch: boolean }; routeCarried?: boolean;
  }[];
  /** The ids of the assistant messages the fake wrote, in order. */
  messageIds: string[];
}

/** An answer of the fake: its text, how the router read it, its next questions, the statuses before it. */
export interface FakeAnswer {
  text: string;
  reading: FakeReading;
  /** Written as the model writes them, a tail block after the text (unless the text holds one). */
  followUps?: string[];
  /** `status` events sent before the text ('searching', 'writing', 'saving'). */
  statuses?: string[];
  /** The yearly budget review's table, stored on the answer and carried by `done` as the route does. */
  budgetReview?: unknown;
  /** What the real server does before `done` leaves — for a review, marking the year on `budgets/{uid}`. */
  beforeAnswer?: () => Promise<void>;
}

/**
 * Fakes the stream route: `reply` turns the user's prompt into the assistant's answer — a text,
 * read as a registration, or a `FakeAnswer`. A request that carries a `route` (the chooser's
 * «Rileggi», a question card's answer) is read as that route, as the server does. Installed
 * BEFORE the first message is sent; no request ever reaches the model.
 */
export async function installFakeStream(
  page: Page,
  reply: (prompt: string, body: StreamRecorder['requests'][number]) => string | FakeAnswer,
): Promise<StreamRecorder> {
  const recorder: StreamRecorder = { requests: [], messageIds: [] };
  await page.route('**/api/ai/assistant/stream', async (route) => {
    const body = route.request().postDataJSON() as StreamRecorder['requests'][number];
    recorder.requests.push(body);
    const answer = reply(body.prompt, body);
    const followUps = typeof answer === 'string' ? [] : answer.followUps ?? [];
    const written = typeof answer === 'string' ? answer : answer.text;
    const content = followUps.length && !FOLLOW_UPS_BLOCK.test(written) ? `${written}\n\n${followUpsBlock(followUps)}` : written;
    const reading: FakeReading = body.route
      ? { route: { ...body.route, confidence: 1 }, source: body.routeCarried ? 'carried' : 'override' }
      : typeof answer === 'string' ? REGISTER_READING : answer.reading;
    const budgetReview = typeof answer === 'string' ? undefined : answer.budgetReview;
    const messageId = await plantExchange(body.prompt, content, reading, followUps, budgetReview ? { budgetReview } : {});
    recorder.messageIds.push(messageId);
    if (typeof answer !== 'string' && answer.beforeAnswer) await answer.beforeAnswer();
    const mode = modeOf(reading);
    const statuses = typeof answer === 'string' ? [] : answer.statuses ?? [];
    const events = [
      { type: 'meta', threadId: THREAD_ID, title: 'Registrazioni · e2e' },
      { type: 'route', reading },
      {
        type: 'register',
        summary: {
          accounts: [{ id: ACCOUNT_ID, name: 'Conto principale', balance: ACCOUNT_START, roles: ['addebito', 'accredito'] }],
          categories: 5, costCentersEnabled: false, membersEnabled: false, recent: { rows: 4, cut: 0 },
        },
      },
      ...statuses.map((status) => ({ type: 'status', status })),
      { type: 'text', text: content },
      {
        type: 'done', threadId: THREAD_ID, messageId, webSearchUsed: false,
        content: withoutTail(content, mode), followUps: mode === 'register' ? [] : followUps,
        ...(budgetReview ? { budgetReview } : {}),
      },
    ];
    await route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
      body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''),
    });
  });
  return recorder;
}

export const composer = (page: Page) => page.getByRole('textbox', { name: "Scrivi un messaggio all'assistente" });
export const card = (page: Page, key: string) => page.locator(`[data-proposal="${key}"]`);

/** Opens the Assistente and waits for a usable composer — which needs the key in `.env.local`. */
export async function openAssistant(page: Page, query = ''): Promise<void> {
  // Never 'load': a chunk a test holds back (`holdChunks`) keeps it from firing when the idle preload asks for it first.
  await page.goto(`/dashboard/assistant${query}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 60_000 });
  await expect(
    composer(page),
    'the composer is on screen: the dev:e2e server needs ANTHROPIC_API_KEY in .env.local (doc/guide/e2e-playwright.md) — the stream itself is faked',
  ).toBeVisible({ timeout: 60_000 });
}

/** Types a sentence and sends it. */
export async function send(page: Page, sentence: string): Promise<void> {
  await composer(page).fill(sentence);
  await page.getByRole('button', { name: 'Invia messaggio' }).click();
}

/** The PATCH that saves a card's outcome on its message. */
export const outcomeSaved = (page: Page) =>
  page.waitForResponse((response) => response.request().method() === 'PATCH' && /\/api\/ai\/assistant\/threads\/[^/]+\/messages\//.test(response.url()));

/** The outcomes stored on an assistant message of the register thread. */
export async function storedProposals(messageId: string): Promise<Record<string, { status: string; writtenIds?: string[] }>> {
  const db = await admin();
  const doc = await db.collection('assistantThreads').doc(THREAD_ID).collection('messages').doc(messageId).get();
  return (doc.data()?.proposals ?? {}) as Record<string, { status: string; writtenIds?: string[] }>;
}

/** An ```expense-proposal block of any kind (2026-11: transfer, debt, series, fee, new categories), written as given. */
export function rawProposalBlock(proposal: Record<string, unknown>): string {
  return ['```expense-proposal', JSON.stringify({ dateIso: italyDateIso(new Date()), reason: 'Come dici tu.', ...proposal }), '```'].join('\n');
}

/** An ```assistant-question block: ONE question object, as the model writes it. */
export function questionBlock(question: { id: string; text: string; options: { value: string; label: string }[]; allowOther?: boolean }): string {
  return ['```assistant-question', JSON.stringify({ kind: 'single', allowOther: true, ...question }), '```'].join('\n');
}

/** The question card of a block, by its question id. */
export const questionCard = (page: Page, questionId: string) => page.locator(`[data-question-card="${questionId}"]`);

// ─── The yearly budget review's invites (2026-12-17, doc/guide/revisione-budget.md § Gli inviti) ───

export const REVIEW_FOOD_ITEM = 'e2e-rev-cibo';
export const REVIEW_HEALTH_ITEM = 'e2e-rev-salute';
/** How the router reads the invite's message: the route the page sends with it, carried as the server stores it. */
export const REVIEW_READING: FakeReading = {
  route: { intent: 'budget_review', period: { kind: 'year', year: 2025 }, webSearch: false, confidence: 1 },
  source: 'override',
};
/** A review of 2025 as the server stores it: two changes, on the two planted budgets, by code. */
export const REVIEW_TABLE = {
  year: 2025,
  verdict: 'Nel 2025 due budget su due chiedono un altro importo.',
  closing: [],
  cards: [
    {
      ref: 'b1', kind: 'change', label: 'Cibo', period: 'monthly', target: 460, move: 'Da 400 € a 460 € al mese',
      reason: 'Hai speso più di 400 € in 8 mesi su 12.', itemId: REVIEW_FOOD_ITEM, currentAmount: 400, direction: 'raise',
    },
    {
      ref: 'b2', kind: 'change', label: 'Salute', period: 'monthly', target: 80, move: 'Da 100 € a 80 € al mese',
      reason: 'Non hai mai superato 80 € in un mese.', itemId: REVIEW_HEALTH_ITEM, currentAmount: 100, direction: 'lower',
    },
  ],
};

/**
 * `budgets/{UID}` with two monthly category budgets (Cibo 400 €, Salute 100 €) and a 1000 € ceiling, the closed
 * year NOT reviewed: the invites' state between 4 January and the end of February.
 */
export async function plantReviewBudgets(): Promise<void> {
  const db = await admin();
  await db.collection('budgets').doc(UID).set({
    userId: UID,
    overallMonthlyAmount: 1000,
    alertsEnabled: true,
    items: [
      { id: REVIEW_FOOD_ITEM, kind: 'expense', scope: 'category', period: 'monthly', categoryId: FOOD_ID, categoryName: 'Cibo', amount: 400, order: 0 },
      { id: REVIEW_HEALTH_ITEM, kind: 'expense', scope: 'category', period: 'monthly', categoryId: HEALTH_ID, categoryName: 'Salute', amount: 100, order: 1 },
    ],
    updatedAt: new Date(),
  });
}

export async function removeReviewBudgets(): Promise<void> {
  const db = await admin();
  await db.collection('budgets').doc(UID).delete();
}

/** What the real route does before `done` of a review: the year marked on `budgets/{UID}`. */
export async function markReviewed(year = 2025): Promise<void> {
  const db = await admin();
  await db.collection('budgets').doc(UID).set({ userId: UID, reviewedYear: year, updatedAt: new Date() }, { merge: true });
}

/** The stored budgets: the items' amounts by id and `reviewedYear`. */
export async function storedBudgets(): Promise<{ amounts: Record<string, number>; reviewedYear: unknown }> {
  const db = await admin();
  const data = (await db.collection('budgets').doc(UID).get()).data() ?? {};
  const items = (data.items ?? []) as { id: string; amount: number }[];
  return { amounts: Object.fromEntries(items.map((item) => [item.id, item.amount])), reviewedYear: data.reviewedYear };
}

/** The review's answer as the fake stream gives it: the table, the year marked before `done`. */
export const reviewAnswer = (): FakeAnswer => ({
  text: 'Nel 2025 due budget su due chiedono un altro importo.',
  reading: REVIEW_READING,
  budgetReview: REVIEW_TABLE,
  beforeAnswer: () => markReviewed(2025),
});

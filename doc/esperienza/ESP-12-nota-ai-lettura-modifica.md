# ESP-12 — The AI's note, read and changed: the client's read, edit · remove · restore, the shared reading and its dialog

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-10 (C12 the sentences), ESP-11 (C13
> `MonthNote`, C14 the store, and `describeMarketFact` / `describeMarketFactSource`, which ESP-11 adds to
> `lib/utils/monthNoteNarrative.ts`). Feeds ESP-13 (Hall of Fame) and ESP-14 (Storico), which mount what this spec builds
> and are independent of each other. Adds contracts C16 (`lib/utils/monthNoteView.ts`), C17
> (`lib/hooks/useMonthNotes.ts`), C18 (`components/month-notes/MonthNoteDialog.tsx`). Written on 2026-12-05; every
> `file:line` is cited @ a17ae44d. Owner's point 7; decisions 37, 38, 49, 50, 57, 126.

## 1. The problem today (evidence on the code)

- **After ESP-11 a note exists in `monthNotes/{uid}/months/{yyyy-mm}` and no client code reads it**: no service,
  no hook, no key in `lib/query/queryKeys.ts`, no prefix in `lib/constants/persistCache.ts ›
  PERSISTED_QUERY_PREFIXES` (70–94).
- **The store is write-denied to the client** (ESP-11's rule): changing a note needs a route. A route that writes
  for an account checks the caller with `lib/server/apiAuth.ts › requireFirebaseAuth` (26) and
  `assertCanAccessAccount` (65: the owner or a member), answers through `getApiAuthErrorResponse` (150)
  (`app/api/goals/route.ts`, POST); the demo account is refused by a SEPARATE assertion right after the access
  check, `assertNotDemo(decodedToken, ownerUserId?)` (126; since 2026-12-07: the token's claim `demo` or the demo
  uid, on the caller or on the account acted upon → 403 `{ error: 'Non disponibile in demo' }`), called by every
  mutating handler of `app/api` (the map: `__tests__/demoGuard.test.ts`; e.g.
  `app/api/user/monthly-email/send/route.ts`, 44) — never inside `assertCanAccessAccount`, whose reads the demo
  keeps.
- **The two existing note dialogs are the user's own notes** and have no place for a code headline, a model's
  text or a source: `components/hall-of-fame/HallOfFameNoteViewDialog.tsx` (title «La tua nota», «Modifica» held
  by `useRowActionsHeld`, 64) and `components/history/SnapshotSearchDialog.tsx` (a 500-character textarea).
- **The accent that marks a model's words is scoped to two pages**: DESIGN.md:584 «The section governs the
  Consulente … and the whole Assistente page»; The AI-Accent Rule (586) lists what carries it and neither names a
  note; its body is mirrored verbatim in `.impeccable/design.json` (`narrative.rules[32]`, 1080–1081). The
  classes exist: `lib/constants/aiAccent.ts › AI_GENERATED_SURFACE_CLASS`, `AI_GENERATED_EYEBROW_CLASS` (9–26).
- **«The web sources are cited in the sentence, never listed under the answer»** (doc/guide/assistente.md:488;
  doc/guide/assistente-risposta.md:37–39): the note's «Fonte: <dominio>» line (decision 57) is an exception no
  document states.
- **A toast with an action exists** (`components/pension/PensionContributionDialog.tsx`, 260: `toast.success(…, {
  action })`, sonner); a write's failure speaks in the dialog, never in a toast (`SnapshotSearchDialog.tsx`, 8).

## 2. Goal and acceptance criteria

One query reads an account's notes; one pure module turns a stored note into what a surface prints; one dialog
reads a note and lets the owner or a co-owner rewrite its text, remove it and take the removal back; one route
does the three writes. Nothing is mounted on a page yet (ESP-13, ESP-14).

1. `toMonthNoteView` prints, for an untouched `'ai'` note: the eyebrow «Scritta dall'AI» accented, the code's
   headline, detail and «Nello stesso mese», the model's text followed by «È il mese in cui …», and «Fonte:
   <dominio>» with its URL. Proof: U1.
2. An edited note prints the user's text in place of the model's, the eyebrow «Scritta dall'AI, rivista»
   with no accent, and keeps the source line only while the text still contains the market sentence. Proof: U2.
3. An `'app'` note prints «Rilevato dall'app», never accented, the code's lines alone; edited, «Rilevato
   dall'app, con una nota». Proof: U3.
4. A removed note has no view; the list is newest month first. Proof: U4.
5. The notes are not read at all in demo or with `NEXT_PUBLIC_ASSISTANT_AI_ENABLED=false`. Proof: U5, H1.
6. `PATCH /api/month-notes/[period]` stores the text (1–600 characters, trimmed), who and when; `DELETE` marks
   the note removed; `POST` restores it; each: 401 without a token, 403 for a stranger, 403 `{ error: 'Non
   disponibile in demo' }` for the demo account (S1's `assertNotDemo`),
   400 for a bad period or body, 404 for a month with no note, 403 with the AI switched off (decision 50); a
   co-owner may do all three. Proof: R1–R4.
7. The dialog reads a note (C16's view), edits it in place («Modifica» → a textarea seeded with the body →
   «Salva»), removes it («Rimuovi» → closed, a toast «Nota rimossa» that stays ten seconds with «Annulla» that
   restores it); a failed write speaks in the dialog; the three write controls — «Modifica», «Rimuovi», «Salva» —
   wait while the notes reread an old copy. Proof: D1–D4.
8. After a write the cache holds the new state at once, before the background reread that follows it. Proof: H2.
9. DESIGN.md names the note among what the accent marks, and the «Fonte» line as the note's exception; the
   sidecar's copy of the rule is identical. Proof: the node check of § 4.5.

## 3. Decisions

**The owner's** (index § 3): 37 (editable and removable with one tap) · 38 (the AI's colour marks it; amber stays
the owner's) · 49 (the code-only note carries no AI label) · 50 (demo, AI off: nothing at all) · 57 («Fonte:
<dominio>» under the market sentence).

**Adopted, reversible** (declared in the index § 4):
- (a) The headline, the detail and «Nello stesso mese» are the code's and are never editable; «Modifica» rewrites
  the BODY (the model's text and the market sentence), seeded with it.
- (b) The source line follows its sentence: it stays while the edited text contains «È il mese in cui <fatto>.»
  verbatim.
- (c) An edit is 1–600 characters; an empty text is «Rimuovi», not an edit.
- (d) Removal is soft (`removedAt`, `removedBy`): the document stays, so the job never writes the month again and
  «Annulla» restores it; no confirmation step — the toast's «Annulla» is the way back.
- (e) Last write wins inside a transaction: two co-owners saving the same note within seconds keep the later text.
- (f) The eyebrows (decision 126): «Scritta dall'AI» · «Scritta dall'AI, rivista» · «Rilevato dall'app» ·
  «Rilevato dall'app, con una nota» — the same words for every member of the account, because the note may have
  been rewritten by another member (`editedBy` is stored, never printed).
- (g) The key `['month-notes', ownerId]` is persisted (a new prefix, no cache-version bump).
- (h) The source is a link to the stored URL (allowlisted at write, ESP-11), opened in a new tab.
- (i) The owner or any member of the account may change a note; the route records the uid.
- (j) The toast «Nota rimossa» stays 10 seconds (`duration: 10_000`): its «Annulla» is the only way back, and
  sonner's default of four seconds is short for a screen reader.
- (k) A note's accessible name follows who wrote it first, for good: «Nota dell'AI su …» for every `'ai'` note,
  rewritten or not, «Nota dell'app su …» for an `'app'` one — the name never contradicts the eyebrow. The
  accent and the icon still follow `accented`.
- (l) With the AI switched off the route refuses its three writes with 403: decision 50's «nothing at all» holds
  on the server too.
- (m) A write patches the cached list and then invalidates its key: the patch shows at once, the reread behind
  it brings what another member of the account wrote (AGENTS.md: every writer invalidates the key its readers
  read).

## 4. Solution

### 4.1 Pure — `lib/utils/monthNoteView.ts` (new — contract C16)

```ts
/**
 * A stored month note as a surface prints it. The code's lines are rendered here, at read time, from
 * the note's facts; the body is the model's text or the user's rewrite. Pure.
 */
import type { MonthNote } from '@/types/monthNote';
import { monthPeriodKey } from '@/lib/utils/emailSchedule';
import {
  describeMarketFact, describeMarketFactSource, describeShockAlso, describeShockDetail, describeShockHeadline, describeShockMonth,
} from '@/lib/utils/monthNoteNarrative';

export const MONTH_NOTE_EDIT_MAX_CHARS = 600;

export interface MonthNoteView {
  periodKey: string;
  year: number;
  month: number;
  /** «Dicembre 2026». */
  period: string;
  /** Who wrote the note first: it names the note for good, whoever rewrote it since. */
  origin: MonthNote['origin'];
  eyebrow: string;
  /** The AI's accent: a model's untouched text only (DESIGN.md → The AI-Accent Rule). */
  accented: boolean;
  headline: string;
  detail: string | null;
  also: string | null;
  /** The model's text with the market sentence, or the user's rewrite; null for an untouched `'app'` note. */
  body: string | null;
  /** «Fonte: reuters.com» while the body carries the market sentence. */
  source: { label: string; url: string } | null;
}

/** True where the notes exist at all: never in demo, never with the AI switched off. */
export function isMonthNotesShown(isDemo: boolean, flag: string | undefined = process.env.NEXT_PUBLIC_ASSISTANT_AI_ENABLED): boolean {
  return !isDemo && flag !== 'false';
}

function eyebrowOf(note: MonthNote): string {
  const edited = note.editedText !== undefined;
  // The same words for every member: the rewrite may be another member's (decision 126).
  if (note.origin === 'ai') return edited ? "Scritta dall'AI, rivista" : "Scritta dall'AI";
  return edited ? "Rilevato dall'app, con una nota" : "Rilevato dall'app";
}

/** The untouched body: the model's sentences, then the code-placed market sentence. */
function writtenBodyOf(note: MonthNote): string | null {
  const parts = [note.text, note.marketFact ? describeMarketFact(note.marketFact.text) : null].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(' ') : null;
}

/** The text «Modifica» opens with. */
export function monthNoteEditSeed(note: MonthNote): string {
  return note.editedText ?? writtenBodyOf(note) ?? '';
}

/** Null for a removed note and for one whose facts hold no jolt. */
export function toMonthNoteView(note: MonthNote): MonthNoteView | null {
  const headline = describeShockHeadline(note.facts);
  if (note.removedAt || !headline) return null;
  const [primary] = note.facts.shocks;
  const body = note.editedText ?? writtenBodyOf(note);
  const fact = note.marketFact;
  const keepsSource = fact !== null && body !== null && body.includes(describeMarketFact(fact.text));
  return {
    periodKey: monthPeriodKey(note.year, note.month),
    year: note.year,
    month: note.month,
    period: describeShockMonth(note.year, note.month),
    origin: note.origin,
    eyebrow: eyebrowOf(note),
    accented: note.origin === 'ai' && note.editedText === undefined,
    headline,
    detail: describeShockDetail(primary),
    also: describeShockAlso(note.facts.shocks),
    body,
    source: keepsSource ? { label: describeMarketFactSource(fact.sourceDomain), url: fact.sourceUrl } : null,
  };
}

/** Every visible note, newest month first. */
export function visibleMonthNotes(notes: readonly MonthNote[]): MonthNoteView[] {
  return notes
    .map(toMonthNoteView)
    .filter((view): view is MonthNoteView => view !== null)
    .sort((a, b) => b.year - a.year || b.month - a.month);
}

/** The view of one month, or null. */
export function monthNoteViewOf(views: readonly MonthNoteView[], year: number, month: number): MonthNoteView | null {
  return views.find((view) => view.year === year && view.month === month) ?? null;
}

/** A note's accessible name on a surface: «Nota dell'AI su novembre 2024» for a note the model wrote, rewritten or not, «Nota dell'app su …» for the app's. */
export function describeMonthNoteName(view: Pick<MonthNoteView, 'origin' | 'period'>): string {
  return `Nota ${view.origin === 'ai' ? "dell'AI" : "dell'app"} su ${view.period.toLowerCase()}`;
}

/** The sub-eyebrow over a list of annotated months: «Mesi movimentati · 3». */
export function describeMonthNotesEyebrow(count: number): string {
  return `Mesi movimentati · ${count}`;
}

const samePeriod = (note: MonthNote, periodKey: string) => monthPeriodKey(note.year, note.month) === periodKey;

/** The cached list after a saved edit. */
export function applyMonthNoteEdit(notes: readonly MonthNote[], periodKey: string, text: string, uid: string, now: Date): MonthNote[] {
  return notes.map((note) => (samePeriod(note, periodKey) ? { ...note, editedText: text.trim(), editedAt: now, editedBy: uid } : note));
}

/** The cached list after a removal (`removed: true`) or its undo. */
export function applyMonthNoteRemoval(notes: readonly MonthNote[], periodKey: string, removed: boolean, uid: string, now: Date): MonthNote[] {
  return notes.map((note) => {
    if (!samePeriod(note, periodKey)) return note;
    if (removed) return { ...note, removedAt: now, removedBy: uid };
    const kept: MonthNote = { ...note };
    delete kept.removedAt;
    delete kept.removedBy;
    return kept;
  });
}
```

### 4.2 Server — the three writes

`lib/server/monthNoteStore.ts` (C14) gains:

```ts
import { FieldValue } from 'firebase-admin/firestore';

export class MonthNoteNotFoundError extends Error {
  constructor() {
    super('Month note not found');
  }
}

/** One transaction: the note must exist; a removed note cannot be edited. */
async function changeMonthNote(userId: string, periodKey: string, change: (data: FirebaseFirestore.DocumentData) => FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>): Promise<void> {
  const ref = monthNoteRef(userId, periodKey);
  await adminDb.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.data();
    if (!snapshot.exists || !data) throw new MonthNoteNotFoundError();
    tx.update(ref, change(data));
  });
}

export async function editMonthNote(userId: string, periodKey: string, text: string, byUid: string, now: Date): Promise<void> {
  await changeMonthNote(userId, periodKey, (data) => {
    if (data.removedAt) throw new MonthNoteNotFoundError();
    return { editedText: text, editedAt: Timestamp.fromDate(now), editedBy: byUid };
  });
}

export async function removeMonthNote(userId: string, periodKey: string, byUid: string, now: Date): Promise<void> {
  await changeMonthNote(userId, periodKey, () => ({ removedAt: Timestamp.fromDate(now), removedBy: byUid }));
}

export async function restoreMonthNote(userId: string, periodKey: string): Promise<void> {
  await changeMonthNote(userId, periodKey, () => ({ removedAt: FieldValue.delete(), removedBy: FieldValue.delete() }));
}
```

`app/api/month-notes/[period]/route.ts` (new):

```ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { assertCanAccessAccount, assertNotDemo, getApiAuthErrorResponse, requireFirebaseAuth } from '@/lib/server/apiAuth';
import { parseOr400 } from '@/lib/server/validation';
import { MonthNoteNotFoundError, editMonthNote, removeMonthNote, restoreMonthNote } from '@/lib/server/monthNoteStore';
import { MONTH_NOTE_EDIT_MAX_CHARS } from '@/lib/utils/monthNoteView';

/**
 * The three changes a person makes to a month note the app wrote — the store is write-denied to the
 * client. PATCH { userId, text }: the user's text in place of the model's. DELETE { userId }: removed (kept, shown
 * nowhere). POST { userId }: the removal taken back. The owner or a member of the account; never the demo account.
 */
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const ownerSchema = z.object({ userId: z.string().min(1) });
const editSchema = ownerSchema.extend({ text: z.string().trim().min(1).max(MONTH_NOTE_EDIT_MAX_CHARS) });

type Context = { params: Promise<{ period: string }> };
type Write<T> = (input: { ownerId: string; period: string; uid: string; body: T }) => Promise<void>;

async function handle<T extends { userId: string }>(request: NextRequest, context: Context, schema: z.ZodType<T>, write: Write<T>) {
  try {
    const decodedToken = await requireFirebaseAuth(request);
    // Decision 50: with the AI off the notes do not exist — on the server too.
    if (process.env.NEXT_PUBLIC_ASSISTANT_AI_ENABLED === 'false') return NextResponse.json({ error: 'Non disponibile' }, { status: 403 });
    const { period } = await context.params;
    if (!PERIOD.test(period)) return NextResponse.json({ error: 'Invalid period' }, { status: 400 });
    const parsed = parseOr400(schema, await request.json().catch(() => null));
    if (!parsed.ok) return parsed.response;
    const ownerId = parsed.data.userId;
    await assertCanAccessAccount(decodedToken, ownerId);
    // The demo's 403 (the claim or the uid, caller or account): the repo-wide guard, never an inline check.
    assertNotDemo(decodedToken, ownerId);
    await write({ ownerId, period, uid: decodedToken.uid, body: parsed.data });
    return NextResponse.json({ success: true });
  } catch (error) {
    const authResponse = getApiAuthErrorResponse(error);
    if (authResponse) return authResponse;
    if (error instanceof MonthNoteNotFoundError) return NextResponse.json({ error: 'Nota non trovata' }, { status: 404 });
    console.error('[month-notes] write failed:', error);
    return NextResponse.json({ error: 'Errore interno' }, { status: 500 });
  }
}

export const PATCH = (request: NextRequest, context: Context) =>
  handle(request, context, editSchema, ({ ownerId, period, uid, body }) => editMonthNote(ownerId, period, body.text, uid, new Date()));

export const DELETE = (request: NextRequest, context: Context) =>
  handle(request, context, ownerSchema, ({ ownerId, period, uid }) => removeMonthNote(ownerId, period, uid, new Date()));

export const POST = (request: NextRequest, context: Context) =>
  handle(request, context, ownerSchema, ({ ownerId, period }) => restoreMonthNote(ownerId, period));
```

### 4.3 Client — the service and the hook (contract C17)

```ts
// lib/services/monthNotesService.ts (new)
import { collection, getDocs, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import type { MonthNote } from '@/types/monthNote';

const toDate = (value: unknown): Date | undefined => (value instanceof Timestamp ? value.toDate() : undefined);

/** Every note of the account, removed ones included (the view drops them): one read of `monthNotes/{uid}/months`. */
export async function getMonthNotes(ownerId: string): Promise<MonthNote[]> {
  const snapshot = await getDocs(collection(db, 'monthNotes', ownerId, 'months'));
  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return { ...(data as MonthNote), writtenAt: toDate(data.writtenAt) ?? new Date(0), editedAt: toDate(data.editedAt), removedAt: toDate(data.removedAt) };
  });
}

async function send(method: 'PATCH' | 'DELETE' | 'POST', ownerId: string, periodKey: string, body: Record<string, unknown> = {}): Promise<void> {
  const response = await authenticatedFetch(`/api/month-notes/${periodKey}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: ownerId, ...body }),
  });
  if (response.ok) return;
  // The status as the code `describeWriteError` reads: the dialog prints WRITE_ERROR_TEXT's sentence, no new words.
  const code =
    response.status === 404 ? 'not-found'
    : response.status === 401 ? 'unauthenticated'
    : response.status === 403 ? 'permission-denied'
    : response.status === 400 ? 'invalid-argument'
    : undefined;
  throw Object.assign(new Error(`month note ${method} failed: ${response.status}`), { code });
}

export const saveMonthNoteEdit = (ownerId: string, periodKey: string, text: string) => send('PATCH', ownerId, periodKey, { text });
export const removeMonthNote = (ownerId: string, periodKey: string) => send('DELETE', ownerId, periodKey);
export const restoreMonthNote = (ownerId: string, periodKey: string) => send('POST', ownerId, periodKey);
```

`lib/query/queryKeys.ts`, after `hallOfFame` (51):

```ts
  // The AI's notes on the months that jolted (monthNotes/{uid}/months), read by Hall of Fame and Storico.
  monthNotes: {
    all: (userId: string) => ['month-notes', userId] as const,
  },
```

`lib/constants/persistCache.ts`: `['month-notes'],` after `['hall-of-fame'],` in `PERSISTED_QUERY_PREFIXES`
(no `PERSIST_CACHE_VERSION` bump: a new key).

```ts
// lib/hooks/useMonthNotes.ts (new)
import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { getMonthNotes, removeMonthNote, restoreMonthNote, saveMonthNoteEdit } from '@/lib/services/monthNotesService';
import { applyMonthNoteEdit, applyMonthNoteRemoval, visibleMonthNotes, type MonthNoteView } from '@/lib/utils/monthNoteView';
import type { MonthNote } from '@/types/monthNote';

const NO_NOTES: MonthNote[] = [];

/** The account's month notes. `shown` is `isMonthNotesShown(isDemo)`: when false nothing is read. */
export function useMonthNotes(ownerId: string | undefined, shown: boolean) {
  const query = useQuery<MonthNote[]>({
    queryKey: queryKeys.monthNotes.all(ownerId || ''),
    queryFn: () => getMonthNotes(ownerId!),
    enabled: !!ownerId && shown,
  });
  const notes = shown ? (query.data ?? NO_NOTES) : NO_NOTES;
  const views: MonthNoteView[] = useMemo(() => visibleMonthNotes(notes), [notes]);
  return { query, notes, views };
}

export interface MonthNoteActions {
  edit: (periodKey: string, text: string) => Promise<void>;
  remove: (periodKey: string) => Promise<void>;
  restore: (periodKey: string) => Promise<void>;
}

/** The three writes: the server first, then the cached list patched and reread in the background. `uid` is the signed-in user. */
export function useMonthNoteActions(ownerId: string | undefined, uid: string | undefined): MonthNoteActions {
  const queryClient = useQueryClient();
  return useMemo(() => {
    const patch = (update: (notes: MonthNote[]) => MonthNote[]) => {
      const key = queryKeys.monthNotes.all(ownerId || '');
      queryClient.setQueryData<MonthNote[]>(key, (previous) => (previous ? update(previous) : previous));
      // The patch shows at once; the reread behind it brings what another member of the account wrote.
      void queryClient.invalidateQueries({ queryKey: key });
    };
    return {
      edit: async (periodKey, text) => {
        if (!ownerId || !uid) return;
        await saveMonthNoteEdit(ownerId, periodKey, text);
        patch((notes) => applyMonthNoteEdit(notes, periodKey, text, uid, new Date()));
      },
      remove: async (periodKey) => {
        if (!ownerId || !uid) return;
        await removeMonthNote(ownerId, periodKey);
        patch((notes) => applyMonthNoteRemoval(notes, periodKey, true, uid, new Date()));
      },
      restore: async (periodKey) => {
        if (!ownerId || !uid) return;
        await restoreMonthNote(ownerId, periodKey);
        patch((notes) => applyMonthNoteRemoval(notes, periodKey, false, uid, new Date()));
      },
    };
  }, [queryClient, ownerId, uid]);
}
```

### 4.4 The shared reading and the dialog (contract C18)

`components/month-notes/MonthNoteReading.tsx` (new) — the note as it is read, with no control:

- Props: `{ view: MonthNoteView; className?: string }`.
- Markup, top to bottom, `flex flex-col gap-2`: the eyebrow `<p>` in `TILE_SUB_EYEBROW_CLASS` (from
  `components/ui/tile.tsx`), plus `AI_GENERATED_EYEBROW_CLASS` when `view.accented`; the headline `<p
  className="text-[14px] font-semibold leading-[1.45] text-card-foreground">`; `view.detail` and `view.also`, each
  a `<p className="text-[13px] leading-[1.5] text-muted-foreground">` when present; `view.body` in `<p
  className="whitespace-pre-line text-[13px] leading-[1.6] text-card-foreground">` when present; `view.source` as
  `<a href={url} target="_blank" rel="noopener noreferrer" className="self-start text-[11px] text-muted-foreground
  underline underline-offset-2 hover:text-foreground">{label}</a>`.
- The wrapper carries `data-month-note={view.periodKey}`; when `view.accented` it is a generated sub-tile, built
  as the Assistente's cards: `cn('border p-3', COSTUME_GENERATED_FILL_CLASS, COSTUME_FRAME_RADIUS_CLASS,
  AI_GENERATED_SURFACE_CLASS)` (`lib/constants/themeCostume.ts`, `lib/constants/aiAccent.ts`); otherwise the same
  box with `border-border` and no fill.

`components/month-notes/MonthNoteDialog.tsx` (new) — one `ResponsiveModal`, two states:

- Props: `{ open: boolean; onOpenChange: (open: boolean) => void; view: MonthNoteView | null; seed: string;
  context: string; actions: MonthNoteActions; returnFocusTo?: RefObject<HTMLElement | null> }` — `context` is the
  page's name for the modal's eyebrow («Hall of Fame», «Storico»); `seed` is `monthNoteEditSeed(note)`.
- **Reading** (the state it opens in): eyebrow `` `${context} · ${view.period}` ``, title «Nota del mese»,
  the body `<MonthNoteReading view={view} />`; footer, in order: «Chiudi» (ghost), «Rimuovi» (ghost), «Modifica»
  (outline). «Rimuovi» and «Modifica» are `disabled` while `useRowActionsHeld()` or a write is in flight.
- **Editing** (after «Modifica»): title `` `Modifica la nota di ${view.period.toLowerCase()}` ``, reading «Il
  titolo e le cifre restano dell'app: qui cambi il testo.»; the code's headline above as a `<p>` (not editable);
  a `<Textarea>` labelled «Testo della nota» seeded with `seed`, `maxLength={MONTH_NOTE_EDIT_MAX_CHARS}`, the
  counter `n / 600` in `text-[11px] text-muted-foreground tabular-nums`; footer «Annulla» (back to reading) and
  «Salva» (primary), disabled when the trimmed text is empty or equals the seed, while saving, or while
  `useRowActionsHeld()`.
- **Save**: `await actions.edit(view.periodKey, text)`; on success back to the reading state (the view now comes
  from the patched cache) and `toast.success('Nota salvata')`; on failure the modal's `reading` becomes
  `{ narrative: [{ text: describeWriteError(error) }], tone: 'negative' }` (`lib/utils/dialogNarrative.ts`, 124;
  the form's status line, as `SnapshotSearchDialog`, 167–169), the text kept.
- **Remove**: `await actions.remove(view.periodKey)`; on success `onOpenChange(false)` and
  `toast('Nota rimossa', { duration: 10_000, action: { label: 'Annulla', onClick: () => void
  actions.restore(periodKey).catch(() => toast.error('Non è stato possibile ripristinare la nota: riprova.')) } })`;
  on failure the error in the dialog's status line. On success the dialog keeps rendering the view it was showing
  — held in its own state, set in the «Rimuovi» handler before the `await` — until `onExitComplete`, so the modal
  closes with its exit animation; the focus then goes to `returnFocusTo` when it is still connected, otherwise to
  the host's notes block heading, which the host passes as `returnFocusTo` once the note is removed (ESP-13,
  ESP-14).
- The state resets to reading whenever `open` turns true or `view.periodKey` changes, settled DURING render as
  every dialog does (AGENTS.md § React Compiler and the hooks rules, answer 3), before the early return:
  `const [seen, setSeen] = useState({ open, periodKey: view?.periodKey }); if (seen.open !== open ||
  seen.periodKey !== view?.periodKey) { setSeen({ open, periodKey: view?.periodKey }); setMode('reading');
  setText(seed); setFailure(null); }` — never in an effect, never by a ref written during render.
- With neither `view` nor a held view (the removal above) the dialog renders nothing.

### 4.5 DESIGN.md, by hand (never regenerated)

- Line 584, the section's scope: after «… the cards in a message).» add: «It also governs the month note the app
  writes unasked on a month that jolted (Hall of Fame, Storico; doc/guide/nota-ai.md): the one surface outside
  these two pages where a model's words carry the accent at rest.»
- The AI-Accent Rule (586), inside «**What a model wrote** carries …», after «… the «Assistente» sub-eyebrow over
  a model's message (never «Tu»).» add: «A month note carries the border and the accented eyebrow «Scritta
  dall'AI» while its text is the model's; once the user rewrites it, it is the user's content — «Scritta dall'AI,
  rivista», no accent — and a note the model's text failed («Rilevato dall'app») never takes it. Under its
  market sentence a single quiet line «Fonte: <dominio>» links the source (`text-[11px]`, `--muted-foreground`):
  the note is read months later and has no sentence to cite the source in.»
- In the same rule's «**Never accented**» list, after «the user's own content;» add «a month note's «Modifica»
  and «Rimuovi»;».
- `.impeccable/design.json` `narrative.rules[32].body` receives the same two insertions, then the node check:
  `node -e "const md=require('fs').readFileSync('DESIGN.md','utf8');const j=require('./.impeccable/design.json');console.log(md.includes(j.narrative.rules[32].body))"`
  prints `true` (no backtick inside the command: the text is patched with the Edit tool, not in the shell).

## 5. Constraints and traps

- **The AI-Accent Rule**: here it means the accent appears on the eyebrow and the 1px border of an untouched
  `'ai'` note only — never on «Modifica», «Rimuovi», «Salva» (they ask no model), never on an edited or `'app'`
  note, never as a fill.
- **The Modal-Is-A-Tile Rule** (DESIGN.md §5 Modal; doc/guide/dialog.md): eyebrow · title · reading · body ·
  footer through `ResponsiveModal`'s props; a host that opens it from a non-focusable row passes `returnFocusTo`.
- **States — «old but present»** (doc/guide/stati.md): the dialog's write controls read `useRowActionsHeld()`;
  the surfaces wrap it in `<RowActionsHold queries={[monthNotesQuery, …]}>` (ESP-13, ESP-14).
- **React Compiler**: no ref written during render, no optional chain inside `try`; the handlers are plain
  functions, the hook's actions memoised on stable inputs.
- **The persisted cache**: `['month-notes']` is restored on reload — a note removed by the co-owner on another
  device stays visible until the query rereads (the existing rule of every persisted key; a blind spot of the guide).
- **A failed write never speaks in a toast alone** (`describeWriteError`): save and remove fail in the dialog;
  only the UNDO's failure, which has no dialog left, is a toast.
- **The demo account**: nothing is read (`isMonthNotesShown`), and the route refuses it (`assertNotDemo`, 403 `{
  error: 'Non disponibile in demo' }`; the route joins the mutating handlers of `__tests__/demoGuard.test.ts`).
- **No owner data**: the dom tests' notes are built from ESP-10's fixture stories.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | monthNoteView (new) | an `'ai'` note of the `market-fall` story with a text and a fact: every field of the view, the body «<testo> È il mese in cui <fatto>.», the source label and URL, `accented: true`; `monthNoteEditSeed` equals the body | join the body without the market sentence |
| U2 | monthNoteView | edited keeping the market sentence → the user's text, the source kept, «Scritta dall'AI, rivista», `accented: false`, `origin: 'ai'`; edited dropping it → `source: null` | keep the source whenever `marketFact` exists |
| U3 | monthNoteView | an `'app'` note → «Rilevato dall'app», `body: null`, not accented, seed `''`; edited → its eyebrow and the text | accent the `'app'` note |
| U4 | monthNoteView | a removed note → null; `visibleMonthNotes` drops it and sorts newest first across years; `monthNoteViewOf` finds a month and misses another; `applyMonthNoteEdit`, `applyMonthNoteRemoval` (remove, then restore gives back a note with no `removedAt` key) leave the other months untouched | sort oldest first |
| U5 | monthNoteView | `isMonthNotesShown`: demo → false; flag `'false'` → false; flag absent → true; `describeMonthNoteName`: an `'ai'` note, rewritten or not → «Nota dell'AI su novembre 2024», an `'app'` note → «Nota dell'app su …»; `describeMonthNotesEyebrow(3)` → «Mesi movimentati · 3» | treat an absent flag as off |
| R1 | monthNotesRoute (new; auth mocked as `__tests__/apiAuthRoutes.test.ts`) | PATCH by the owner → `editedText` trimmed, `editedBy`, `editedAt` written in a transaction; 401 with no token; 400 for «2026-13», an empty text, 601 characters | skip the trim |
| R2 | monthNotesRoute | a member of the account may PATCH, DELETE, POST; a stranger → 403; the demo owner → 403 `{ error: 'Non disponibile in demo' }` with nothing written; with `NEXT_PUBLIC_ASSISTANT_AI_ENABLED=false` the owner's PATCH, DELETE and POST → 403 with nothing written | remove the `assertNotDemo` call from the route |
| R3 | monthNotesRoute | DELETE sets `removedAt` and `removedBy`; POST deletes both fields; a month with no document → 404 on each | hard-delete the document |
| R4 | monthNotesRoute | PATCH on a removed note → 404, nothing written | edit a removed note |
| H1 | useMonthNotes (new, `.test.tsx`) | `shown: false` → the service never called, `views` empty; `shown: true` → the views of the fetched notes | read when not shown |
| H2 | useMonthNotes | `edit` calls the service, then the cache holds `editedText` before any second read and the key is invalidated once; `remove` then `restore` likewise; a rejected service leaves the cache untouched and rethrows | patch the cache before the server answers |
| D1 | monthNoteDialog (new, `.test.tsx`) | reading state: the modal's eyebrow «Hall of Fame · Dicembre 2026», the title, the note's eyebrow carrying `AI_GENERATED_EYEBROW_CLASS` only when accented, the headline, the body, the source link with `rel="noopener noreferrer"` | accent an edited note's eyebrow |
| D2 | monthNoteDialog | «Modifica» → the textarea seeded, «Salva» disabled until the text changes and while empty; «Salva» calls `edit(periodKey, text)` and returns to reading; a rejected `edit` keeps the text and shows the error in the status line; a rejected `edit` with `code: 'not-found'` shows «Questo elemento non esiste più…» | enable «Salva» on an unchanged text |
| D3 | monthNoteDialog | «Rimuovi» calls `remove`, closes, and the toast (called with `duration: 10_000`) holds «Annulla», which calls `restore`; after «Rimuovi», with the host's `view` already null, the modal is still mounted until its exit completes; a rejected `remove` stays open with the error | close before the server answers |
| D4 | monthNoteDialog | inside a held `RowActionsHold`, «Modifica», «Rimuovi» and, in the editing state, «Salva» are disabled; «Chiudi» and «Annulla» are not | ignore the hold |
| P1 | persistCache | `monthNotes.all` is persisted for an owner and never for the demo uid (the table `OWNER_KEYED_BUILDERS`, 104–129, gains `'monthNotes.all'` in alphabetical order, after `'hallOfFame.all'`) | — (red until the prefix is listed) |

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip` (the dialog, the
reading and the hook have no page yet: listed as unused until ESP-13 — named in the commit message), `npm run
build`, `npm run perf:budget` (no page imports the new modules: unchanged). B. On the emulators, a throwaway
script plants one `'ai'` note with a market fact through the Admin SDK (invented figures) and calls the three
methods with a signed-in fixture account's token: the document read back after each; a second account's token
→ 403. C. `npx impeccable detect` on the two new components: no new finding. D. The node check of § 4.5 prints
`true`. E. Nothing on a page yet. F. The owner reads the DESIGN.md amendment and the four eyebrows — the words
are his. G. The planted note and the script deleted.

## 8. Putting it into service

No rule, no index, no migration (the rule is ESP-11's). The route is live with the deploy and nothing calls it
until ESP-13. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/nota-ai.md` — § Leggere e cambiare una nota: the view (what is code, what is the model's, what the
  user rewrites), the four eyebrows and the accent, the source that follows its sentence, the soft removal and
  its undo, the route and who may call it, the query key and its persistence; blind spots: a co-owner's removal
  shows after the reread; with the AI switched off the route refuses (the flag is read on the server in two
  places, the cron and this route); a removed note comes back only from the toast, for ten seconds; an edit never touches the headline; a removed month is never written again by the job.
- DESIGN.md and `.impeccable/design.json` — § 4.5.
- `doc/guide/assistente.md` (488) and `doc/guide/assistente-risposta.md` (38) — after «never listed under the
  answer»: «(the month note is the one exception: a «Fonte: <dominio>» line under its market sentence,
  doc/guide/nota-ai.md)».
- `doc/guide/server.md` — a new bullet in § Server Layer and API Authorization: «`PATCH`/`DELETE`/`POST
  /api/month-notes/[period]` edit, remove and restore the month note for an account», owner-scoped through `assertCanAccessAccount`,
  the body parsed by its zod schema, the demo account refused by `assertNotDemo` (a separate assertion after the
  access check, not part of `assertCanAccessAccount`); the route's file in the § Files line (7).
- `doc/guide/cache-persistita.md` — the new persisted prefix.
- AGENTS.md § React Query and Derived State — `useMonthNotes` in the list of one hook per collection, after
  `useHallOfFame`.
- `doc/guide/dialog.md` — the count of modals on `ResponsiveModal` (48 → 49) and the new one's name.
- CLAUDE.md — «Latest» replaced; «Dialogs and forms: 49 modals».
- `doc/esperienza/README.md` § 6 — the row of 12 to `implemented`.

## 10. Declared out of scope

- Mounting the notes on Hall of Fame → ESP-13; on Storico (the ring, the tooltip, the legend, the contrast of the
  accent as a graphic) → ESP-14.
- A list of the removed notes to restore later → not planned (the toast's «Annulla» is the way back; the
  manual command with `--replace` rewrites a month).
- A history of the edits → not planned (the last text, who and when).
- Editing the headline or the figures → never (they are the app's measure).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-12-nota-ai-lettura-modifica.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/nota-ai.md, doc/guide/dialog.md, doc/guide/stati.md, doc/guide/server.md
  (§ Server Layer and API Authorization), doc/guide/cache-persistita.md e, in DESIGN.md, «AI Surfaces»
  (The AI-Accent Rule) e «Modal» PRIMA di scrivere codice in quei domini; leggi
  components/hall-of-fame/HallOfFameNoteViewDialog.tsx e components/history/SnapshotSearchDialog.tsx
  come modelli
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì. Mai modificare un file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Implementa la spec così com'è scritta, nell'ordine: il puro (§ 4.1; U1–U5), le tre scritture e la
route (§ 4.2; R1–R4), il servizio, la chiave, il prefisso persistito e l'hook (§ 4.3; H1, H2, P1), la
lettura condivisa e la finestra (§ 4.4; D1–D4), DESIGN.md a mano con il suo sidecar (§ 4.5), i
documenti del § 9 e la riga 12 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va
visto rosso con la sua mutazione prima di tenerlo. DESIGN.md non si rigenera: si modifica a mano, nei
tre punti del § 4.5, e il sidecar si controlla con lo script del § 4.5.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: una delle quattro etichette, un testo della finestra o il testo
dell'emendamento di DESIGN.md ti sembra sbagliato in un caso (le parole sono mie); `impeccable detect`
segnala la nota come violazione di una regola che il § 4.5 non emenda.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an M spec with a route that writes for an account (authorisation, the
demo refusal), three shared contracts the two surfaces mount (C16–C18) and a hand amendment of DESIGN.md.
Estimated size: M (6 new source files, 4 touched, 16 tests).

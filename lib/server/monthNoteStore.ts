import 'server-only';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import type { MonthNote, MonthNoteMarketFact } from '@/types/monthNote';

const MONTH_NOTES_COLLECTION = 'monthNotes';
const MONTH_NOTES_MONTHS = 'months';

export function monthNoteRef(userId: string, periodKey: string) {
  return adminDb.collection(MONTH_NOTES_COLLECTION).doc(userId).collection(MONTH_NOTES_MONTHS).doc(periodKey);
}

const toDate = (value: unknown): Date | undefined => (value instanceof Timestamp ? value.toDate() : undefined);

/** A stored document as a `MonthNote` (Timestamps to Dates). */
function toMonthNote(data: FirebaseFirestore.DocumentData): MonthNote {
  return {
    ...(data as MonthNote),
    writtenAt: toDate(data.writtenAt) ?? new Date(0),
    editedAt: toDate(data.editedAt),
    removedAt: toDate(data.removedAt),
  };
}

export async function readMonthNote(userId: string, periodKey: string): Promise<MonthNote | null> {
  const data = (await monthNoteRef(userId, periodKey).get()).data();
  return data ? toMonthNote(data) : null;
}

/** The whole document, replaced: the job writes a note once; a `replace` of the manual command starts it afresh. */
export async function writeMonthNote(note: MonthNote, periodKey: string): Promise<void> {
  await monthNoteRef(note.userId, periodKey).set(removeUndefinedDeep({ ...note, writtenAt: Timestamp.fromDate(note.writtenAt) }));
}

/** Closes a pending search on a stored note. A note edited, removed or written again meanwhile is left as it is. */
export async function settleMarketFact(userId: string, periodKey: string, marketFact: MonthNoteMarketFact | null): Promise<void> {
  const ref = monthNoteRef(userId, periodKey);
  await adminDb.runTransaction(async (transaction) => {
    const data = (await transaction.get(ref)).data();
    if (!data?.marketFactPending || data.editedText || data.removedAt) return;
    transaction.update(ref, { marketFact, marketFactPending: FieldValue.delete() });
  });
}

export class MonthNoteNotFoundError extends Error {
  constructor() {
    super('Month note not found');
    this.name = 'MonthNoteNotFoundError';
  }
}

/** One transaction on a note that must exist: two people changing it within seconds keep the later write. */
async function changeMonthNote(
  userId: string,
  periodKey: string,
  change: (data: FirebaseFirestore.DocumentData) => FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>
): Promise<void> {
  const ref = monthNoteRef(userId, periodKey);
  await adminDb.runTransaction(async (transaction) => {
    const data = (await transaction.get(ref)).data();
    if (!data) throw new MonthNoteNotFoundError();
    transaction.update(ref, change(data));
  });
}

/** A person's text in place of the model's, who and when. A removed note is not there to be edited. */
export async function editMonthNote(userId: string, periodKey: string, text: string, byUid: string, now: Date): Promise<void> {
  await changeMonthNote(userId, periodKey, (data) => {
    if (data.removedAt) throw new MonthNoteNotFoundError();
    return { editedText: text, editedAt: Timestamp.fromDate(now), editedBy: byUid };
  });
}

/** Taken away by a person: the document stays, so the job never writes the month again and the removal can be undone. */
export async function removeMonthNote(userId: string, periodKey: string, byUid: string, now: Date): Promise<void> {
  await changeMonthNote(userId, periodKey, () => ({ removedAt: Timestamp.fromDate(now), removedBy: byUid }));
}

export async function restoreMonthNote(userId: string, periodKey: string): Promise<void> {
  await changeMonthNote(userId, periodKey, () => ({ removedAt: FieldValue.delete(), removedBy: FieldValue.delete() }));
}

/** Taken away by the manual command: the document stays, so a wrong call loses nothing, and is shown nowhere. */
export async function withdrawMonthNote(userId: string, periodKey: string, now: Date): Promise<void> {
  await monthNoteRef(userId, periodKey).update({ removedAt: Timestamp.fromDate(now) });
}

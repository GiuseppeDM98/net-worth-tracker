import 'server-only';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import type { MonthNote } from '@/types/monthNote';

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

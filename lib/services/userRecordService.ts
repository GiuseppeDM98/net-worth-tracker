import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { UserDocumentName } from '@/lib/utils/authProfile';

/**
 * The name fields of `users/{uid}`, or null when the document does not exist. Apart from
 * contexts/AuthContext.tsx so the root layout does not load the Firestore SDK. The document is written by the
 * server (lib/server/registration.ts).
 */
export async function readUserDocumentName(uid: string): Promise<UserDocumentName | null> {
  const snapshot = await getDoc(doc(db, 'users', uid));
  return snapshot.exists() ? (snapshot.data() as UserDocumentName) : null;
}

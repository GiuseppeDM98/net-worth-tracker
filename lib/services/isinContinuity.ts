/**
 * Which asset id a new instrument takes when its ISIN already has payments (2026-12-04, out of `assetService`).
 * Loaded by `createAsset` only for a create with an ISIN: `assetService` is on every page, and this check with
 * the words of its refusal is not (perf:budget).
 */
import { collection, limit, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { readList } from '@/lib/services/readList';
import { userFacingError } from '@/lib/utils/dialogNarrative';
import type { Asset } from '@/types/assets';

/** Why an instrument whose ISIN is already on the account is not created a second time (owner, 2026-12-04). */
function describeIsinAlreadyHeld(held: Pick<Asset, 'name' | 'quantity'>): string {
  return held.quantity > 0
    ? `Hai già «${held.name}» con questo ISIN: registra l'operazione su quello strumento.`
    : `Hai già «${held.name}» con questo ISIN, oggi a quantità zero: registra il nuovo acquisto su quello strumento.`;
}

/**
 * The id of the DELETED instrument the ISIN's payments belong to, so the one bought again keeps them; null when
 * the ISIN has no payments. While that instrument still exists it throws, with a sentence for the reader: the
 * create would replace its quantity, its price and its details with the new form's.
 */
export async function resolveAssetIdOfIsin(userId: string, isin: string): Promise<string | null> {
  const payments = await readList(
    query(collection(db, 'dividends'), where('userId', '==', userId), where('assetIsin', '==', isin.trim()), limit(1)),
    { readInParts: true },
  );
  if (payments.empty) return null;
  const assetId: string = payments.docs[0].data().assetId;

  // The owner's whole list, not the one document: the rules deny the read of a document that does not
  // exist, by `getDoc` and by a query on its id alike, and a deleted instrument is the case to let through.
  const owned = await readList(query(collection(db, 'assets'), where('userId', '==', userId)), { readInParts: true });
  const held = owned.docs.find((asset) => asset.id === assetId);
  if (held) throw userFacingError(describeIsinAlreadyHeld(held.data() as Asset));
  return assetId;
}

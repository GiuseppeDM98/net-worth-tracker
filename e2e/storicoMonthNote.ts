/**
 * An invented month note on the base account's latest snapshot month (Storico's ring), planted
 * with the Admin SDK and taken away by the caller: the base account is shared by the other specs.
 */
import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { PROJECT_ID, pointAdminAtEmulator } from './emulator';
import { dropStoricoSummary } from './storicoSummary';

pointAdminAtEmulator();
const UID = 'test-user-1';
const db = () => getFirestore(getApps()[0] ?? initializeApp({ projectId: PROJECT_ID }));

export const HEADLINE = /mese tipico/i;

async function snapshotsNewestFirst() {
  const snaps = await db().collection('monthly-snapshots').where('userId', '==', UID).get();
  return snaps.docs.map((doc) => ({ ref: doc.ref, year: doc.data().year as number, month: doc.data().month as number })).sort((a, b) => b.year - a.year || b.month - a.month);
}

const periodKey = (p: { year: number; month: number }) => `${p.year}-${String(p.month).padStart(2, '0')}`;

/** With `withUserNote`, the month before gets a note of the user's too, so the legend holds both entries. */
export async function plantMonthNote({ withUserNote = false } = {}) {
  const [latest, previous] = await snapshotsNewestFirst();
  const noteRef = db().doc(`monthNotes/${UID}/months/${periodKey(latest)}`);
  await noteRef.set({
    userId: UID,
    year: latest.year,
    month: latest.month,
    origin: 'ai',
    text: 'Le spese del mese del fenicottero sono salite oltre il solito.',
    marketFact: null,
    facts: {
      year: latest.year,
      month: latest.month,
      netWorth: { start: 10000, end: 9000, delta: -1000 },
      shocks: [{ kind: 'spending', total: 3000, typical: 1000, amount: 2000, rows: [{ label: 'Fenicottero', amount: 2500 }] }],
      purchases: [],
      parts: { savings: -1000, market: 0, taxes: 0, pension: 0, debtPrincipal: 0, properties: 0, unexplained: 0 },
    },
    model: 'e2e',
    writtenAt: new Date(),
  });
  if (withUserNote) await previous.ref.update({ note: 'Il bonus del fenicottero.' });
  return {
    periodKey: periodKey(latest),
    remove: async () => {
      await noteRef.delete();
      if (withUserNote) await previous.ref.update({ note: FieldValue.delete() });
      // The rows go behind the app's back: a summary written on them would outlive them.
      await dropStoricoSummary(UID);
    },
  };
}

/** Eight older invented months, so a list of months is as tall as it can be: the base account holds two. */
export async function plantOlderSnapshots() {
  const refs = Array.from({ length: 8 }, (_, i) => db().doc(`monthly-snapshots/${UID}-2019-${i + 1}`));
  await Promise.all(
    refs.map((ref, i) =>
      ref.set({ userId: UID, year: 2019, month: i + 1, totalNetWorth: 1000, liquidNetWorth: 1000, illiquidNetWorth: 0, byAssetClass: {}, byAsset: [], assetAllocation: {}, createdAt: new Date(2019, i, 28, 12) }),
    ),
  );
  return {
    remove: async () => {
      await Promise.all(refs.map((ref) => ref.delete()));
      await dropStoricoSummary(UID);
    },
  };
}

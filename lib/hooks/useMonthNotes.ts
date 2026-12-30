'use client';

import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { keepHeldList } from '@/lib/query/keepHeldList';
import { getMonthNotes, removeMonthNote, restoreMonthNote, saveMonthNoteEdit } from '@/lib/services/monthNotesService';
import { applyMonthNoteEdit, applyMonthNoteRemoval, visibleMonthNotes, type MonthNoteView } from '@/lib/utils/monthNoteView';
import type { MonthNote } from '@/types/monthNote';

const NO_NOTES: MonthNote[] = [];

/** The account's month notes. `shown` is `isMonthNotesShown(isDemo)`: when false nothing is read. */
export function useMonthNotes(ownerId: string | undefined, shown: boolean) {
  const query = useQuery<MonthNote[]>({
    queryKey: queryKeys.monthNotes.all(ownerId || ''),
    queryFn: (context) => keepHeldList(context, (options) => getMonthNotes(ownerId!, options)),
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

/** A session that ended under the page: a silent return would be told as saved. */
const signedOut = () => Object.assign(new Error('month note written without a session'), { code: 'unauthenticated' });

/**
 * The three writes: the server first, then the cached list patched and reread in the background. A refused write patches
 * nothing and rereads too: the note may be gone, or the write may have landed after its deadline. `uid` is the signed-in user.
 */
export function useMonthNoteActions(ownerId: string | undefined, uid: string | undefined): MonthNoteActions {
  const queryClient = useQueryClient();
  return useMemo(() => {
    const key = queryKeys.monthNotes.all(ownerId || '');
    const write = async (send: Promise<void>, update: (notes: MonthNote[]) => MonthNote[]) => {
      try {
        await send;
      } catch (error) {
        void queryClient.invalidateQueries({ queryKey: key });
        throw error;
      }
      queryClient.setQueryData<MonthNote[]>(key, (previous) => (previous ? update(previous) : previous));
      // The patch shows at once; the reread behind it brings what another member of the account wrote.
      void queryClient.invalidateQueries({ queryKey: key });
    };
    return {
      edit: async (periodKey, text) => {
        if (!ownerId || !uid) throw signedOut();
        await write(saveMonthNoteEdit(ownerId, periodKey, text), (notes) => applyMonthNoteEdit(notes, periodKey, text, uid, new Date()));
      },
      remove: async (periodKey) => {
        if (!ownerId || !uid) throw signedOut();
        await write(removeMonthNote(ownerId, periodKey), (notes) => applyMonthNoteRemoval(notes, periodKey, true, uid, new Date()));
      },
      restore: async (periodKey) => {
        if (!ownerId || !uid) throw signedOut();
        await write(restoreMonthNote(ownerId, periodKey), (notes) => applyMonthNoteRemoval(notes, periodKey, false, uid, new Date()));
      },
    };
  }, [queryClient, ownerId, uid]);
}

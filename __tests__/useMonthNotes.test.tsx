/**
 * The hook of the month notes (lib/hooks/useMonthNotes.ts): nothing is read where the notes do not exist, and a write
 * reaches the cache after the server's answer and before the reread behind it. Invented figures.
 * Seen red (2026-12-21) with the query enabled when not shown, with the cache patched before the service answers,
 * with the reread asked before the patch, with a missing session passed off as a success, and with no reread after a refusal.
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MonthNote } from '@/types/monthNote';

const service = vi.hoisted(() => ({ getMonthNotes: vi.fn(), saveMonthNoteEdit: vi.fn(), removeMonthNote: vi.fn(), restoreMonthNote: vi.fn() }));
vi.mock('@/lib/services/monthNotesService', () => service);

import { useMonthNoteActions, useMonthNotes } from '@/lib/hooks/useMonthNotes';
import { queryKeys } from '@/lib/query/queryKeys';
import { monthNoteOf } from './fixtures/monthNotes';

const KEY = queryKeys.monthNotes.all('u1');
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const cached = () => client.getQueryData<MonthNote[]>(KEY);

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const mock of Object.values(service)) mock.mockReset().mockResolvedValue(undefined);
  service.getMonthNotes.mockResolvedValue([monthNoteOf()]);
});

describe('useMonthNotes', () => {
  it('reads nothing where the notes do not exist, even over a cached list', () => {
    client.setQueryData(KEY, [monthNoteOf()]);
    const { result } = renderHook(() => useMonthNotes('u1', false), { wrapper });
    expect(result.current.views).toEqual([]);
    expect(result.current.notes).toEqual([]);
    expect(service.getMonthNotes).not.toHaveBeenCalled();
  });

  it('gives the views of the notes it read', async () => {
    const { result } = renderHook(() => useMonthNotes('u1', true), { wrapper });
    await waitFor(() => expect(result.current.views.map((view) => view.periodKey)).toEqual(['2026-12']));
    expect(service.getMonthNotes).toHaveBeenCalledExactlyOnceWith('u1', { answeredOnly: false });
  });
});

describe('useMonthNoteActions', () => {
  const setup = () => {
    client.setQueryData(KEY, [monthNoteOf()]);
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useMonthNoteActions('u1', 'u2'), { wrapper });
    return { actions: result.current, invalidate };
  };

  it('patches the cache once the server answered, then rereads', async () => {
    const { actions, invalidate } = setup();
    const patch = vi.spyOn(client, 'setQueryData');
    let answer = () => {};
    service.saveMonthNoteEdit.mockReturnValue(new Promise<void>((resolve) => { answer = resolve; }));
    const saving = actions.edit('2026-12', 'Mio.');
    expect(cached()![0]).not.toHaveProperty('editedText');
    answer();
    await saving;
    expect(service.saveMonthNoteEdit).toHaveBeenCalledWith('u1', '2026-12', 'Mio.');
    expect(cached()![0]).toMatchObject({ editedText: 'Mio.', editedBy: 'u2' });
    expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: KEY });
    expect(patch.mock.invocationCallOrder[0]).toBeLessThan(invalidate.mock.invocationCallOrder[0]);
  });

  it('refuses to write without a session', async () => {
    const { result } = renderHook(() => useMonthNoteActions('u1', undefined), { wrapper });
    for (const write of [result.current.edit('2026-12', 'Mio.'), result.current.remove('2026-12'), result.current.restore('2026-12')]) {
      await expect(write).rejects.toMatchObject({ code: 'unauthenticated' });
    }
  });

  it('removes and restores the same way', async () => {
    const { actions, invalidate } = setup();
    await actions.remove('2026-12');
    expect(cached()![0]).toMatchObject({ removedBy: 'u2', removedAt: expect.any(Date) });
    await actions.restore('2026-12');
    expect(cached()![0]).not.toHaveProperty('removedAt');
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it('leaves the cache as it was when the server refuses, says so, and rereads', async () => {
    const { actions, invalidate } = setup();
    const refusal = new Error('no');
    for (const mock of [service.saveMonthNoteEdit, service.removeMonthNote, service.restoreMonthNote]) mock.mockRejectedValue(refusal);
    const before = cached();
    await expect(actions.edit('2026-12', 'Mio.')).rejects.toBe(refusal);
    await expect(actions.remove('2026-12')).rejects.toBe(refusal);
    await expect(actions.restore('2026-12')).rejects.toBe(refusal);
    expect(cached()).toBe(before);
    expect(invalidate).toHaveBeenCalledTimes(3);
  });
});

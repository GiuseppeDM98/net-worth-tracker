/**
 * lib/services/accountPresence.ts: which accounts a write is about to move are still there.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getDocs = vi.fn();
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({ collection: vi.fn(), query: vi.fn(), where: vi.fn(), getDocsFromServer: (...args: unknown[]) => getDocs(...args) }));

import { assertAccountsPresent, GONE_ACCOUNT_MESSAGE, goneAccountIds } from '@/lib/services/accountPresence';
import { describeWriteError } from '@/lib/utils/dialogNarrative';

beforeEach(() => {
  getDocs.mockReset().mockResolvedValue({ docs: [{ id: 'kept' }] });
});

describe('goneAccountIds', () => {
  it('should name the ids the owner no longer has', async () => {
    expect([...(await goneAccountIds('owner', ['kept', 'gone', undefined]))]).toEqual(['gone']);
  });

  it('should read nothing when no account is asked about', async () => {
    expect((await goneAccountIds('owner', [undefined, null])).size).toBe(0);
    expect(getDocs).not.toHaveBeenCalled();
  });
});

describe('assertAccountsPresent', () => {
  it('should refuse a gone account in the words the form shows', async () => {
    const refused = await assertAccountsPresent('owner', ['gone']).catch((error: unknown) => error);
    expect(describeWriteError(refused)).toBe(GONE_ACCOUNT_MESSAGE);
    await expect(assertAccountsPresent('owner', ['kept'])).resolves.toBeUndefined();
  });
});

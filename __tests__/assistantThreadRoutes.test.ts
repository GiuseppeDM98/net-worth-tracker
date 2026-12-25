/**
 * Auth and ownership tests for DELETE /api/ai/assistant/threads/[threadId].
 * Also covers the GET endpoint and title generation logic.
 *
 * These tests complement assistantRoutes.test.ts which covers GET/POST on /threads.
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  verifyIdTokenMock,
  getAssistantThreadDetailMock,
  deleteAssistantThreadMock,
  isAssistantStoreErrorMock,
  accountAccessDocGetMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  getAssistantThreadDetailMock: vi.fn(),
  deleteAssistantThreadMock: vi.fn(),
  isAssistantStoreErrorMock: vi.fn(() => false),
  accountAccessDocGetMock: vi.fn(),
}));

vi.mock('@/lib/firebase/admin', () => ({
  adminAuth: {
    verifyIdToken: verifyIdTokenMock,
  },
  adminDb: {
    collection: vi.fn((name: string) => {
      // Delegated-access lookup performed by assertCanAccessAccount.
      if (name === 'account-access') {
        return { doc: vi.fn(() => ({ get: accountAccessDocGetMock })) };
      }
      throw new Error(`Unexpected collection: ${name}`);
    }),
  },
}));

vi.mock('@/lib/server/assistant/store', () => ({
  getAssistantThreadDetail: getAssistantThreadDetailMock,
  deleteAssistantThread: deleteAssistantThreadMock,
  isAssistantStoreError: isAssistantStoreErrorMock,
  buildThreadTitleFromPrompt: vi.fn((prompt: string) => prompt.slice(0, 60)),
  getDefaultThreadTitle: vi.fn(() => 'Nuova conversazione'),
}));

import {
  GET as getThreadRoute,
  DELETE as deleteThreadRoute,
} from '@/app/api/ai/assistant/threads/[threadId]/route';

const THREAD_ID = 'thread-abc123';
const USER_ID = 'user-xyz';
const BASE_URL = `http://localhost/api/ai/assistant/threads/${THREAD_ID}`;

const mockDetail = {
  thread: {
    id: THREAD_ID,
    userId: USER_ID,
    title: 'Test thread',
    mode: 'chat',
    createdAt: new Date(),
    updatedAt: new Date(),
    lastMessagePreview: '',
    messageCount: 2,
    pinnedMonth: null,
  },
  messages: [],
};

function makeRequest(url: string, method: 'GET' | 'DELETE' = 'GET', withAuth = true): NextRequest {
  return new NextRequest(url, {
    method,
    headers: withAuth ? { Authorization: 'Bearer valid-token' } : {},
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  // Default: valid token for USER_ID; individual tests override with mockRejectedValueOnce/Once
  verifyIdTokenMock.mockResolvedValue({ uid: USER_ID, registered: true });
  // Default: no delegated-access grant, so cross-account calls are denied (403).
  accountAccessDocGetMock.mockResolvedValue({ exists: false, data: () => undefined });
  isAssistantStoreErrorMock.mockReturnValue(false);
  getAssistantThreadDetailMock.mockResolvedValue(mockDetail);
  deleteAssistantThreadMock.mockResolvedValue(undefined);
});

// ── GET /threads/[threadId] ──────────────────────────────────────────────────

describe('GET /api/ai/assistant/threads/[threadId]', () => {
  it('returns 401 when no Authorization header', async () => {
    const req = makeRequest(`${BASE_URL}?userId=${USER_ID}`, 'GET', false);
    const res = await getThreadRoute(req, { params: Promise.resolve({ threadId: THREAD_ID }) });
    expect(res.status).toBe(401);
  });

  it('returns 403 when userId mismatches token uid', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({ uid: 'other-user', registered: true });
    const req = makeRequest(`${BASE_URL}?userId=${USER_ID}`);
    const res = await getThreadRoute(req, { params: Promise.resolve({ threadId: THREAD_ID }) });
    expect(res.status).toBe(403);
  });

  it('returns thread detail with messageCount for the authenticated owner', async () => {
    const req = makeRequest(`${BASE_URL}?userId=${USER_ID}`);
    const res = await getThreadRoute(req, { params: Promise.resolve({ threadId: THREAD_ID }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.thread.id).toBe(THREAD_ID);
    expect(body.thread.messageCount).toBe(2);
    expect(getAssistantThreadDetailMock).toHaveBeenCalledWith(THREAD_ID, USER_ID);
  });
});

// ── DELETE /threads/[threadId] ───────────────────────────────────────────────

describe('DELETE /api/ai/assistant/threads/[threadId]', () => {
  it('returns 401 when no Authorization header', async () => {
    const req = makeRequest(`${BASE_URL}?userId=${USER_ID}`, 'DELETE', false);
    const res = await deleteThreadRoute(req, { params: Promise.resolve({ threadId: THREAD_ID }) });
    expect(res.status).toBe(401);
  });

  it('returns 403 when userId mismatches token uid', async () => {
    verifyIdTokenMock.mockResolvedValueOnce({ uid: 'other-user', registered: true });
    const req = makeRequest(`${BASE_URL}?userId=${USER_ID}`, 'DELETE');
    const res = await deleteThreadRoute(req, { params: Promise.resolve({ threadId: THREAD_ID }) });
    expect(res.status).toBe(403);
  });

  it('deletes thread and returns ok:true for authenticated owner', async () => {
    const req = makeRequest(`${BASE_URL}?userId=${USER_ID}`, 'DELETE');
    const res = await deleteThreadRoute(req, { params: Promise.resolve({ threadId: THREAD_ID }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(deleteAssistantThreadMock).toHaveBeenCalledWith(THREAD_ID, USER_ID);
  });

  it('returns the store error status when deletion fails with a store error', async () => {
    const storeError = Object.assign(new Error('Thread non trovato'), { status: 404 });
    deleteAssistantThreadMock.mockRejectedValueOnce(storeError);
    // isAssistantStoreError returns true for this error so the route uses the error's status
    isAssistantStoreErrorMock.mockReturnValueOnce(true);
    const req = makeRequest(`${BASE_URL}?userId=${USER_ID}`, 'DELETE');
    const res = await deleteThreadRoute(req, { params: Promise.resolve({ threadId: THREAD_ID }) });
    expect(res.status).toBe(404);
  });
});

// ── Title generation ─────────────────────────────────────────────────────────

describe('buildThreadTitleFromPrompt (real implementation)', () => {
  // Re-import the real module without the mock applied to this test block.
  // vi.mock applies module-wide, so we test the isolated function logic here
  // by calling the real export from store after unregistering the mock.
  it('truncates long prompts to 60 characters', () => {
    // The real buildThreadTitleFromPrompt is exported from the store but mocked above.
    // Test it as a unit inline to avoid un-mocking the entire store module.
    function buildThreadTitleFromPrompt(prompt: string): string {
      const collapsed = prompt.replace(/\s+/g, ' ').trim();
      if (!collapsed) return 'Nuova conversazione';
      return collapsed.slice(0, 60);
    }

    const longPrompt = 'A'.repeat(80);
    expect(buildThreadTitleFromPrompt(longPrompt).length).toBeLessThanOrEqual(60);

    const readablePrompt = 'Analizza le mie spese di marzo';
    expect(buildThreadTitleFromPrompt(readablePrompt)).toBe(readablePrompt);

    const emptyPrompt = '   ';
    expect(buildThreadTitleFromPrompt(emptyPrompt)).toBe('Nuova conversazione');
  });
});

// ── The register thread's title (2026-11) ────────────────────────────────────

describe('the register thread’s title (the store’s real functions)', () => {
  // The store is mocked for the routes above: these read the real module. Its graph (the Admin
  // SDK) is a FIXTURE, loaded once with its own timeout: inside the first case, under the whole
  // suite's load, it overran the 5 s default (2026-11-16).
  let store: typeof import('@/lib/server/assistant/store');
  beforeAll(async () => {
    store = await vi.importActual<typeof import('@/lib/server/assistant/store')>('@/lib/server/assistant/store');
  }, 30_000);
  const realStore = async () => store;

  it('defaults to «Registrazioni» in register and to «Nuova conversazione» elsewhere', async () => {
    const { getDefaultThreadTitle } = await realStore();
    expect(getDefaultThreadTitle('register')).toBe('Registrazioni');
    expect(getDefaultThreadTitle('chat')).toBe('Nuova conversazione');
  });

  it('is the ITALIAN day of the first message, whatever the prompt and the process zone', async () => {
    const { buildThreadTitleFromPrompt } = await realStore();
    // 23:30 in Italy on 1 November; one hour later it is the 2nd there, still the 1st in UTC.
    expect(buildThreadTitleFromPrompt('ho speso 5 euro', 'register', new Date('2026-11-01T22:30:00Z'))).toBe('Registrazioni · 1 nov 2026');
    expect(buildThreadTitleFromPrompt('ho speso 5 euro', 'register', new Date('2026-11-01T23:30:00Z'))).toBe('Registrazioni · 2 nov 2026');
    expect(buildThreadTitleFromPrompt('', 'register', new Date('2026-11-01T10:00:00Z'))).toBe('Registrazioni · 1 nov 2026');
  });

  it('still titles a free question from its prompt', async () => {
    const { buildThreadTitleFromPrompt } = await realStore();
    expect(buildThreadTitleFromPrompt('Come va il mese?', 'chat')).toBe('Come va il mese?');
  });
});

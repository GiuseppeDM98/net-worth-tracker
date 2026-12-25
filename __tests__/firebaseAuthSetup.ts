import { vi } from 'vitest';

/**
 * `@/lib/firebase/auth` holds the real Firebase app: no test may load it. The test files mock
 * `@/lib/firebase/config`, some with the `auth` their case needs: this hands the same `auth` to the
 * modules that import it from the auth module (lib/utils/authFetch.ts, contexts/AuthContext.tsx), so
 * those mocks stay the one place a test says who is signed in. `'auth' in config`, not `config.auth`:
 * reading an export a mock does not define throws. A test that wants the real module says
 * `vi.unmock('@/lib/firebase/auth')` (__tests__/emulatorProject.test.ts).
 *
 * A test that reaches the auth module without mocking `@/lib/firebase/config` hangs until its timeout: the
 * real config imports ./auth, which is still being built here. The cure is that mock.
 */
vi.mock('@/lib/firebase/auth', async () => {
  const config: Record<string, unknown> = await import('@/lib/firebase/config');
  return { auth: 'auth' in config ? config.auth : { currentUser: null }, app: {}, USES_EMULATOR: false };
});

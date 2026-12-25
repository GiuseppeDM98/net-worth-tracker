/**
 * The custom claims of a throwaway account, as the Admin SDK's `setCustomUserClaims` writes them. A user made with
 * `accounts:signUp` is not registered: the rules and the routes refuse them until the claim is set AND a new
 * token is minted. A helper, not a spec: no project collects it.
 */
import { expect } from '@playwright/test';
import { AUTH_EMULATOR_HOST, BASE_PROJECT_ID } from './emulator';

export async function setClaims(uid: string, claims: Record<string, unknown>): Promise<void> {
  const res = await fetch(`http://${AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/projects/${BASE_PROJECT_ID}/accounts:update`, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ localId: uid, customAttributes: JSON.stringify(claims) }),
  });
  expect(res.ok, `set claims: ${res.status}`).toBe(true);
}

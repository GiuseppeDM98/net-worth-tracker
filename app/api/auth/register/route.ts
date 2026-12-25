import { NextRequest, NextResponse } from 'next/server';
import { getApiAuthErrorResponse, verifyCaller } from '@/lib/server/apiAuth';
import { registerUser } from '@/lib/server/registration';

const MAX_NAME_LENGTH = 100;

/**
 * POST /api/auth/register
 *
 * Registers the caller. The address comes from their Auth user, never from the body. After a 200 the
 * client mints its token again: the claim that opens the account is only in the next one.
 *
 * Request body: { displayName?: string }
 * - 200: { registered: true }
 * - 403: { code: 'registration/not-allowed' } — a user just created, with no `users/{uid}`, has been deleted
 */
export async function POST(request: NextRequest) {
  try {
    const caller = await verifyCaller(request);
    const body = await request.json().catch(() => null);
    const displayName = typeof body?.displayName === 'string' ? body.displayName.trim().slice(0, MAX_NAME_LENGTH) : '';

    if (!(await registerUser(caller.uid, displayName))) {
      return NextResponse.json({ code: 'registration/not-allowed' }, { status: 403 });
    }
    return NextResponse.json({ registered: true });
  } catch (error) {
    const authResponse = getApiAuthErrorResponse(error);
    if (authResponse) return authResponse;
    console.error('[auth/register] failed:', error);
    return NextResponse.json({ error: 'Registrazione non riuscita' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { z } from 'zod';
import { assertCanAccessAccount, assertNotDemo, getApiAuthErrorResponse, requireFirebaseAuth } from '@/lib/server/apiAuth';
import { parseOr400 } from '@/lib/server/validation';
import { MonthNoteNotFoundError, editMonthNote, removeMonthNote, restoreMonthNote } from '@/lib/server/monthNoteStore';
import { MONTH_NOTE_EDIT_MAX_CHARS } from '@/lib/utils/monthNoteView';

/**
 * What a person may change of a month note the app wrote — the store is write-denied to the client.
 * PATCH { userId, text }: the user's text in place of the model's. DELETE { userId }: removed (kept, shown
 * nowhere). POST { userId }: the removal taken back. The owner or a member of the account; never the demo account.
 */
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const ownerSchema = z.object({ userId: z.string().min(1) });
const editSchema = ownerSchema.extend({ text: z.string().trim().min(1).max(MONTH_NOTE_EDIT_MAX_CHARS) });

type Context = { params: Promise<{ period: string }> };

interface Asked<T> {
  decodedToken: DecodedIdToken;
  ownerId: string;
  period: string;
  body: T;
}

/** The caller, the month and the body, checked; or the refusal to answer with. */
async function readAsked<T extends { userId: string }>(request: NextRequest, context: Context, schema: z.ZodType<T>): Promise<Asked<T> | NextResponse> {
  const decodedToken = await requireFirebaseAuth(request);
  // With the AI off the notes do not exist: on the server too, not only on the pages.
  if (process.env.NEXT_PUBLIC_ASSISTANT_AI_ENABLED === 'false') return NextResponse.json({ error: 'Non disponibile' }, { status: 403 });
  const { period } = await context.params;
  if (!PERIOD.test(period)) return NextResponse.json({ error: 'Invalid period' }, { status: 400 });
  const parsed = parseOr400(schema, await request.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  await assertCanAccessAccount(decodedToken, parsed.data.userId);
  return { decodedToken, ownerId: parsed.data.userId, period, body: parsed.data };
}

async function answer(run: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await run();
  } catch (error) {
    const authResponse = getApiAuthErrorResponse(error);
    if (authResponse) return authResponse;
    if (error instanceof MonthNoteNotFoundError) return NextResponse.json({ error: 'Nota non trovata' }, { status: 404 });
    console.error('[month-notes] write failed:', error);
    return NextResponse.json({ error: 'Errore interno' }, { status: 500 });
  }
}

// The demo's refusal is spelled out in each handler: `__tests__/demoGuard.test.ts` reads them one by one.
export async function PATCH(request: NextRequest, context: Context) {
  return answer(async () => {
    const asked = await readAsked(request, context, editSchema);
    if (asked instanceof NextResponse) return asked;
    assertNotDemo(asked.decodedToken, asked.ownerId);
    await editMonthNote(asked.ownerId, asked.period, asked.body.text, asked.decodedToken.uid, new Date());
    return NextResponse.json({ success: true });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return answer(async () => {
    const asked = await readAsked(request, context, ownerSchema);
    if (asked instanceof NextResponse) return asked;
    assertNotDemo(asked.decodedToken, asked.ownerId);
    await removeMonthNote(asked.ownerId, asked.period, asked.decodedToken.uid, new Date());
    return NextResponse.json({ success: true });
  });
}

export async function POST(request: NextRequest, context: Context) {
  return answer(async () => {
    const asked = await readAsked(request, context, ownerSchema);
    if (asked instanceof NextResponse) return asked;
    assertNotDemo(asked.decodedToken, asked.ownerId);
    await restoreMonthNote(asked.ownerId, asked.period);
    return NextResponse.json({ success: true });
  });
}

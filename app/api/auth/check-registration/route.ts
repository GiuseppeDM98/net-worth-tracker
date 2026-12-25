import { NextRequest, NextResponse } from 'next/server';
import { isRegistrationAllowed } from '@/lib/server/registrationPolicy';

/**
 * POST /api/auth/check-registration
 *
 * Tells the registration form, before it creates an Auth user, whether an address may register. A courtesy to
 * whoever would be refused: the decision is /api/auth/register's, on the address of the Auth user.
 *
 * Request body:
 * {
 *   "email": "user@example.com"
 * }
 *
 * Response:
 * - 200: { allowed: true } - Registration is permitted
 * - 403: { allowed: false, code: "registration/not-allowed", message: "..." } - Registration is blocked
 * - 400: { error: "..." } - Invalid request
 * - 500: { error: "..." } - Server error
 */
export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const { email } = body;

    // Validate email parameter
    if (!email || typeof email !== 'string') {
      return NextResponse.json(
        { error: 'Email is required and must be a string' },
        { status: 400 }
      );
    }

    // Normalize email to lowercase for comparison
    const normalizedEmail = email.toLowerCase().trim();

    // Check if registration is allowed for this email
    const allowed = isRegistrationAllowed(normalizedEmail);

    if (!allowed) {
      // Mask the email to avoid logging PII: keep first char + *** + @domain
      const atIdx = normalizedEmail.indexOf('@');
      const maskedEmail =
        atIdx > 0
          ? `${normalizedEmail[0]}***${normalizedEmail.slice(atIdx)}`
          : '***';
      console.warn(
        `[REGISTRATION_BLOCKED] Registration attempt blocked for email: ${maskedEmail} at ${new Date().toISOString()}`
      );

      return NextResponse.json(
        {
          allowed: false,
          // A stable code, so the client says the refusal in its own words instead of
          // printing this message: lib/utils/authNarrative.ts owns the sentence the
          // reader sees, and it must not drift with a copy edit made here.
          code: 'registration/not-allowed',
          message: 'Le registrazioni sono attualmente chiuse o la tua email non è autorizzata.',
        },
        { status: 403 }
      );
    }

    // Registration is allowed
    return NextResponse.json({ allowed: true });
  } catch (error) {
    console.error('[REGISTRATION_CHECK_ERROR]', error);

    // Don't expose internal error details to the client
    return NextResponse.json(
      { error: 'Si è verificato un errore durante la verifica. Riprova più tardi.' },
      { status: 500 }
    );
  }
}

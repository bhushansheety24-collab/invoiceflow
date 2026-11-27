import { createSessionToken, sessionCookie, verifyDashboardPassword } from '@/lib/session';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { success: false, error: { code: 'INVALID_REQUEST', message: 'A JSON body is required.' } },
      { status: 400 },
    );
  }

  const password =
    body && typeof body === 'object' && 'password' in body
      ? (body as { password?: unknown }).password
      : undefined;

  if (typeof password !== 'string' || password.length === 0) {
    return Response.json(
      { success: false, error: { code: 'INVALID_REQUEST', message: 'Password is required.' } },
      { status: 400 },
    );
  }

  try {
    if (!(await verifyDashboardPassword(password))) {
      return Response.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Incorrect password.' } },
        { status: 401 },
      );
    }
    const token = await createSessionToken();
    return Response.json(
      { success: true, data: { authenticated: true } },
      { status: 200, headers: { 'Set-Cookie': sessionCookie(token) } },
    );
  } catch {
    return Response.json(
      {
        success: false,
        error: {
          code: 'CONFIG_ERROR',
          message: 'Dashboard authentication is not configured. Set SESSION_SECRET and DASHBOARD_PASSWORD_HASH.',
        },
      },
      { status: 500 },
    );
  }
}

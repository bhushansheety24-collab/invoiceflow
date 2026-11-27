import { clearedSessionCookie } from '@/lib/session';

export async function POST() {
  return Response.json(
    { success: true, data: { authenticated: false } },
    { headers: { 'Set-Cookie': clearedSessionCookie() } },
  );
}

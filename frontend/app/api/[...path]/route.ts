import { handleApiRequest } from '@/lib/server/api-handler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// Public demo mode: no session gate. DATABASE_URL is read only on the server.
async function handler(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  return handleApiRequest(request, path);
}

export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };

const BACKEND_API_URL = (process.env.BACKEND_API_URL ?? 'http://localhost:4000').trim().replace(/\/$/, '');

function configError() {
  return Response.json(
    {
      success: false,
      error: { code: 'CONFIG_ERROR', message: 'API_KEY is not configured on the frontend server.' },
    },
    { status: 500 },
  );
}

async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
  // Public demo mode: no session gate. API_KEY is read and injected only here,
  // on the server; it is never sent to the browser.
  const apiKey = (process.env.API_KEY ?? '').trim();
  if (!apiKey) return configError();

  const { path } = await context.params;
  const url = new URL(`${BACKEND_API_URL}/${path.map(encodeURIComponent).join('/')}`);
  const incoming = new URL(request.url);
  incoming.searchParams.forEach((value, key) => url.searchParams.set(key, value));

  const method = request.method;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: method === 'GET' || method === 'HEAD' ? undefined : await request.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    return Response.json(
      {
        success: false,
        error: {
          code: timedOut ? 'BACKEND_TIMEOUT' : 'BACKEND_UNAVAILABLE',
          message: timedOut
            ? 'The InvoiceFlow backend did not respond in time.'
            : 'The InvoiceFlow backend is unreachable.',
        },
      },
      { status: timedOut ? 504 : 502 },
    );
  }

  return new Response(response.body, {
    status: response.status,
    headers: { 'Content-Type': response.headers.get('content-type') ?? 'application/json' },
  });
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PATCH,
  proxy as DELETE,
};

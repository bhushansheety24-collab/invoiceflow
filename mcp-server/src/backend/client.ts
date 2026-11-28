export interface BackendSuccess<T> {
  success: true;
  data: T;
}

export interface BackendFailure {
  success: false;
  error: { code: string; message: string; details?: unknown };
}

export type BackendEnvelope<T> = BackendSuccess<T> | BackendFailure;

export class BackendError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'BackendError';
  }
}

export interface CallOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: Record<string, unknown>;
  query?: Record<string, string | number | undefined>;
}

// Diagnostics must never include the API key, bearer tokens, or full URLs with
// embedded credentials. Only the origin, path, status and a redacted snippet
// of a non-JSON response body are logged.
function redactSnippet(text: string): string {
  return text
    .replace(/\b[a-f0-9]{32,}\b/gi, '<redacted>')
    .replace(/\b(?:sk|pk)_[A-Za-z0-9_-]{16,}\b/g, '<redacted>')
    .slice(0, 200);
}

function logBackendFailure(details: Record<string, unknown>): void {
  console.error('[InvoiceFlow MCP] backend request failed', JSON.stringify(details));
}

export class BackendClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly timeoutMs = 15_000,
  ) {}

  async call<T>(path: string, options: CallOptions = {}): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
    }

    const origin = url.origin;
    const route = url.pathname;
    const method = options.method ?? 'GET';
    const startedAt = Date.now();

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-api-key': this.apiKey,
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      logBackendFailure({
        phase: 'fetch',
        origin,
        route,
        method,
        error: error instanceof Error ? error.name : 'unknown',
        durationMs: Date.now() - startedAt,
      });
      throw new BackendError(502, 'BACKEND_UNAVAILABLE', 'Could not reach the InvoiceFlow backend.');
    }

    let text: string;
    try {
      text = await response.text();
    } catch (error) {
      logBackendFailure({
        phase: 'read',
        origin,
        route,
        method,
        status: response.status,
        error: error instanceof Error ? error.name : 'unknown',
        durationMs: Date.now() - startedAt,
      });
      throw new BackendError(502, 'BACKEND_UNAVAILABLE', 'Could not read the InvoiceFlow backend response.');
    }

    let envelope: BackendEnvelope<T>;
    try {
      envelope = JSON.parse(text) as BackendEnvelope<T>;
    } catch {
      logBackendFailure({
        phase: 'decode',
        origin,
        route,
        method,
        status: response.status,
        contentType: response.headers.get('content-type') ?? '(none)',
        body: redactSnippet(text),
        durationMs: Date.now() - startedAt,
      });
      throw new BackendError(
        response.status,
        'INVALID_BACKEND_RESPONSE',
        `Backend returned a non-JSON response (HTTP ${response.status}).`,
      );
    }

    if (!response.ok || envelope.success !== true) {
      const error = envelope.success === false ? envelope.error : undefined;
      logBackendFailure({
        phase: 'backend-error',
        origin,
        route,
        method,
        status: response.status,
        code: error?.code ?? 'BACKEND_ERROR',
        durationMs: Date.now() - startedAt,
      });
      throw new BackendError(
        response.status,
        error?.code ?? 'BACKEND_ERROR',
        error?.message ?? `Backend request failed with HTTP ${response.status}.`,
        error?.details,
      );
    }

    return envelope.data;
  }
}

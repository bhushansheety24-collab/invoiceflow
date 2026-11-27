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

    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method ?? 'GET',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-api-key': this.apiKey,
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new BackendError(502, 'BACKEND_UNAVAILABLE', `Could not reach the InvoiceFlow backend: ${reason}`);
    }

    let envelope: BackendEnvelope<T>;
    try {
      envelope = (await response.json()) as BackendEnvelope<T>;
    } catch {
      throw new BackendError(
        response.status,
        'INVALID_BACKEND_RESPONSE',
        `Backend returned a non-JSON response (HTTP ${response.status}).`,
      );
    }

    if (!response.ok || envelope.success !== true) {
      const error = envelope.success === false ? envelope.error : undefined;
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

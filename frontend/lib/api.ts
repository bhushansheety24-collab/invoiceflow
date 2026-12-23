import type {
  DashboardStats,
  Invoice,
  InvoiceInput,
  InvoiceList,
  WorkspaceSettings,
} from './types';

interface Envelope<T> {
  success: boolean;
  data: T;
  error?: { code: string; message: string; details?: unknown };
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(ms) && ms > 0 ? ms : undefined;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path.replace(/^\//, '')}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 429) {
    throw new ApiError(
      'The server is busy right now. Please wait a minute, then try again.',
      429,
      parseRetryAfter(response.headers.get('retry-after')),
    );
  }

  let envelope: Envelope<T>;
  try {
    envelope = (await response.json()) as Envelope<T>;
  } catch {
    throw new ApiError(`Request failed with HTTP ${response.status}.`, response.status);
  }
  if (!response.ok || !envelope.success) {
    throw new ApiError(
      envelope.error?.message ?? `Request failed with HTTP ${response.status}.`,
      response.status,
    );
  }
  return envelope.data;
}

export const api = {
  stats: () => request<DashboardStats>('dashboard/stats'),
  invoices: (params: URLSearchParams) => request<InvoiceList>(`invoices?${params.toString()}`),
  invoice: (id: string) => request<Invoice>(`invoices/${encodeURIComponent(id)}`),
  approvals: () => request<Array<Record<string, unknown>>>('approvals'),
  createInvoice: (input: InvoiceInput) =>
    request<Invoice>('invoices', { method: 'POST', body: JSON.stringify(input) }),
  updateInvoice: (id: string, input: Partial<InvoiceInput>) =>
    request<Invoice>(`invoices/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  deleteInvoice: (id: string) =>
    request<{ id: string; deleted: boolean }>(`invoices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  decide: (id: string, action: 'approve' | 'reject', comments: string) =>
    request<Invoice>(`invoices/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      body: JSON.stringify({ comments }),
    }),
  settings: () => request<WorkspaceSettings>('settings'),
  updateSettings: (input: Partial<WorkspaceSettings>) =>
    request<WorkspaceSettings>('settings', { method: 'PATCH', body: JSON.stringify(input) }),
};

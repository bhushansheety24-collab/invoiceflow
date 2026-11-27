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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path.replace(/^\//, '')}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  let envelope: Envelope<T>;
  try {
    envelope = (await response.json()) as Envelope<T>;
  } catch {
    throw new Error(`Request failed with HTTP ${response.status}.`);
  }
  if (response.status === 401 && typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
    window.location.assign(`/login?next=${next}`);
    throw new Error('Session expired. Sign in again.');
  }
  if (!response.ok || !envelope.success) {
    throw new Error(envelope.error?.message ?? `Request failed with HTTP ${response.status}.`);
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

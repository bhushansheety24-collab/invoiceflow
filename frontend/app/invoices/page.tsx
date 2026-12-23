'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { Invoice, InvoiceInput } from '@/lib/types';
import { formatDate, formatMoney, statusClasses } from '@/lib/utils';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Skeleton } from '@/components/ui/primitives';
import { PageHeader } from '@/components/ui/page-header';
import { InvoiceFormDialog } from '@/components/invoices/invoice-form-dialog';
import { InvoiceDetailDialog } from '@/components/invoices/invoice-detail-dialog';

const statuses = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'PAID'] as const;
type StatusFilter = (typeof statuses)[number];

export default function InvoicesPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({
    page: String(page),
    limit: '10',
    sortBy,
    sortOrder,
    ...(debouncedSearch ? { vendorName: debouncedSearch } : {}),
    ...(status !== 'ALL' ? { status } : {}),
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['invoices', params.toString()],
    queryFn: () => api.invoices(params),
  });
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.settings });

  const invalidate = () => void queryClient.invalidateQueries();

  const save = useMutation({
    mutationFn: ({ id, input }: { id?: string; input: InvoiceInput }) =>
      id ? api.updateInvoice(id, input) : api.createInvoice(input),
    onSuccess: (_result, variables) => {
      toast.success(variables.id ? 'Invoice updated.' : 'Invoice created.');
      setFormOpen(false);
      setEditing(null);
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteInvoice(id),
    onSuccess: () => {
      toast.success('Invoice deleted.');
      if (data?.items.length === 1 && page > 1) setPage(page - 1);
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  function openCreate() { setEditing(null); setFormOpen(true); }
  function openEdit(invoice: Invoice) { setEditing(invoice); setFormOpen(true); }

  function exportCsv() {
    if (!data?.items.length) { toast.info('Nothing on this page to export.'); return; }
    const escape = (value: string) => {
      // Prevent spreadsheet formula injection from vendor/description text.
      const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = [
      ['Invoice Number', 'Vendor', 'Description', 'Amount', 'Currency', 'Issue Date', 'Due Date', 'Status'],
      ...data.items.map((invoice) => [
        invoice.invoiceNumber, invoice.vendorName, invoice.description, invoice.amount,
        invoice.currency, invoice.issueDate, invoice.dueDate, invoice.status,
      ]),
    ];
    const csv = rows.map((row) => row.map(escape).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'invoiceflow-invoices.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <div>
      <PageHeader
        title="Invoices"
        description="Create, search, edit and export real invoice records."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportCsv}><Download size={15} /> Export current page</Button>
            <Button onClick={openCreate}><Plus size={15} /> New invoice</Button>
          </div>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <Input className="pl-9" placeholder="Search by vendor…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <div className="flex gap-2 overflow-x-auto">
            {statuses.map((item) => (
              <button
                key={item}
                onClick={() => { setStatus(item); setPage(1); }}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition ${status === item ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {item === 'ALL' ? 'All' : item.charAt(0) + item.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
          <select
            aria-label="Sort invoices"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-600"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [field, direction] = e.target.value.split(':');
              setSortBy(field);
              setSortOrder(direction as 'asc' | 'desc');
            }}
          >
            <option value="createdAt:desc">Newest first</option>
            <option value="createdAt:asc">Oldest first</option>
            <option value="dueDate:asc">Due soon</option>
            <option value="amount:desc">Highest amount</option>
            <option value="vendorName:asc">Vendor A–Z</option>
          </select>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-5">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : isError ? (
          <div className="p-5"><ErrorState message={error instanceof Error ? error.message : 'Failed to load invoices.'} onRetry={() => void refetch()} /></div>
        ) : !data?.items.length ? (
          <EmptyState
            title="No invoices found"
            description="Adjust your filters, or create an invoice here or from Claude."
            action={<Button onClick={openCreate}><Plus size={15} /> New invoice</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="p-3 font-medium">Invoice</th>
                  <th className="p-3 font-medium">Vendor</th>
                  <th className="p-3 font-medium">Amount</th>
                  <th className="p-3 font-medium">Due</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((invoice) => (
                  <tr key={invoice.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                    <td className="p-3 text-xs text-slate-500">{invoice.invoiceNumber}{invoice.isDemo ? <Badge className="ml-2" tone="slate">Demo</Badge> : null}</td>
                    <td className="p-3">
                      <p className="font-medium text-slate-800">{invoice.vendorName}</p>
                      <p className="max-w-[260px] truncate text-xs text-slate-500">{invoice.description}</p>
                    </td>
                    <td className="p-3 font-medium tabular-nums">{formatMoney(invoice.amount, invoice.currency)}</td>
                    <td className="p-3 text-slate-600">{formatDate(invoice.dueDate)}</td>
                    <td className="p-3"><Badge className={statusClasses(invoice.status)}>{invoice.status}</Badge></td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" aria-label="View invoice" onClick={() => setDetailId(invoice.id)}><Eye size={15} /></Button>
                        <Button variant="ghost" size="icon" aria-label="Edit invoice" disabled={invoice.status === 'PAID'} onClick={() => openEdit(invoice)}><Pencil size={15} /></Button>
                        <Button variant="ghost" size="icon" aria-label="Delete invoice" disabled={invoice.status !== 'PENDING' || remove.isPending} onClick={() => { if (confirm(`Delete ${invoice.invoiceNumber}?`)) remove.mutate(invoice.id); }}><Trash2 size={15} /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.meta.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-200 p-4 text-xs text-slate-500">
            <span>{data.meta.total} invoices · page {data.meta.page} of {data.meta.totalPages}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= data.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        ) : null}
      </Card>

      <InvoiceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        invoice={editing}
        defaultCurrency={settings?.defaultCurrency ?? 'INR'}
        onSubmit={(input) => save.mutate({ id: editing?.id, input })}
        submitting={save.isPending}
      />
      <InvoiceDetailDialog invoiceId={detailId} onOpenChange={(open) => !open && setDetailId(null)} />
    </div>
  );
}

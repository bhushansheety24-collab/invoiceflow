'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';
import { api } from '@/lib/api';
import type { Invoice } from '@/lib/types';
import { formatDate, formatMoney } from '@/lib/utils';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, ErrorState, Skeleton, Textarea } from '@/components/ui/primitives';
import { PageHeader } from '@/components/ui/page-header';
import { Dialog, DialogContent } from '@/components/ui/dialog';

export default function ApprovalsPage() {
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<{ invoice: Invoice; action: 'approve' | 'reject' } | null>(null);
  const [comments, setComments] = useState('');

  const pending = useQuery({
    queryKey: ['pending-invoices'],
    queryFn: () => api.invoices(new URLSearchParams({ status: 'PENDING', limit: '100' })),
  });
  const history = useQuery({ queryKey: ['approvals'], queryFn: api.approvals });

  const decide = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api.decide(id, action, comments),
    onSuccess: (_result, variables) => {
      toast.success(variables.action === 'approve' ? 'Invoice approved.' : 'Invoice rejected.');
      setTarget(null);
      setComments('');
      void queryClient.invalidateQueries();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div>
      <PageHeader title="Approvals" description="Review pending invoices and inspect the full decision history." />

      <Card>
        <CardHeader>
          <CardTitle>Pending approvals</CardTitle>
          <p className="text-xs text-slate-500">
            {pending.data?.meta.total ?? 0} invoice(s) waiting for a decision
            {(pending.data?.meta.total ?? 0) > 100 ? ' · showing the first 100' : ''}
          </p>
        </CardHeader>
        <CardContent>
          {pending.isLoading ? (
            <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
          ) : pending.isError ? (
            <ErrorState message={pending.error instanceof Error ? pending.error.message : 'Failed to load pending invoices.'} onRetry={() => void pending.refetch()} />
          ) : !pending.data?.items.length ? (
            <EmptyState title="Nothing to review" description="All invoices have a decision. New invoices created through Claude will appear here." />
          ) : (
            <div className="divide-y divide-slate-100">
              {pending.data.items.map((invoice) => (
                <div key={invoice.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-slate-900">{invoice.vendorName}</p>
                      {invoice.isDemo ? <Badge tone="slate">Demo</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{invoice.invoiceNumber} · {invoice.description}</p>
                    <p className="mt-1 text-xs text-slate-500">Due {formatDate(invoice.dueDate)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold tabular-nums text-slate-800">{formatMoney(invoice.amount, invoice.currency)}</span>
                    <Button variant="success" size="sm" onClick={() => { setTarget({ invoice, action: 'approve' }); setComments(''); }}><Check size={14} /> Approve</Button>
                    <Button variant="outline" size="sm" onClick={() => { setTarget({ invoice, action: 'reject' }); setComments(''); }}><X size={14} /> Reject</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Approval history</CardTitle>
          <p className="text-xs text-slate-500">Every decision is persisted with its comments.</p>
        </CardHeader>
        <CardContent>
          {history.isLoading ? (
            <Skeleton className="h-24" />
          ) : history.isError ? (
            <ErrorState message={history.error instanceof Error ? history.error.message : 'Failed to load approval history.'} onRetry={() => void history.refetch()} />
          ) : !history.data?.length ? (
            <EmptyState title="No decisions yet" description="Approve or reject an invoice to build the audit trail." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="p-2 font-medium">Invoice</th><th className="p-2 font-medium">Vendor</th><th className="p-2 font-medium">Decision</th><th className="p-2 font-medium">Comments</th><th className="p-2 font-medium">Date</th></tr></thead>
                <tbody>
                  {history.data.map((item) => (
                    <tr key={String(item.id)} className="border-b border-slate-100 last:border-0">
                      <td className="p-2 text-xs text-slate-500">{String(item.invoiceNumber)}</td>
                      <td className="p-2 font-medium text-slate-800">{String(item.vendorName)}</td>
                      <td className="p-2"><Badge>{String(item.status)}</Badge></td>
                      <td className="p-2 text-slate-600">{item.comments ? String(item.comments) : '—'}</td>
                      <td className="p-2 text-xs text-slate-500">{new Date(String(item.createdAt)).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(target)} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent
          title={target?.action === 'approve' ? 'Approve invoice' : 'Reject invoice'}
          description={target ? `${target.invoice.invoiceNumber} · ${target.invoice.vendorName}` : undefined}
        >
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600" htmlFor="comments">Comments (optional)</label>
              <Textarea id="comments" maxLength={1000} value={comments} onChange={(e) => setComments(e.target.value)} placeholder="Add context for the audit trail…" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
              <Button
                variant={target?.action === 'approve' ? 'success' : 'danger'}
                disabled={decide.isPending}
                onClick={() => target && decide.mutate({ id: target.invoice.id, action: target.action })}
              >
                {decide.isPending ? 'Saving…' : target?.action === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

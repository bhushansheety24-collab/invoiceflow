'use client';

import { useQuery } from '@tanstack/react-query';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { formatDate, formatMoney, statusClasses } from '@/lib/utils';
import type { Invoice } from '@/lib/types';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-2.5 last:border-0">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="text-right text-sm font-medium text-slate-800">{children}</span>
    </div>
  );
}

export function InvoiceDetailDialog({
  invoiceId,
  onOpenChange,
}: {
  invoiceId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['invoice', invoiceId],
    queryFn: () => api.invoice(invoiceId as string),
    enabled: Boolean(invoiceId),
  });

  return (
    <Dialog open={Boolean(invoiceId)} onOpenChange={onOpenChange}>
      <DialogContent title={data ? data.invoiceNumber : 'Invoice details'} description={data ? data.vendorName : undefined} className="max-w-xl">
        {isLoading ? (
          <div className="space-y-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-9" />)}</div>
        ) : isError || !data ? (
          <p className="text-sm text-rose-600">Failed to load invoice details.</p>
        ) : (
          <>
            <div className="mb-4 flex items-center gap-2">
              <Badge className={statusClasses(data.status)}>{data.status}</Badge>
              {data.isDemo ? <Badge tone="slate">Demo data</Badge> : null}
            </div>
            <Row label="Amount">{formatMoney(data.amount, data.currency)}</Row>
            <Row label="Description">{data.description}</Row>
            <Row label="Issued">{formatDate(data.issueDate)}</Row>
            <Row label="Due date">{formatDate(data.dueDate)}</Row>
            <Row label="Created">{new Date(data.createdAt).toLocaleString()}</Row>
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Approval history</p>
              {data.approvals?.length ? (
                <div className="space-y-2">
                  {data.approvals.map((approval) => (
                    <div key={approval.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between">
                        <Badge className={statusClasses(approval.status)}>{approval.status}</Badge>
                        <span className="text-[11px] text-slate-400">{new Date(approval.createdAt).toLocaleString()}</span>
                      </div>
                      {approval.comments ? <p className="mt-2 text-sm text-slate-600">{approval.comments}</p> : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">No approval decisions recorded yet.</p>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

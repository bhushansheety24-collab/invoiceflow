'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, CheckCircle2, Clock3, FileText, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate, formatMoney, statusClasses } from '@/lib/utils';
import { Badge, Card, CardContent, CardHeader, CardTitle, ErrorState, Skeleton } from '@/components/ui/primitives';
import { PageHeader } from '@/components/ui/page-header';

const statusColors: Record<string, string> = {
  PENDING: '#f59e0b',
  APPROVED: '#10b981',
  REJECTED: '#f43f5e',
  PAID: '#6366f1',
};

export default function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: api.stats,
  });

  if (isLoading) {
    return (
      <div>
        <Skeleton className="mb-6 h-8 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="mt-6 h-80" />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState message={error instanceof Error ? error.message : 'Failed to load dashboard.'} onRetry={() => void refetch()} />;
  }

  const cards = [
    { label: 'Total invoices', value: String(data.totalInvoices), icon: FileText, tint: 'bg-indigo-50 text-indigo-600' },
    { label: 'Pending approvals', value: String(data.pendingApprovals), icon: Clock3, tint: 'bg-amber-50 text-amber-600' },
    { label: 'Approved invoices', value: String(data.approvedInvoices), icon: CheckCircle2, tint: 'bg-emerald-50 text-emerald-600' },
    { label: 'Outstanding', value: formatMoney(data.totalOutstandingAmount, data.outstandingCurrency), icon: Wallet, tint: 'bg-sky-50 text-sky-600' },
  ];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Current invoices and approvals stored in InvoiceFlow, refreshed every 30 seconds."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{card.label}</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{card.value}</p>
                </div>
                <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${card.tint}`}>
                  <card.icon size={18} />
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Monthly invoice overview</CardTitle>
            <p className="text-xs text-slate-500">Invoice count by creation month · last 12 months</p>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyOverview} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                <Tooltip cursor={{ fill: '#eef2ff' }} contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0' }} />
                <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Invoice status</CardTitle>
            <p className="text-xs text-slate-500">{data.totalInvoices} invoices total</p>
          </CardHeader>
          <CardContent className="flex h-72 flex-col">
            <div className="min-h-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.statusBreakdown.filter((row) => row.count > 0)}
                    dataKey="count"
                    nameKey="status"
                    innerRadius={45}
                    outerRadius={68}
                    paddingAngle={3}
                  >
                    {data.statusBreakdown.filter((row) => row.count > 0).map((row) => (
                      <Cell key={row.status} fill={statusColors[row.status]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 grid shrink-0 grid-cols-2 gap-x-4 gap-y-1">
              {data.statusBreakdown.map((row) => (
                <div key={row.status} className="flex min-w-0 items-center gap-2 text-xs text-slate-600">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: statusColors[row.status] }} />
                  <span className="truncate capitalize">{row.status.toLowerCase()}</span>
                  <span className="ml-auto shrink-0 font-medium tabular-nums text-slate-900">{row.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Recent invoices</CardTitle>
            <p className="text-xs text-slate-500">Newest records across the workspace</p>
          </div>
          <Link href="/invoices" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700">
            View all <ArrowUpRight size={14} />
          </Link>
        </CardHeader>
        <CardContent>
          {data.recentInvoices.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No invoices yet. Create one from Claude or the Invoices page.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="pb-2 font-medium">Vendor</th>
                    <th className="pb-2 font-medium">Amount</th>
                    <th className="pb-2 font-medium">Due</th>
                    <th className="pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentInvoices.map((invoice) => (
                    <tr key={invoice.id} className="border-b border-slate-100 last:border-0">
                      <td className="py-3">
                        <span className="font-medium text-slate-800">{invoice.vendorName}</span>
                        <span className="ml-2 text-xs text-slate-400">{invoice.invoiceNumber}</span>
                        {invoice.isDemo ? <Badge className="ml-2" tone="slate">Demo</Badge> : null}
                      </td>
                      <td className="py-3 tabular-nums">{formatMoney(invoice.amount, invoice.currency)}</td>
                      <td className="py-3 text-slate-600">{formatDate(invoice.dueDate)}</td>
                      <td className="py-3"><Badge className={statusClasses(invoice.status)}>{invoice.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-4 space-y-1 text-xs text-slate-500">
        {data.totalAmountByCurrency.length ? (
          <p>
            All invoice totals by currency:{' '}
            {data.totalAmountByCurrency.map((row) => formatMoney(row.amount, row.currency)).join(' · ')}
          </p>
        ) : null}
        {data.outstandingByCurrency.length ? (
          <p>
            Outstanding by currency:{' '}
            {data.outstandingByCurrency.map((row) => formatMoney(row.amount, row.currency)).join(' · ')}
          </p>
        ) : null}
      </div>
    </div>
  );
}

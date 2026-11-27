'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { WorkspaceSettings } from '@/lib/types';
import { Button, Card, CardContent, CardHeader, CardTitle, ErrorState, Input, Label, Skeleton } from '@/components/ui/primitives';
import { PageHeader } from '@/components/ui/page-header';

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<WorkspaceSettings | null>(null);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['settings'], queryFn: api.settings });

  useEffect(() => { if (data) setForm(data); }, [data]);

  const save = useMutation({
    mutationFn: () => api.updateSettings({
      companyName: form?.companyName ?? '',
      contactEmail: form?.contactEmail?.trim() || null,
      address: form?.address?.trim() || null,
      taxId: form?.taxId?.trim() || null,
      defaultCurrency: form?.defaultCurrency ?? 'INR',
      timezone: form?.timezone ?? 'UTC',
    }),
    onSuccess: () => { toast.success('Settings saved.'); void queryClient.invalidateQueries(); },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div>
      <PageHeader title="Settings" description="Workspace preferences stored in PostgreSQL and used across the app." />

      {isLoading ? (
        <div className="space-y-4">{[1, 2].map((i) => <Skeleton key={i} className="h-64" />)}</div>
      ) : isError ? (
        <ErrorState message={error instanceof Error ? error.message : 'Failed to load settings.'} onRetry={() => void refetch()} />
      ) : form ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Company details</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div><Label htmlFor="companyName">Company name</Label><Input id="companyName" maxLength={255} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
              <div><Label htmlFor="contactEmail">Contact email</Label><Input id="contactEmail" type="email" value={form.contactEmail ?? ''} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} /></div>
              <div><Label htmlFor="address">Address</Label><Input id="address" value={form.address ?? ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
              <div><Label htmlFor="taxId">Tax ID</Label><Input id="taxId" maxLength={100} value={form.taxId ?? ''} onChange={(e) => setForm({ ...form, taxId: e.target.value })} /></div>
            </CardContent>
          </Card>
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Currency preferences</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div><Label htmlFor="currency">Default currency</Label><Input id="currency" maxLength={3} value={form.defaultCurrency} onChange={(e) => setForm({ ...form, defaultCurrency: e.target.value.toUpperCase() })} /></div>
                <div><Label htmlFor="timezone">Timezone</Label><Input id="timezone" maxLength={64} value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} /></div>
                <p className="text-xs text-slate-500">Outstanding totals in the dashboard are shown in this currency. Amounts in other currencies are listed separately — no FX conversion is performed.</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Account</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm text-slate-600">This workspace uses a shared API key configured by the administrator. MCP clients authenticate with their own bearer token.</p>
                <p className="mt-3 text-xs text-slate-400">Last saved: {new Date(form.updatedAt).toLocaleString()}</p>
              </CardContent>
            </Card>
            <Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save settings'}</Button>
          </div>
        </div>
      ) : (
        <Skeleton className="h-64" />
      )}
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { Button, Input, Label, Textarea } from '@/components/ui/primitives';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import type { Invoice, InvoiceInput } from '@/lib/types';

export function InvoiceFormDialog({
  open,
  onOpenChange,
  invoice,
  defaultCurrency = 'INR',
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice?: Invoice | null;
  defaultCurrency?: string;
  onSubmit: (input: InvoiceInput) => void;
  submitting: boolean;
}) {
  const [form, setForm] = useState<InvoiceInput>({
    vendorName: '',
    description: '',
    amount: '',
    currency: defaultCurrency,
    dueDate: '',
  });

  useEffect(() => {
    if (open) {
      setForm({
        vendorName: invoice?.vendorName ?? '',
        description: invoice?.description ?? '',
        amount: invoice?.amount ?? '',
        currency: invoice?.currency ?? defaultCurrency,
        dueDate: invoice?.dueDate ?? '',
      });
    }
  }, [open, invoice, defaultCurrency]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    onSubmit({
      ...form,
      vendorName: form.vendorName.trim(),
      description: form.description.trim(),
      amount: form.amount.trim(),
      currency: form.currency.trim().toUpperCase(),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={invoice ? 'Edit invoice' : 'Create invoice'}
        description={invoice ? `Editing ${invoice.invoiceNumber}` : 'Amounts are stored as exact decimals, never floats.'}
      >
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="vendorName">Vendor name</Label>
            <Input id="vendorName" required maxLength={255} value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} placeholder="ABC Technologies" />
          </div>
          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" required maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Software development services" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="amount">Amount</Label>
              <Input id="amount" required pattern="^(?:0\.(?:0[1-9]|[1-9]\d?)|[1-9]\d*(?:\.\d{1,2})?)$" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="45000.00" />
            </div>
            <div>
              <Label htmlFor="currency">Currency</Label>
              <Input id="currency" required pattern="^[A-Z]{3}$" maxLength={3} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} placeholder="INR" />
            </div>
          </div>
          <div>
            <Label htmlFor="dueDate">Due date</Label>
            <Input id="dueDate" required type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : invoice ? 'Save changes' : 'Create invoice'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

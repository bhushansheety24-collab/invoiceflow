import { Approval, ApprovalStatus, Invoice, InvoiceStatus } from '@prisma/client';

export interface SerializedApproval {
  id: string;
  invoiceId: string;
  status: ApprovalStatus;
  comments: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export interface SerializedInvoice {
  id: string;
  invoiceNumber: string;
  vendorName: string;
  description: string;
  amount: string;
  currency: string;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  approvals?: SerializedApproval[];
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function serializeApproval(approval: Approval): SerializedApproval {
  return {
    id: approval.id,
    invoiceId: approval.invoiceId,
    status: approval.status,
    comments: approval.comments,
    approvedAt: approval.approvedAt ? approval.approvedAt.toISOString() : null,
    createdAt: approval.createdAt.toISOString(),
  };
}

export function serializeInvoice(
  invoice: Invoice & { approvals?: Approval[] },
): SerializedInvoice {
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    vendorName: invoice.vendorName,
    description: invoice.description,
    amount: invoice.amount.toFixed(2),
    currency: invoice.currency,
    issueDate: dateOnly(invoice.issueDate),
    dueDate: dateOnly(invoice.dueDate),
    status: invoice.status,
    isDemo: invoice.isDemo,
    createdAt: invoice.createdAt.toISOString(),
    updatedAt: invoice.updatedAt.toISOString(),
    ...(invoice.approvals ? { approvals: invoice.approvals.map(serializeApproval) } : {}),
  };
}

export type InvoiceStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID';

export interface Approval {
  id: string;
  invoiceId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  comments: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export interface Invoice {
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
  approvals?: Approval[];
}

export interface InvoiceList {
  items: Invoice[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface DashboardStats {
  totalInvoices: number;
  pendingApprovals: number;
  approvedInvoices: number;
  rejectedInvoices: number;
  paidInvoices: number;
  totalOutstandingAmount: string;
  outstandingCurrency: string;
  outstandingByCurrency: Array<{ currency: string; amount: string }>;
  totalAmountByCurrency: Array<{ currency: string; amount: string }>;
  statusBreakdown: Array<{
    status: InvoiceStatus;
    count: number;
    amountByCurrency: Array<{ currency: string; amount: string }>;
  }>;
  monthlyOverview: Array<{
    month: string;
    label: string;
    count: number;
    amountByCurrency: Array<{ currency: string; amount: string }>;
  }>;
  recentInvoices: Invoice[];
}

export interface WorkspaceSettings {
  companyName: string;
  contactEmail: string | null;
  address: string | null;
  taxId: string | null;
  defaultCurrency: string;
  timezone: string;
  updatedAt: string;
}

export interface InvoiceInput {
  vendorName: string;
  description: string;
  amount: string;
  currency: string;
  dueDate: string;
}

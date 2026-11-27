/**
 * Demo seed data. Every seeded invoice has isDemo = true and is labelled
 * "Demo" in the dashboard. No real financial transaction is represented here.
 * Safe to re-run: records are upserted by their deterministic demo number.
 */
import { Prisma, PrismaClient, ApprovalStatus, InvoiceStatus } from '@prisma/client';

const prisma = new PrismaClient();

const demoInvoices = [
  {
    invoiceNumber: 'DEMO-2026-0001',
    vendorName: 'Acme Design Studio',
    description: 'Brand identity refresh and design system',
    amount: '125000.00',
    currency: 'INR',
    issueDate: new Date('2026-11-02T00:00:00.000Z'),
    dueDate: new Date('2026-12-02T00:00:00.000Z'),
    status: InvoiceStatus.PENDING,
    approvals: [],
  },
  {
    invoiceNumber: 'DEMO-2026-0002',
    vendorName: 'CloudHost Systems',
    description: 'Monthly infrastructure and hosting',
    amount: '18450.50',
    currency: 'INR',
    issueDate: new Date('2026-11-05T00:00:00.000Z'),
    dueDate: new Date('2026-11-20T00:00:00.000Z'),
    status: InvoiceStatus.APPROVED,
    approvals: [
      {
        status: ApprovalStatus.APPROVED,
        comments: 'Verified against the November infrastructure budget.',
        approvedAt: new Date('2026-11-07T09:30:00.000Z'),
      },
    ],
  },
  {
    invoiceNumber: 'DEMO-2026-0003',
    vendorName: 'Northwind Legal',
    description: 'Contract review – enterprise client agreement',
    amount: '32000.00',
    currency: 'INR',
    issueDate: new Date('2026-10-28T00:00:00.000Z'),
    dueDate: new Date('2026-11-15T00:00:00.000Z'),
    status: InvoiceStatus.REJECTED,
    approvals: [
      {
        status: ApprovalStatus.REJECTED,
        comments: 'Please attach the signed engagement letter and resubmit.',
        approvedAt: null,
      },
    ],
  },
  {
    invoiceNumber: 'DEMO-2026-0004',
    vendorName: 'Bright Analytical LLP',
    description: 'Data analytics consulting – sprint 12',
    amount: '76500.00',
    currency: 'INR',
    issueDate: new Date('2026-10-12T00:00:00.000Z'),
    dueDate: new Date('2026-11-10T00:00:00.000Z'),
    status: InvoiceStatus.PAID,
    approvals: [
      {
        status: ApprovalStatus.APPROVED,
        comments: 'Approved for payment.',
        approvedAt: new Date('2026-10-15T11:00:00.000Z'),
      },
    ],
  },
  {
    invoiceNumber: 'DEMO-2026-0005',
    vendorName: 'Vertex Office Supplies',
    description: 'Office equipment and stationery',
    amount: '9450.00',
    currency: 'INR',
    issueDate: new Date('2026-11-18T00:00:00.000Z'),
    dueDate: new Date('2026-12-18T00:00:00.000Z'),
    status: InvoiceStatus.PENDING,
    approvals: [],
  },
] as const;

async function main() {
  for (const item of demoInvoices) {
    const invoice = await prisma.invoice.upsert({
      where: { invoiceNumber: item.invoiceNumber },
      create: {
        invoiceNumber: item.invoiceNumber,
        vendorName: item.vendorName,
        description: item.description,
        amount: new Prisma.Decimal(item.amount),
        currency: item.currency,
        issueDate: item.issueDate,
        dueDate: item.dueDate,
        status: item.status,
        isDemo: true,
      },
      update: {
        vendorName: item.vendorName,
        description: item.description,
        amount: new Prisma.Decimal(item.amount),
        currency: item.currency,
        issueDate: item.issueDate,
        dueDate: item.dueDate,
        status: item.status,
        isDemo: true,
      },
    });

    // Preserve any decisions made through the API; only populate demo history
    // when this demo invoice has none yet.
    const existingApprovals = await prisma.approval.count({ where: { invoiceId: invoice.id } });
    if (existingApprovals === 0) {
      for (const approval of item.approvals) {
        await prisma.approval.create({
          data: {
            invoiceId: invoice.id,
            status: approval.status,
            comments: approval.comments,
            approvedAt: approval.approvedAt,
          },
        });
      }
    }
  }

  await prisma.workspaceSettings.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      companyName: '',
      contactEmail: '',
      address: '',
      taxId: '',
      defaultCurrency: 'INR',
      timezone: 'Asia/Kolkata',
    },
    update: {},
  });

  console.log(`Seeded ${demoInvoices.length} clearly-labelled demo invoices.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

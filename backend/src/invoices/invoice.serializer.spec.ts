import { ApprovalStatus, InvoiceStatus, Prisma } from '@prisma/client';
import { serializeInvoice } from './invoice.serializer';

describe('serializeInvoice', () => {
  it('returns decimal strings and ISO timestamps without float drift', () => {
    const createdAt = new Date('2026-01-01T10:00:00.000Z');
    const invoice = {
      id: 'inv_1',
      invoiceNumber: 'INV-2026-0001',
      vendorName: 'ABC Technologies',
      description: 'Services',
      amount: new Prisma.Decimal('45000.10'),
      currency: 'INR',
      issueDate: new Date('2026-01-01T00:00:00.000Z'),
      dueDate: new Date('2026-02-01T00:00:00.000Z'),
      status: InvoiceStatus.APPROVED,
      isDemo: false,
      createdAt,
      updatedAt: createdAt,
      approvals: [
        {
          id: 'apr_1',
          invoiceId: 'inv_1',
          status: ApprovalStatus.APPROVED,
          comments: 'Looks good',
          approvedAt: createdAt,
          createdAt,
        },
      ],
    };

    const result = serializeInvoice(invoice as never);

    expect(result.amount).toBe('45000.10');
    expect(result.issueDate).toBe('2026-01-01');
    expect(result.createdAt).toBe(createdAt.toISOString());
    expect(result.approvals?.[0]).toMatchObject({
      status: ApprovalStatus.APPROVED,
      comments: 'Looks good',
      approvedAt: createdAt.toISOString(),
    });
  });
});

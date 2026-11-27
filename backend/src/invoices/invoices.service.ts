import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ApprovalStatus, InvoiceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInvoiceDto, DecisionDto, QueryInvoicesDto, UpdateInvoiceDto } from './dto/invoice.dto';
import { serializeApproval, serializeInvoice, SerializedInvoice } from './invoice.serializer';

@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateInvoiceDto): Promise<SerializedInvoice> {
    const issueDate = this.parseDate(dto.issueDate ?? new Date().toISOString().slice(0, 10));
    const dueDate = this.parseDate(dto.dueDate);
    this.assertDueDate(dueDate, issueDate);

    const invoice = await this.prisma.$transaction(async (tx) => {
      const year = new Date().getUTCFullYear();
      // Serialize number allocation for this year so concurrent creates cannot
      // read the same count and collide on the unique invoiceNumber constraint.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${year}::bigint)::text`;
      const prefix = `INV-${year}-`;
      const count = await tx.invoice.count({ where: { invoiceNumber: { startsWith: prefix } } });
      const invoiceNumber = `${prefix}${String(count + 1).padStart(4, '0')}`;

      return tx.invoice.create({
        data: {
          invoiceNumber,
          vendorName: dto.vendorName,
          description: dto.description,
          amount: new Prisma.Decimal(dto.amount),
          currency: dto.currency,
          issueDate,
          dueDate,
          status: InvoiceStatus.PENDING,
        },
        include: { approvals: true },
      });
    });

    return serializeInvoice(invoice);
  }

  async findAll(query: QueryInvoicesDto) {
    const where: Prisma.InvoiceWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.vendorName) {
      where.vendorName = { contains: query.vendorName, mode: 'insensitive' };
    }

    const [total, invoices] = await Promise.all([
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { [query.sortBy]: query.sortOrder },
        include: { approvals: { orderBy: { createdAt: 'desc' } } },
      }),
    ]);

    return {
      items: invoices.map(serializeInvoice),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async findOne(id: string): Promise<SerializedInvoice> {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: { approvals: { orderBy: { createdAt: 'desc' } } },
    });
    if (!invoice) throw new NotFoundException('Invoice not found.');
    return serializeInvoice(invoice);
  }

  async update(id: string, dto: UpdateInvoiceDto): Promise<SerializedInvoice> {
    const existing = await this.prisma.invoice.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Invoice not found.');
    if (existing.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Paid invoices cannot be edited.');
    }

    const issueDate = dto.issueDate ? this.parseDate(dto.issueDate) : existing.issueDate;
    const dueDate = dto.dueDate ? this.parseDate(dto.dueDate) : existing.dueDate;
    this.assertDueDate(dueDate, issueDate);

    const invoice = await this.prisma.invoice.update({
      where: { id },
      data: {
        ...(dto.vendorName !== undefined ? { vendorName: dto.vendorName } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.amount !== undefined ? { amount: new Prisma.Decimal(dto.amount) } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.issueDate !== undefined ? { issueDate } : {}),
        ...(dto.dueDate !== undefined ? { dueDate } : {}),
      },
      include: { approvals: { orderBy: { createdAt: 'desc' } } },
    });
    return serializeInvoice(invoice);
  }

  async remove(id: string): Promise<{ id: string; deleted: true }> {
    const invoice = await this.prisma.invoice.findUnique({ where: { id } });
    if (!invoice) throw new NotFoundException('Invoice not found.');
    if (invoice.status !== InvoiceStatus.PENDING) {
      throw new BadRequestException(
        'Only pending invoices can be deleted. Approved, rejected and paid invoices are retained for the audit trail.',
      );
    }
    await this.prisma.invoice.delete({ where: { id } });
    return { id, deleted: true };
  }

  async decide(
    id: string,
    decision: DecisionDto,
    outcome: 'APPROVED' | 'REJECTED',
  ): Promise<SerializedInvoice> {
    const nextStatus =
      outcome === ApprovalStatus.APPROVED ? InvoiceStatus.APPROVED : InvoiceStatus.REJECTED;

    const invoice = await this.prisma.$transaction(async (tx) => {
      // Conditional update is atomic: only one concurrent decision can win.
      const claimed = await tx.invoice.updateMany({
        where: { id, status: InvoiceStatus.PENDING },
        data: { status: nextStatus },
      });
      if (claimed.count !== 1) {
        const current = await tx.invoice.findUnique({
          where: { id },
          select: { status: true },
        });
        if (!current) throw new NotFoundException('Invoice not found.');
        throw new BadRequestException(
          `Only pending invoices can be ${outcome === ApprovalStatus.APPROVED ? 'approved' : 'rejected'}. Current status: ${current.status}.`,
        );
      }

      await tx.approval.create({
        data: {
          invoiceId: id,
          status: outcome,
          comments: decision.comments ?? null,
          approvedAt: outcome === ApprovalStatus.APPROVED ? new Date() : null,
        },
      });

      const updated = await tx.invoice.findUnique({
        where: { id },
        include: { approvals: { orderBy: { createdAt: 'desc' } } },
      });
      if (!updated) throw new NotFoundException('Invoice not found.');
      return updated;
    });

    return serializeInvoice(invoice);
  }

  async findApprovals(invoiceId?: string) {
    const approvals = await this.prisma.approval.findMany({
      where: invoiceId ? { invoiceId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { invoice: true },
    });
    return approvals.map((approval) => ({
      ...serializeApproval(approval),
      invoiceNumber: approval.invoice.invoiceNumber,
      vendorName: approval.invoice.vendorName,
      amount: approval.invoice.amount.toFixed(2),
      currency: approval.invoice.currency,
    }));
  }

  private parseDate(value: string): Date {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Invalid date value.');
    }
    return date;
  }

  private assertDueDate(dueDate: Date, issueDate: Date): void {
    if (dueDate.getTime() < issueDate.getTime()) {
      throw new BadRequestException('dueDate cannot be earlier than issueDate.');
    }
  }
}

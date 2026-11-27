import { Injectable } from '@nestjs/common';
import { InvoiceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { serializeInvoice } from '../invoices/invoice.serializer';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats() {
    const [grouped, statusCurrency, settings, monthlyRows, recent] = await Promise.all([
      this.prisma.invoice.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.invoice.groupBy({
        by: ['status', 'currency'],
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.workspaceSettings.findUnique({ where: { id: 'default' } }),
      this.prisma.invoice.findMany({
        select: { createdAt: true, amount: true, currency: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.invoice.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: { approvals: { orderBy: { createdAt: 'desc' } } },
      }),
    ]);

    const countOf = (status: InvoiceStatus) =>
      grouped.find((row) => row.status === status)?._count._all ?? 0;

    const statuses: InvoiceStatus[] = [
      InvoiceStatus.PENDING,
      InvoiceStatus.APPROVED,
      InvoiceStatus.REJECTED,
      InvoiceStatus.PAID,
    ];

    const amountsByCurrency = (rows: Array<{ currency: string; amount: Prisma.Decimal }>) => {
      const totals = new Map<string, Prisma.Decimal>();
      for (const row of rows) {
        totals.set(row.currency, (totals.get(row.currency) ?? new Prisma.Decimal(0)).plus(row.amount));
      }
      return Array.from(totals, ([currency, amount]) => ({ currency, amount: amount.toFixed(2) }));
    };

    const statusBreakdown = statuses.map((status) => ({
      status,
      count: countOf(status),
      amountByCurrency: amountsByCurrency(
        statusCurrency
          .filter((row) => row.status === status)
          .map((row) => ({
            currency: row.currency,
            amount: row._sum.amount ?? new Prisma.Decimal(0),
          })),
      ),
    }));

    const outstanding = await this.prisma.invoice.groupBy({
      by: ['currency'],
      where: { status: { in: [InvoiceStatus.PENDING, InvoiceStatus.APPROVED] } },
      _sum: { amount: true },
    });
    const outstandingByCurrency = outstanding.map((row) => ({
      currency: row.currency,
      amount: (row._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
    }));
    const baseCurrency = settings?.defaultCurrency ?? 'INR';
    const baseOutstanding = outstandingByCurrency.find((row) => row.currency === baseCurrency);

    const monthlyOverview = this.buildMonthlyOverview(monthlyRows);
    const totalInvoices = statuses.reduce((sum, status) => sum + countOf(status), 0);

    return {
      totalInvoices,
      pendingApprovals: countOf(InvoiceStatus.PENDING),
      approvedInvoices: countOf(InvoiceStatus.APPROVED),
      rejectedInvoices: countOf(InvoiceStatus.REJECTED),
      paidInvoices: countOf(InvoiceStatus.PAID),
      totalOutstandingAmount: baseOutstanding?.amount ?? '0.00',
      outstandingCurrency: baseCurrency,
      outstandingByCurrency,
      totalAmountByCurrency: amountsByCurrency(
        statusCurrency.map((row) => ({
          currency: row.currency,
          amount: row._sum.amount ?? new Prisma.Decimal(0),
        })),
      ),
      statusBreakdown,
      monthlyOverview,
      recentInvoices: recent.map(serializeInvoice),
    };
  }

  private buildMonthlyOverview(
    rows: Array<{ createdAt: Date; amount: Prisma.Decimal; currency: string }>,
  ) {
    const buckets = new Map<string, { count: number; byCurrency: Map<string, Prisma.Decimal> }>();
    for (const row of rows) {
      const key = row.createdAt.toISOString().slice(0, 7);
      const bucket = buckets.get(key) ?? { count: 0, byCurrency: new Map<string, Prisma.Decimal>() };
      bucket.count += 1;
      bucket.byCurrency.set(
        row.currency,
        (bucket.byCurrency.get(row.currency) ?? new Prisma.Decimal(0)).plus(row.amount),
      );
      buckets.set(key, bucket);
    }

    const now = new Date();
    const result: Array<{
      month: string;
      label: string;
      count: number;
      amountByCurrency: Array<{ currency: string; amount: string }>;
    }> = [];
    for (let offset = 11; offset >= 0; offset -= 1) {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
      const key = date.toISOString().slice(0, 7);
      const bucket = buckets.get(key);
      result.push({
        month: key,
        label: date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
        count: bucket?.count ?? 0,
        amountByCurrency: Array.from(bucket?.byCurrency ?? [], ([currency, amount]) => ({
          currency,
          amount: amount.toFixed(2),
        })),
      });
    }
    return result;
  }
}

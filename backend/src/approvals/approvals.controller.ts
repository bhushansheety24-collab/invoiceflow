import { Controller, Get, Query } from '@nestjs/common';
import { InvoicesService } from '../invoices/invoices.service';

@Controller('approvals')
export class ApprovalsController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  findAll(@Query('invoiceId') invoiceId?: string) {
    return this.invoices.findApprovals(invoiceId);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApprovalStatus } from '@prisma/client';
import { CreateInvoiceDto, DecisionDto, QueryApprovalsDto, QueryInvoicesDto, UpdateInvoiceDto } from './dto/invoice.dto';
import { InvoicesService } from './invoices.service';

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post()
  create(@Body() dto: CreateInvoiceDto) {
    return this.invoices.create(dto);
  }

  @Get()
  findAll(@Query() query: QueryInvoicesDto) {
    return this.invoices.findAll(query);
  }

  @Get('approvals')
  findApprovals(@Query() query: QueryApprovalsDto) {
    return this.invoices.findApprovals(query.invoiceId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.invoices.findOne(id);
  }

  @Get(':id/approvals')
  findInvoiceApprovals(@Param('id') id: string) {
    return this.invoices.findApprovals(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateInvoiceDto) {
    return this.invoices.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.invoices.remove(id);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() dto: DecisionDto) {
    return this.invoices.decide(id, dto, ApprovalStatus.APPROVED);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() dto: DecisionDto) {
    return this.invoices.decide(id, dto, ApprovalStatus.REJECTED);
  }
}

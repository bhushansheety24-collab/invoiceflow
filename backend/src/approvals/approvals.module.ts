import { Module } from '@nestjs/common';
import { ApprovalsController } from './approvals.controller';
import { InvoicesModule } from '../invoices/invoices.module';

@Module({
  imports: [InvoicesModule],
  controllers: [ApprovalsController],
})
export class ApprovalsModule {}

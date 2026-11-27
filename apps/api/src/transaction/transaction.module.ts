import { Module } from '@nestjs/common';
import { CategoryModule } from '../category/category.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { TransactionController } from './transaction.controller.js';
import { TransactionService } from './transaction.service.js';

@Module({
  imports: [WorkspaceAccessModule, WalletModule, CategoryModule],
  controllers: [TransactionController],
  providers: [TransactionService],
  exports: [TransactionService],
})
export class TransactionModule {}

import { Module } from '@nestjs/common';
import { TransactionModule } from '../transaction/transaction.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { DebtController } from './debt.controller.js';
import { DebtService } from './debt.service.js';
import { UserDirectoryModule } from '../auth/user-directory.module.js';

@Module({
  imports: [
    UserDirectoryModule,
    WorkspaceAccessModule,
    WalletModule,
    TransactionModule,
  ],
  controllers: [DebtController],
  providers: [DebtService],
  exports: [DebtService],
})
export class DebtModule {}

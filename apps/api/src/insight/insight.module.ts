import { Module } from '@nestjs/common';
import { TransactionLedgerModule } from '../transaction/transaction-ledger.module.js';
import { TransactionModule } from '../transaction/transaction.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { OverviewController } from './overview.controller.js';
import { OverviewService } from './overview.service.js';

@Module({
  imports: [
    WorkspaceAccessModule,
    WalletModule,
    TransactionModule,
    TransactionLedgerModule,
  ],
  controllers: [OverviewController],
  providers: [OverviewService],
})
export class InsightModule {}

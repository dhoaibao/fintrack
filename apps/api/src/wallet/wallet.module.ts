import { Module } from '@nestjs/common';
import { TransactionLedgerModule } from '../transaction/transaction-ledger.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { WalletController } from './wallet.controller.js';
import { WalletService } from './wallet.service.js';

@Module({
  imports: [WorkspaceAccessModule, TransactionLedgerModule],
  controllers: [WalletController],
  providers: [WalletService],
  exports: [WalletService],
})
export class WalletModule {}

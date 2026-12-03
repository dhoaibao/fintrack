import { Module } from '@nestjs/common';
import { DebtModule } from '../debt/debt.module.js';
import { GoalModule } from '../goal/goal.module.js';
import { TransactionModule } from '../transaction/transaction.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { WalletArchiveController } from './wallet-archive.controller.js';
import { WalletArchiveService } from './wallet-archive.service.js';
import { WalletModule } from './wallet.module.js';

// A module of its own: the ones it calls all import the wallet module.
@Module({
  imports: [
    WorkspaceAccessModule,
    WalletModule,
    TransactionModule,
    GoalModule,
    DebtModule,
  ],
  controllers: [WalletArchiveController],
  providers: [WalletArchiveService],
})
export class WalletArchiveModule {}

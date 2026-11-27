import { Module } from '@nestjs/common';
import { TransactionLedgerService } from './transaction-ledger.service.js';

@Module({
  providers: [TransactionLedgerService],
  exports: [TransactionLedgerService],
})
export class TransactionLedgerModule {}

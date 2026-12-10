import { Module } from '@nestjs/common';
import { UserAccountsService } from './user-accounts.service.js';

@Module({
  providers: [UserAccountsService],
  exports: [UserAccountsService],
})
export class UserAccountsModule {}

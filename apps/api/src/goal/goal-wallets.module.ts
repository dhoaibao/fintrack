import { Module } from '@nestjs/common';
import { GoalWalletsService } from './goal-wallets.service.js';

@Module({
  providers: [GoalWalletsService],
  exports: [GoalWalletsService],
})
export class GoalWalletsModule {}

import { Module } from '@nestjs/common';
import { AdminUsersModule } from './admin-users.module.js';
import { AdminController } from './admin.controller.js';
import { AdminGuard } from './admin.guard.js';

@Module({
  imports: [AdminUsersModule],
  controllers: [AdminController],
  providers: [AdminGuard],
})
export class AdminModule {}

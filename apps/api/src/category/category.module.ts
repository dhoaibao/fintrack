import { Module } from '@nestjs/common';
import { UserDirectoryModule } from '../auth/user-directory.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { CategoryController } from './category.controller.js';
import { CategoryService } from './category.service.js';

@Module({
  imports: [UserDirectoryModule, WorkspaceAccessModule],
  controllers: [CategoryController],
  providers: [CategoryService],
  exports: [CategoryService],
})
export class CategoryModule {}

import { Module } from '@nestjs/common';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { CategoryController } from './category.controller.js';
import { CategoryService } from './category.service.js';

@Module({
  imports: [WorkspaceAccessModule],
  controllers: [CategoryController],
  providers: [CategoryService],
  exports: [CategoryService],
})
export class CategoryModule {}

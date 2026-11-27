import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { ErrorsModule } from './common/errors/errors.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { WorkspaceModule } from './workspace/workspace.module.js';

@Module({
  imports: [ErrorsModule, DatabaseModule, AuthModule, WorkspaceModule],
  controllers: [HealthController],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { ErrorsModule } from './common/errors/errors.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [ErrorsModule, DatabaseModule],
  controllers: [HealthController],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { QueueService } from './queue.service.js';

@Module({
  providers: [QueueService],
})
export class WorkerModule {}

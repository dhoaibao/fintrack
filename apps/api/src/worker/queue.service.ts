import {
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { loadEnv } from '../config/env.js';

@Injectable()
export class QueueService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(QueueService.name);
  readonly boss: PgBoss;

  constructor() {
    this.boss = new PgBoss(loadEnv().DATABASE_URL);
    // An unhandled 'error' event would crash the process.
    this.boss.on('error', (error) => {
      this.logger.error(error.message, error.stack);
    });
  }

  async onModuleInit() {
    await this.boss.start();
    this.logger.log('pg-boss started');
  }

  async onApplicationShutdown() {
    await this.boss.stop();
    this.logger.log('pg-boss stopped');
  }
}

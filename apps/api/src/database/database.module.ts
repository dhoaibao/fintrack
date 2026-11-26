import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { describeForLog } from '../common/errors/describe-for-log.js';
import { loadEnv } from '../config/env.js';
import { DB, PG_POOL } from './tokens.js';
import type { Db } from './types.js';

/** The pool connects on the first query, so the app boots without a database. */
function createPool(): pg.Pool {
  const pool = new pg.Pool({ connectionString: loadEnv().DATABASE_URL });
  const logger = new Logger('Database');
  // An unhandled 'error' event from an idle client would crash the process.
  pool.on('error', (error) => {
    logger.error(describeForLog(error));
  });
  return pool;
}

@Injectable()
class PoolShutdown implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown() {
    await this.pool.end();
  }
}

@Global()
@Module({
  providers: [
    { provide: PG_POOL, useFactory: createPool },
    {
      provide: DB,
      inject: [PG_POOL],
      useFactory: (pool: pg.Pool): Db => drizzle(pool),
    },
    PoolShutdown,
  ],
  exports: [DB],
})
export class DatabaseModule {}

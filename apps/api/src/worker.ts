import 'reflect-metadata';
import { writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker/worker.module.js';

// No HTTP server: the worker only consumes the PostgreSQL queue.
const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();

// Without a port to probe, the container healthcheck looks for this file. The
// context exists only after every module has started, pg-boss included.
if (process.env.WORKER_READY_FILE) {
  await writeFile(process.env.WORKER_READY_FILE, '');
}

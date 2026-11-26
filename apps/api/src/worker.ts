import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker/worker.module.js';

// No HTTP server: the worker only consumes the PostgreSQL queue.
const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();

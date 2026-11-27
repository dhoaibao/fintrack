import 'reflect-metadata';
import type { NestApplicationOptions, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

export const GLOBAL_PREFIX = 'api';

/**
 * Builds the HTTP app. Tests use this too, so they run with the same global
 * prefix and creation options as the server.
 */
export async function createApp(
  rootModule: Type<unknown>,
  options: NestApplicationOptions = {},
) {
  const app = await NestFactory.create(rootModule, {
    bodyParser: false,
    ...options,
  });
  app.setGlobalPrefix(GLOBAL_PREFIX);
  return app;
}

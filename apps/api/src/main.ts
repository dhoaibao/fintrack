import { AppModule } from './app.module.js';
import { createApp } from './bootstrap.js';

const app = await createApp(AppModule);
app.enableShutdownHooks();

// Loopback unless the environment says otherwise.
await app.listen(
  Number(process.env.PORT ?? 3000),
  process.env.HOST ?? '127.0.0.1',
);

import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Needs the PostgreSQL from infra/docker-compose.dev.yml and a built dist/.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/integration/*.int-spec.ts'],
    globalSetup: ['test/integration/support/global-setup.ts'],
    setupFiles: ['test/integration/support/use-test-database.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});

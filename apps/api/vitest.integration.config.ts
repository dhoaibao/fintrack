import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Needs the PostgreSQL from infra/docker-compose.dev.yml and a built dist/.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/integration/*.int-spec.ts'],
    globalSetup: ['test/integration/support/global-setup.ts'],
    setupFiles: ['test/integration/support/use-test-database.ts'],
    // The files share one database, so more workers raise the chance that one
    // file sees another's rows.
    maxWorkers: 2,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: {
      BETTER_AUTH_SECRET: 'integration-only-secret-at-least-32-chars',
      BETTER_AUTH_URL: 'http://localhost:3000',
      BREVO_API_KEY: 'integration-only-brevo-key',
      EMAIL_FROM: 'noreply@fintrack.test',
      // Blank means Google is off, whatever the shell exports.
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      // Blank means there is no admin origin; a test that needs one sets it.
      ADMIN_ORIGIN: '',
    },
  },
});

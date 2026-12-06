import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // SWC emits the decorator metadata that NestJS dependency injection reads.
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/*.e2e-spec.ts', 'src/**/*.spec.ts'],
    // These tests need no database. Nothing listens on port 1, so a test that
    // starts to query fails instead of reaching a real database.
    env: {
      DATABASE_URL: 'postgres://unused:unused@127.0.0.1:1/unused',
      BETTER_AUTH_SECRET: 'test-only-secret-at-least-32-characters-long',
      BETTER_AUTH_URL: 'http://localhost:3000',
      BREVO_API_KEY: 'test-only-brevo-key',
      EMAIL_FROM: 'noreply@fintrack.test',
      // Blank means Google is off, whatever the shell exports.
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
    },
  },
});

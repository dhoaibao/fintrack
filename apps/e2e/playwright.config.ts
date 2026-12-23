import { defineConfig, devices } from '@playwright/test';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Set DATABASE_URL to run the e2e test');
}

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: 'list',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:5273',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop-chrome',
      use: {
        ...devices['Desktop Chrome'],
        // The installed Google Chrome; no browser is downloaded.
        channel: 'chrome',
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  // Servers of the e2e's own, on other ports than `bun run dev`, which sends
  // real email and writes the development database. Never reuse one.
  webServer: [
    {
      name: 'api',
      // exec: the shutdown signal and the wait must reach Node, not a shell.
      command: 'exec node src/api-server.ts',
      url: 'http://127.0.0.1:3100/api/health',
      // The entry sets the auth and email settings itself.
      env: { NODE_ENV: 'test', DATABASE_URL: databaseUrl },
      reuseExistingServer: false,
      // The default is SIGKILL, which would leave the e2e database behind.
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    },
    {
      name: 'web',
      command: 'bun run --filter @fintrack/web dev',
      env: { FINTRACK_E2E: '1' },
      url: 'http://127.0.0.1:5273/',
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      name: 'admin',
      command: 'bun run --filter @fintrack/admin dev',
      env: { FINTRACK_E2E: '1' },
      url: 'http://127.0.0.1:5274/',
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.spec.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // `bun run test` runs every package at once. A test that takes a second on
    // its own can then pass the default limit of 5 seconds.
    testTimeout: 15_000,
  },
});

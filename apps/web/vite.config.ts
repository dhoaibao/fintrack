import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The browser e2e sets this, so that its servers run beside `bun run dev`
// (ADR-022). One switch for both ports: the page can then not reach the API of
// `bun run dev` by half of a setting.
const forE2e = process.env.FINTRACK_E2E === '1';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Two servers that share a cache can rebuild it under each other.
  ...(forE2e && { cacheDir: 'node_modules/.vite-e2e' }),
  server: {
    host: '127.0.0.1',
    port: forE2e ? 5273 : 5173,
    strictPort: true,
    // Same-origin /api in dev, as Caddy provides in production.
    proxy: {
      '/api': forE2e ? 'http://localhost:3100' : 'http://localhost:3000',
    },
  },
});

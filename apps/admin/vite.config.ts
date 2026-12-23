import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The browser e2e sets this, so that its servers run beside `bun run dev`
// (ADR-022).
const forE2e = process.env.FINTRACK_E2E === '1';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Two servers that share a cache can rebuild it under each other.
  ...(forE2e && { cacheDir: 'node_modules/.vite-e2e' }),
  server: {
    // Open it as 127.0.0.1 and the main app as localhost: cookies ignore the
    // port, so one name for both would share the session between them.
    host: '127.0.0.1',
    port: forE2e ? 5274 : 5174,
    strictPort: true,
    // Same-origin /api, as the admin host serves in production (ADR-089).
    proxy: {
      '/api': forE2e ? 'http://localhost:3100' : 'http://localhost:3000',
    },
  },
});
